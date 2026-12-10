"""فاز ۱۲۴ — گفتگوی چت متصل به نوبت آنلاین (درخواست کارفرما).

قراردادها:
- وقتی نوبتی با ``session_type='online'`` (چت آنلاین) ثبت می‌شود و هم
  کاربرِ متقاضی و هم کاربرِ مشاور شناخته‌شده‌اند، یک گفتگوی دو نفره
  (get-or-create) بین آن دو ساخته و به نوبت متصل می‌شود
  (``appointments.chat_conversation_id``).
- پیام‌گذاری در گفتگوی متصل فقط بین ``scheduled_at`` و ``scheduled_at +
  duration_minutes`` مجاز است؛ پیش/پس از آن با خطای روشن رد می‌شود
  (``enforce_chat_window``). گاردِ فقط نوبت‌های status='scheduled' نیست —
  پس از اتمام بازه هم بسته است، حتی اگر وضعیت نوبت هنوز به‌روز نشده باشد.
- هر خطا در ساخت گفتگو هرگز ثبت نوبت را نمی‌شکند (سپر like applicant_account).
"""
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.appointment import Appointment
from app.models.chat import Conversation, ConversationKind, ConversationMember, Message, MessageKind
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


def serialize_chat_window(db: Session, appt: Appointment) -> dict:
    start, end = appointment_window(appt)
    return {
        "appointment_id": str(appt.id),
        "start_at": start.isoformat(),
        "end_at": end.isoformat(),
        "duration_minutes": appt.duration_minutes or DEFAULT_CHAT_DURATION_MINUTES,
        "appointment_status": appt.status,
    }


def ensure_chat_for_appointment(db: Session, appt: Appointment) -> None:
    """ساخت/اتصال گفتگوی دو نفرهٔ متقاضی↔مشاور برای نوبت آنلاین (idempotent).

    فقط داخل نشستِ فعال صدا زده می‌شود؛ خودش flush می‌کند اما commit با
    فراخواننده است. هر خطا فقط لاگ می‌شود و مسیر اصلی (ثبت نوبت) سالم می‌ماند.
    """
    try:
        if appt.session_type != "online":
            return
        if appt.chat_conversation_id is not None:
            return  # از قبل متصل است
        case = appt.case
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

        a_user = db.get(User, applicant_user_id)
        c_user = db.get(User, counselor_user_id)
        if a_user is None or c_user is None:
            return
        if a_user.status != UserStatus.ACTIVE or c_user.status != UserStatus.ACTIVE:
            return

        # get-or-create DM بر پایهٔ اشتراک عضویت دو نفره (هم‌الگوی chat API)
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

        start, end = appointment_window(appt)
        appt.chat_conversation_id = conv.id
        db.add(Message(
            conversation_id=conv.id, kind=MessageKind.SYSTEM,
            body=(
                "گفتگوی متصل به نوبت آنلاین ساخته شد؛ ارسال پیام فقط از "
                f"{start.strftime('%Y-%m-%d %H:%M')} تا {end.strftime('%H:%M')} (UTC) فعال است."
            ),
        ))
        db.flush()
    except Exception:  # noqa: BLE001 — سپر: ثبت نوبت نباید به‌خاطر گفتگو بشکند
        logger.exception("ensure_chat_for_appointment failed for appointment %s", appt.id)


def window_for_conversation(db: Session, conversation_id) -> dict | None:
    """پنجرهٔ زمانی گفتگو در صورت اتصال به یک نوبت آنلاین؛ برای سریالایز چت."""
    appt = db.scalar(
        select(Appointment).where(Appointment.chat_conversation_id == conversation_id)
        .order_by(Appointment.scheduled_at.desc()).limit(1)
    )
    return serialize_chat_window(db, appt) if appt is not None else None


def enforce_chat_window(db: Session, conversation_id) -> None:
    """گارد زمانی: پیام در گفتگوی متصل به نوبت فقط داخل بازهٔ نوبت مجاز است.

    پس از پایان بازه گفتگو برای همیشه بسته است (درخواست کارفرما)، حتی اگر
    وضعیت نوبت هنوز به‌روز نشده باشد. گفتگوی عادی (بدون اتصال) تحت‌تأثیر نیست.
    """
    appt = db.scalar(
        select(Appointment).where(Appointment.chat_conversation_id == conversation_id)
        .order_by(Appointment.scheduled_at.desc()).limit(1)
    )
    if appt is None:
        return
    now = datetime.now(timezone.utc)
    start, end = appointment_window(appt)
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
