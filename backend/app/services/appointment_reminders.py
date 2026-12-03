"""فاز ۱۰۰ - BOOK-002: پیامک یادآوری نوبت (زمان‌بندی) — ماژول ۴ سند.

طراحی (هم‌راستا با الگوهای پروژه):
- صف ارسال، همان صف پیامک موجود B28 (``sms_outbox``) است؛ آداپتور
  ارسال (log/kavenegar/smsir) و «ارسال نهایی» مسئولیت این ماژول نیست و
  با ``process_sms_outbox`` انجام می‌شود.
- ردیف یادآوری به‌ازای (نوبت، فاصلهٔ ساعت) با قید یکتا ساخته می‌شود؛
  بنابراین اجرای مکرر حلقه/endpoint، پیامک تکراری نمی‌سازد (idempotent).
- جابه‌جایی نوبت: تا پیش از صف‌شدن، ``remind_at`` به زمان جدید می‌رود؛
  پس از صف‌شدن، یادآوری قبلی معتبر می‌ماند.
- گیرنده: موبایل مراجع پرونده (Applicant.mobile)؛ بدون موبایل → ردیف
  با وضعیت skipped و دلیل ثبت می‌شود (شفافیت عملیاتی، بدون پیامک خاموش).
- قرارداد زمانی سامانه: مقدار ذخیره‌شدهٔ ``scheduled_at`` نمایندهٔ ساعت
  محلی ایران است (همان قرارداد ``availability_conflict``)؛ مقایسه با
  «اکنون» به‌صورت naive-local انجام می‌شود و مقدار aware هم پذیرفته است.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.appointment import Appointment, AppointmentReminder, AppointmentStatus, ReminderStatus
from app.models.case import Case
from app.models.people import Applicant
from app.services.integrations import queue_sms
from app.services.audit import record_audit

MAX_LIMIT = 500


def _now_utc() -> datetime:
    """اکنون مطلق UTC — مبنای مقایسهٔ SQL با ستون timestamptz.

    قرارداد زمانی سامانه: مقدار naive ارسالی کلاینت با TZ نشست PG
    ذخیره می‌شود و همان ساعت دیواری را برمی‌گرداند؛ بنابراین مقایسهٔ
    درست، مقایسهٔ مطلق با aware-UTC است (همان الگوی counselor_appointments).
    """
    return datetime.now(timezone.utc)


def _sched(a: Appointment) -> datetime:
    """زمان نوبت به‌صورت naive (قرارداد سامانه: ساعت دیواری ایران).

    ستون timestamptz ممکن است مقدار aware برگرداند؛ برای مقایسه‌های
    پایتون‌سطح و ذخیرهٔ remind_at، همیشه naive می‌گیریم (همان قرارداد
    availability_conflict).
    """
    dt = a.scheduled_at
    return dt.replace(tzinfo=None) if dt.tzinfo is not None else dt


def process_appointment_reminders(
    db: Session,
    *,
    hours_before: int | None = None,
    limit: int = 200,
) -> dict:
    """اسکن نوبت‌های در پنجرهٔ یادآوری و قراردادن پیامک در صف B28.

    خروجی شمارنده‌ها برای گزارش عملیاتی/تست است. شکست هر ردیف جریان
    بقیه را متوقف نمی‌کند (همان قاعده fail-soft پروژه).
    """
    s = get_settings()
    offset = int(hours_before or s.appointment_reminder_hours_before)
    offset = max(1, min(int(offset), 168))
    limit = max(1, min(int(limit), MAX_LIMIT))

    now = _now_utc()
    window_end = now + timedelta(hours=offset)

    appointments = db.scalars(
        select(Appointment)
        .where(
            Appointment.status == AppointmentStatus.SCHEDULED,
            Appointment.scheduled_at > now,
            Appointment.scheduled_at <= window_end,
        )
        .order_by(Appointment.scheduled_at)
        .limit(limit)
    ).all()

    queued = skipped = rescheduled = 0
    for a in appointments:
        remind_at = _sched(a)
        rem = db.scalar(
            select(AppointmentReminder).where(
                AppointmentReminder.appointment_id == a.id,
                AppointmentReminder.offset_hours == offset,
            )
        )
        if rem is None:
            rem = AppointmentReminder(
                appointment_id=a.id, offset_hours=offset, remind_at=remind_at,
            )
            db.add(rem)
        elif rem.status == ReminderStatus.QUEUED:
            continue  # قبلاً صف شده — idempotent
        elif rem.status == ReminderStatus.PENDING and rem.remind_at != remind_at:
            rem.remind_at = remind_at  # نوبت جابه‌جا شده
            rescheduled += 1
        elif rem.status in (ReminderStatus.SKIPPED, ReminderStatus.FAILED):
            # اجازهٔ تلاش مجدد در اجرای بعدی (مثلاً موبایل بعداً ثبت شد)
            if rem.remind_at != remind_at:
                rem.remind_at = remind_at
                rescheduled += 1
        else:
            continue

        # گیرنده: موبایل مراجع پرونده
        case = db.get(Case, a.case_id)
        applicant = db.get(Applicant, case.applicant_id) if case else None
        mobile = (applicant.mobile or "").strip() if applicant else ""
        rem.recipient_mobile = mobile or None

        if not mobile:
            rem.status = ReminderStatus.SKIPPED
            rem.skip_reason = "بدون شمارهٔ موبایل مراجع"
            skipped += 1
            db.flush()
            continue

        from app.core.dates import format_jalali

        when = format_jalali(remind_at) or remind_at.strftime("%Y-%m-%d %H:%M")
        counselor = None
        try:
            from app.models.people import Counselor

            counselor = db.get(Counselor, a.counselor_id)
        except Exception:
            counselor = None
        c_name = f"{counselor.first_name} {counselor.last_name}".strip() if counselor else ""
        body = (
            "یادآوری نوبت — مرکز مشاوره رز\n"
            f"نوبت شما: {when}"
            + (f" | مشاور: {c_name}" if c_name else "")
            + (f" | محل: {a.location}" if a.location else "")
            + "\nبرای تغییر یا لغو با پذیرش تماس بگیرید."
        )
        row = queue_sms(db, recipient_mobile=mobile, purpose="appointment_reminder", body=body[:1000])
        if row is None:
            rem.status = ReminderStatus.FAILED
            rem.skip_reason = "صف پیامک در دسترس نیست"
            skipped += 1
        else:
            rem.status = ReminderStatus.QUEUED
            rem.sms_outbox_id = row.id
            rem.queued_at = datetime.now(timezone.utc)
            rem.skip_reason = None
            queued += 1
        db.flush()

    db.commit()
    record_audit(
        db, action="appointment.reminders.processed", entity_type="appointment_reminder",
        detail={"window_hours": offset, "scanned": len(appointments), "queued": queued,
                "skipped": skipped, "rescheduled": rescheduled},
    )
    return {
        "window_hours": offset,
        "scanned": len(appointments),
        "queued": queued,
        "skipped": skipped,
        "rescheduled": rescheduled,
    }


def reminders_status(db: Session, *, status: str | None, days: int | None, limit: int = 200) -> dict:
    """وضعیت یادآوری‌ها برای پنل (کارکنان)."""
    q = select(AppointmentReminder).order_by(AppointmentReminder.remind_at.desc()).limit(
        max(1, min(int(limit), MAX_LIMIT))
    )
    if status:
        q = q.where(AppointmentReminder.status == status)
    if days is not None:
        horizon = (_now_utc() + timedelta(days=max(0, int(days)))).replace(tzinfo=None)
        q = q.where(AppointmentReminder.remind_at <= horizon)
    rows = db.scalars(q).all()
    items = []
    for r in rows:
        a = db.get(Appointment, r.appointment_id)
        items.append({
            "id": str(r.id),
            "appointment_id": str(r.appointment_id),
            "offset_hours": r.offset_hours,
            "remind_at": r.remind_at.isoformat(),
            "status": r.status,
            "recipient_mobile": r.recipient_mobile,
            "skip_reason": r.skip_reason,
            "queued_at": r.queued_at.isoformat() if r.queued_at else None,
            "scheduled_at": a.scheduled_at.isoformat() if a else None,
        })
    return {"items": items, "total": len(items)}
