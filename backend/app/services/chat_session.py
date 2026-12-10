"""فاز ۱۲۴/۱۲۴b — گفتگوی چت متصل به نوبت/درخواست آنلاین (درخواست کارفرما).

قراردادها:
- گفتگوی دو نفرهٔ متقاضی↔مشاور برای چت آنلاین از لحظهٔ رزرو ساخته می‌شود:
  ۱) پس از پرداخت موفق، اگر درخواست ``session_type='online'`` با مشاور و
  زمان انتخابی داشته باشد → گفتگو ساخته و به درخواست متصل می‌شود
  (``consultation_requests.chat_conversation_id`` — مایگریشن ۰۰۶۹).
  گفتگو از همان لحظه در صفحهٔ گفتگو دیده می‌شود اما «غیرفعال» است.
  ۲) هنگام ثبت/تبدیل نوبت آنلاین، همان گفتگو به نوبت adopt می‌شود
  (``appointments.chat_conversation_id`` — مایگریشن ۰۰۶۸).
- پیام‌گذاری فقط داخل بازهٔ [شروع، شروع+مدت] مجاز است؛ پیش/پس از آن با خطای
  روشن رد می‌شود (``enforce_chat_window``). پس از پایان بازه گفتگو برای
  همیشه بسته است، حتی اگر وضعیت نوبت هنوز به‌روز نشده باشد.
- هر خطا در ساخت گفتگو هرگز ثبت نوبت/پرداخت را نمی‌شکند (سپر like applicant_account).
"""
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.appointment import Appointment
from app.models.case import Case
from app.models.catalog import Service
from app.models.chat import Conversation, ConversationKind, ConversationMember, Message, MessageKind
from app.models.consultation import ConsultationRequest
from app.models.people import Applicant, Counselor
from app.models.user import User, UserStatus

logger = logging.getLogger(__name__)

DEFAULT_CHAT_DURATION_MINUTES = 45


def _tz(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


def appointment_window(appt: Appointment) -> tuple[datetime, datetime]:
    start = _tz(appt.scheduled_at)
    end = start + timedelta(minutes=appt.duration_minutes or DEFAULT_CHAT_DURATION_MINUTES)
    return start, end


def request_window(db: Session, cr: ConsultationRequest) -> tuple[datetime, datetime]:
    """بازهٔ گفتگو از درخواست رزرو: زمان انتخابی متقاضی + مدت خدمت (پیش‌فرض ۴۵)."""
    start = _tz(cr.preferred_start_at)
    duration = None
    if cr.service_id is not None:
        duration = db.scalar(select(Service.duration_minutes).where(Service.id == cr.service_id))
    duration = duration or DEFAULT_CHAT_DURATION_MINUTES
    return start, start + timedelta(minutes=duration)


def serialize_chat_window(db: Session, appt: Appointment) -> dict:
    start, end = appointment_window(appt)
    return {
        "appointment_id": str(appt.id),
        "start_at": start.isoformat(),
        "end_at": end.isoformat(),
        "duration_minutes": appt.duration_minutes or DEFAULT_CHAT_DURATION_MINUTES,
        "appointment_status": appt.status,
        "source": "appointment",
    }


def _get_or_create_dm(db: Session, applicant_user_id, counselor_user_id, sys_body: str) -> Conversation | None:
    """گفتگوی دو نفرهٔ get-or-create بین متقاضی و مشاور (هم‌الگوی chat API)."""
    a_user = db.get(User, applicant_user_id)
    c_user = db.get(User, counselor_user_id)
    if a_user is None or c_user is None:
        return None
    if a_user.status != UserStatus.ACTIVE or c_user.status != UserStatus.ACTIVE:
        return None

    convs = db.scalars(
        select(Conversation).where(
            Conversation.kind == ConversationKind.DM,
            Conversation.id.in_(
                select(ConversationMember.conversation_id).where(
                    ConversationMember.user_id == applicant_user_id
                )
            ),
        )
    ).all()
    conv = None
    for c in convs:
        others = [m.user_id for m in c.members if m.user_id != applicant_user_id]
        if others == [counselor_user_id]:
            conv = c
            break
    if conv is None:
        conv = Conversation(kind=ConversationKind.DM, created_by_id=counselor_user_id)
        db.add(conv)
        db.flush()
        db.add(ConversationMember(conversation_id=conv.id, user_id=applicant_user_id))
        db.add(ConversationMember(conversation_id=conv.id, user_id=counselor_user_id))
    db.add(Message(conversation_id=conv.id, kind=MessageKind.SYSTEM, body=sys_body))
    return conv


def _resolve_users_for_request(db: Session, cr: ConsultationRequest) -> tuple | None:
    applicant_user_id = None
    if cr.applicant_id is not None:
        applicant_user_id = db.scalar(
            select(Applicant.user_id).where(Applicant.id == cr.applicant_id)
        )
    if applicant_user_id is None and (cr.mobile or "").strip():
        applicant_user_id = db.scalar(
            select(Applicant.user_id).where(Applicant.mobile == cr.mobile.strip())
        )
    counselor_user_id = db.scalar(
        select(Counselor.user_id).where(Counselor.id == cr.preferred_counselor_id)
    )
    if applicant_user_id is None or counselor_user_id is None:
        return None
    if applicant_user_id == counselor_user_id:
        return None
    return applicant_user_id, counselor_user_id


def ensure_chat_for_request(db: Session, cr: ConsultationRequest) -> None:
    """فاز ۱۲۴b — گفتگوی چت بلافاصله پس از رزرو/پرداخت ساخته می‌شود (idempotent).

    گفتگو تا زمان انتخابی متقاضی «غیرفعال» است و دقیقاً در همان بازه فعال
    می‌شود. هر خطا فقط لاگ می‌شود؛ جریان پرداخت هرگز نمی‌شکند.
    """
    try:
        if cr.session_type != "online":
            return
        if cr.chat_conversation_id is not None:
            return  # از قبل متصل است
        if cr.preferred_counselor_id is None or cr.preferred_start_at is None:
            return
        users = _resolve_users_for_request(db, cr)
        if users is None:
            return
        applicant_user_id, counselor_user_id = users
        start, end = request_window(db, cr)
        conv = _get_or_create_dm(
            db, applicant_user_id, counselor_user_id,
            "گفتگوی چت آنلاین شما ساخته شد؛ ارسال پیام فقط در زمان نوبت انتخابی "
            f"({start.strftime('%Y-%m-%d %H:%M')} تا {end.strftime('%H:%M')} UTC) فعال است.",
        )
        if conv is None:
            return
        cr.chat_conversation_id = conv.id
        db.flush()
    except Exception:  # noqa: BLE001 — سپر: پرداخت/رزرو نباید به‌خاطر گفتگو بشکند
        logger.exception("ensure_chat_for_request failed for request %s", cr.id)


def ensure_chat_for_appointment(db: Session, appt: Appointment) -> None:
    """اتصال گفتگوی دو نفرهٔ متقاضی↔مشاور به نوبت آنلاین (idempotent).

    اگر درخواستِ همین پرونده از قبل گفتگو داشت (فاز ۱۲۴b)، همان گفتگو adopt
    می‌شود تا گفتگوی تکراری نسازد. خودش flush می‌کند؛ commit با فراخواننده.
    """
    try:
        if appt.session_type != "online":
            return
        if appt.chat_conversation_id is not None:
            return  # از قبل متصل است

        # فاز ۱۲۴b — adopt گفتگوی ساخته‌شده از درخواست رزرو (بدون گفتگوی دوباره)
        cr = db.scalar(
            select(ConsultationRequest).where(
                ConsultationRequest.case_id == appt.case_id,
                ConsultationRequest.chat_conversation_id.is_not(None),
            ).order_by(ConsultationRequest.preferred_start_at.desc().nullslast()).limit(1)
        )
        if cr is not None:
            appt.chat_conversation_id = cr.chat_conversation_id
            db.flush()
            return

        case = db.get(Case, appt.case_id)  # فاز ۱۲۴b — رابطهٔ .case روی مدل نیست؛ مستقیم می‌خوانیم
        applicant_user_id = None
        if case is not None and case.applicant_id is not None:
            applicant_user_id = db.scalar(
                select(Applicant.user_id).where(Applicant.id == case.applicant_id)
            )
        counselor_user_id = db.scalar(
            select(Counselor.user_id).where(Counselor.id == appt.counselor_id)
        )
        if applicant_user_id is None or counselor_user_id is None:
            return  # حساب کاربری یکی از دو طرف هنوز ساخته نشده — گفتگو بعداً متصل می‌شود
        if applicant_user_id == counselor_user_id:
            return

        start, end = appointment_window(appt)
        conv = _get_or_create_dm(
            db, applicant_user_id, counselor_user_id,
            "گفتگوی متصل به نوبت آنلاین ساخته شد؛ ارسال پیام فقط از "
            f"{start.strftime('%Y-%m-%d %H:%M')} تا {end.strftime('%H:%M')} (UTC) فعال است.",
        )
        if conv is None:
            return
        appt.chat_conversation_id = conv.id
        db.flush()
    except Exception:  # noqa: BLE001 — سپر: ثبت نوبت نباید به‌خاطر گفتگو بشکند
        logger.exception("ensure_chat_for_appointment failed for appointment %s", appt.id)


def window_for_conversation(db: Session, conversation_id) -> dict | None:
    """پنجرهٔ زمانی گفتگو: اول از نوبت متصل، وگرنه از درخواست رزرو متصل."""
    appt = db.scalar(
        select(Appointment).where(Appointment.chat_conversation_id == conversation_id)
        .order_by(Appointment.scheduled_at.desc()).limit(1)
    )
    if appt is not None:
        return serialize_chat_window(db, appt)
    cr = db.scalar(
        select(ConsultationRequest).where(ConsultationRequest.chat_conversation_id == conversation_id)
        .order_by(ConsultationRequest.preferred_start_at.desc()).limit(1)
    )
    if cr is None:
        return None
    start, end = request_window(db, cr)
    duration = int((end - start).total_seconds() // 60)
    return {
        "appointment_id": None,
        "start_at": start.isoformat(),
        "end_at": end.isoformat(),
        "duration_minutes": duration,
        "appointment_status": None,
        "request_status": cr.status,
        "source": "request",
    }


def enforce_chat_window(db: Session, conversation_id) -> None:
    """گارد زمانی: پیام در گفتگوی متصل فقط داخل بازهٔ نوبت/درخواست مجاز است.

    گفتگوی عادی (بدون اتصال) تحت‌تأثیر نیست.
    """
    win = window_for_conversation(db, conversation_id)
    if win is None:
        return
    now = datetime.now(timezone.utc)
    start = datetime.fromisoformat(win["start_at"])
    end = datetime.fromisoformat(win["end_at"])
    if now < start:
        raise HTTPException(
            status_code=422,
            detail=f"این گفتگو متصل به نوبت آنلاین است و از {start.strftime('%Y-%m-%d %H:%M')} (UTC) فعال می‌شود",
        )
    if now > end:
        raise HTTPException(
            status_code=422,
            detail="زمان این گفتگو به پایان رسیده است؛ برای ادامهٔ مشاوره نوبت جدید رزرو کنید",
        )
