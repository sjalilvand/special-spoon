# -*- coding: utf-8 -*-
"""فاز ۱۱۹ — P1-01 سند توسعه: اعلان‌های چرخه نوبت.

قواعد سند:
- اعلان فقط پس از commit تغییر نوبت ساخته می‌شود (فراخوان بعد از db.commit).
- متن عمومی است — هیچ دادهٔ بالینی/تشخیص/یادداشت مشاور در آن نمی‌آید (AC-14).
- گیرنده از رابطهٔ معتبر نوبت → پرونده → متقاضی (user فعال) و مشاور تعیین می‌شود.
- شکست اعلان هرگز عملیات نوبت را نمی‌شکند (notify_user خودش SAVEPOINT دارد؛
  این لایه هم کل زنجیره را try/except می‌کند).
- یادآوری با dedup یک‌بارمصرف برای هر (نوبت، گیرنده) — اجرای تکراری job پیام مضاعف نمی‌سازد.
"""
from __future__ import annotations

import uuid
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.booking import WALL_OFFSET  # قرارداد ذخیره‌سازی (دیوار = UTC+3:30)
from app.core.config import get_settings
from app.models.appointment import Appointment, AppointmentStatus
from app.models.case import Case
from app.models.people import Counselor
from app.models.notification import Notification
from app.models.people import Applicant
from app.models.user import User, UserStatus
from app.services.notifications import notify_user

settings = get_settings()

# قرارداد ذخیره‌سازی core.booking: مقدار scheduled_at «ساعت دیوار ایران» است
# (برچسب UTC روی زمان دیوار؛ _now_wall = now(UTC)+3:30). پس برای نمایش،
# هیچ آفستی اضافه نمی‌شود — افزودن آفست دوباره، اعلان‌ها را ۳/۵ ساعت جلو می‌انداخت.

def _wall_label(dt) -> str:
    """نمایش زمان نوبت در ساعت محلی ایران — مقدار ذخیره‌شده خودِ دیوار است (بدون دادهٔ بالینی)."""
    return f"{dt.year:04d}-{dt.month:02d}-{dt.day:02d} ساعت {dt.hour:02d}:{dt.minute:02d}"


def _counselor_name(counselor) -> str:
    """نام عمومی مشاور — مدل Counselor فیلد full_name ندارد (دو ستون جدا)."""
    if counselor is None:
        return ""
    return f"{getattr(counselor, 'first_name', '')} {getattr(counselor, 'last_name', '')}".strip()


def _appointment_context(db: Session, a: Appointment) -> dict:
    """گیرنده‌های مجاز + نام مشاور (عمومی)."""
    case = db.get(Case, a.case_id) if a.case_id else None
    applicant = db.get(Applicant, case.applicant_id) if case is not None and case.applicant_id else None
    user = db.get(User, applicant.user_id) if applicant is not None and applicant.user_id else None
    counselor = db.get(Counselor, a.counselor_id) if a.counselor_id else None
    cuser = db.get(User, counselor.user_id) if counselor is not None and counselor.user_id else None
    return {
        "requester_user": user if (user is not None and user.status == UserStatus.ACTIVE) else None,
        "counselor_user": cuser if (cuser is not None and cuser.status == UserStatus.ACTIVE) else None,
        "counselor_name": _counselor_name(counselor),
    }


def _emit(db: Session, recipient_user_id, event_code: str, title: str, body: str,
          appointment_id) -> None:
    if recipient_user_id is None:
        return
    try:
        notify_user(
            db,
            recipient_user_id=recipient_user_id,
            event_code=event_code,
            title=title,
            body=body,
            category="appointment",
            severity="info",
            entity_type="appointment",
            entity_id=str(appointment_id),
        )
    except Exception:  # noqa: BLE001 — اعلان هرگز عملیات نوبت را نمی‌شکند
        pass


def notify_appointment_confirmed(db: Session, a: Appointment) -> None:
    """AppointmentConfirmed — پس از commit ثبت نوبت."""
    try:
        ctx = _appointment_context(db, a)
        when = _wall_label(a.scheduled_at)
        body = f"نوبت مشاوره شما برای {when} ثبت شد."
        if ctx["counselor_name"]:
            body += f" مشاور: {ctx['counselor_name']}."
        _emit(db, ctx["requester_user"].id if ctx["requester_user"] else None,
              "appointment.confirmed", "ثبت نوبت مشاوره", body + " جزئیات در پنل کاربری.", a.id)
        cbody = f"نوبت جدید برای {when} در پرونده ثبت شد."
        _emit(db, ctx["counselor_user"].id if ctx["counselor_user"] else None,
              "appointment.confirmed", "نوبت جدید در پرونده", cbody, a.id)
    except Exception:  # noqa: BLE001
        pass


def notify_appointment_rescheduled(db: Session, a: Appointment, *, old_start) -> None:
    """AppointmentRescheduled — زمان جدید پس از commit جابه‌جایی."""
    try:
        ctx = _appointment_context(db, a)
        body = f"زمان نوبت شما به {_wall_label(a.scheduled_at)} تغییر کرد."
        if old_start is not None:
            body += f" (زمان قبلی: {_wall_label(old_start)})"
        _emit(db, ctx["requester_user"].id if ctx["requester_user"] else None,
              "appointment.rescheduled", "تغییر زمان نوبت", body, a.id)
        _emit(db, ctx["counselor_user"].id if ctx["counselor_user"] else None,
              "appointment.rescheduled", "تغییر زمان نوبت پرونده",
              f"زمان نوبت پرونده به {_wall_label(a.scheduled_at)} تغییر کرد.", a.id)
    except Exception:  # noqa: BLE001
        pass


def notify_appointment_cancelled(db: Session, a: Appointment) -> None:
    """AppointmentCancelled — پس از commit لغو."""
    try:
        ctx = _appointment_context(db, a)
        body = f"نوبت {_wall_label(a.scheduled_at)} لغو شد. برای هماهنگی زمان دیگر با پذیرش تماس بگیرید."
        _emit(db, ctx["requester_user"].id if ctx["requester_user"] else None,
              "appointment.cancelled", "لغو نوبت مشاوره", body, a.id)
        _emit(db, ctx["counselor_user"].id if ctx["counselor_user"] else None,
              "appointment.cancelled", "لغو نوبت پرونده",
              f"نوبت {_wall_label(a.scheduled_at)} لغو شد.", a.id)
    except Exception:  # noqa: BLE001
        pass


def _reminder_already_sent(db: Session, recipient_user_id, appointment_id) -> bool:
    return db.scalar(
        select(Notification.id).where(
            Notification.recipient_user_id == recipient_user_id,
            Notification.event_code == "appointment.reminder",
            Notification.entity_id == str(appointment_id),
        )
    ) is not None


def send_due_reminders(db: Session, *, hours_before: int | None = None) -> int:
    """AppointmentReminder — job دوره‌ای؛ idempotent (یک اعلان برای هر نوبت/گیرنده).

    مقایسه با «الان دیوار» (قرارداد ذخیره‌سازی) — مقایسه با now واقعی UTC
    یادآوری را ۳/۵ ساعت زودتر از موعد می‌انداخت.
    """
    hours = hours_before if hours_before is not None else settings.appointment_reminder_hours_before
    now_wall = __import__("datetime").datetime.now(__import__("datetime").timezone.utc) + WALL_OFFSET
    horizon = now_wall + timedelta(hours=hours)
    sent = 0
    rows = db.scalars(
        select(Appointment).where(
            Appointment.status == AppointmentStatus.SCHEDULED,
            Appointment.scheduled_at > now_wall,
            Appointment.scheduled_at <= horizon,
        )
    ).all()
    for a in rows:
        try:
            ctx = _appointment_context(db, a)
            body = f"یادآوری: نوبت مشاوره شما در {_wall_label(a.scheduled_at)} برگزار می‌شود."
            if ctx["counselor_name"]:
                body += f" مشاور: {ctx['counselor_name']}."
            for key in ("requester_user", "counselor_user"):
                u = ctx[key]
                if u is None or _reminder_already_sent(db, u.id, a.id):
                    continue
                _emit(db, u.id, "appointment.reminder", "یادآوری نوبت مشاوره", body, a.id)
                sent += 1
        except Exception:  # noqa: BLE001
            continue
    db.commit()
    return sent


def pump_outboxes(db: Session, *, limit: int = 50) -> dict:
    """پمپ صندوق ایمیل/پیامک — جایگزین فراخوان دستی ادمین؛ برای تسک زمان‌بندی‌شده."""
    out = {}
    try:
        from app.services.email_outbox import process_outbox
        out["email"] = process_outbox(db, limit=limit)
    except Exception as exc:  # noqa: BLE001
        out["email"] = f"error: {exc}"
    try:
        from app.services.integrations import process_sms_outbox
        out["sms"] = process_sms_outbox(db, limit=limit)
    except Exception as exc:  # noqa: BLE001
        out["sms"] = f"error: {exc}"
    db.commit()
    return out
