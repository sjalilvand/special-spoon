import uuid
from datetime import datetime

from sqlalchemy import (
    CheckConstraint, DateTime, ForeignKey, Index, Integer, Numeric, String, UniqueConstraint, func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class AppointmentStatus:
    SCHEDULED = "scheduled"
    DONE = "done"
    CANCELLED = "cancelled"
    NO_SHOW = "no_show"


class SessionNoteStatus:
    DRAFT = "draft"
    FINAL = "final"


class Appointment(Base):
    __tablename__ = "appointments"
    __table_args__ = (
        CheckConstraint(
            "status IN ('scheduled','done','cancelled','no_show')",
            name="ck_appointments_status",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    case_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cases.id", ondelete="RESTRICT"), index=True
    )
    counselor_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("counselors.id", ondelete="RESTRICT"), index=True
    )
    scheduled_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    duration_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    location: Mapped[str | None] = mapped_column(String(200), nullable=True)
    status: Mapped[str] = mapped_column(String(20), default=AppointmentStatus.SCHEDULED)
    note: Mapped[str | None] = mapped_column(String(500), nullable=True)
    # فاز ۲۸ - B06/B07: خدمت نوبت + snapshot قیمت از تعرفه نسخه‌دار
    # (قیمت سفارش گذشته با تغییر تعرفه تغییر نمی‌کند - بند B07)
    service_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("services.id", ondelete="RESTRICT"), nullable=True, index=True
    )
    tariff_version_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tariff_versions.id", ondelete="RESTRICT"), nullable=True
    )
    price_amount: Mapped[int | None] = mapped_column(Numeric(16, 2), nullable=True)
    price_currency: Mapped[str | None] = mapped_column(String(3), nullable=True)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class Session(Base):
    """جلسه واقعاً انجام‌شده - عدم حضور در این جدول ثبت نمی‌شود (بند ۶.۴)."""

    __tablename__ = "sessions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    case_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cases.id", ondelete="RESTRICT"), index=True
    )
    appointment_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("appointments.id", ondelete="SET NULL"), nullable=True
    )
    counselor_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("counselors.id", ondelete="RESTRICT"), index=True
    )
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    session_number: Mapped[int] = mapped_column(Integer, default=1)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class SessionNoteRevision(Base):
    """یادداشت جلسه - پیش‌نویس/نهایی و نسخه‌دار (بند ۶.۴ و ۷.۱)."""

    __tablename__ = "session_note_revisions"
    __table_args__ = (
        CheckConstraint("status IN ('draft','final')", name="ck_session_note_status"),
        UniqueConstraint("session_id", "version", name="uq_session_note_version"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    session_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("sessions.id", ondelete="RESTRICT"), index=True
    )
    version: Mapped[int] = mapped_column(Integer, default=1)
    content: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    status: Mapped[str] = mapped_column(String(20), default=SessionNoteStatus.DRAFT)
    author_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class ReminderStatus:
    PENDING = "pending"    # در انتظار رسیدن زمان صف‌شدن
    QUEUED = "queued"      # در صف پیامک (sms_outbox) قرار گرفت
    SKIPPED = "skipped"    # رد شد (بدون موبایل گیرنده / نوبت لغوشده)
    FAILED = "failed"      # صف‌شدن ناموفق بود


class AppointmentReminder(Base):
    """فاز ۱۰۰ - BOOK-002: یادآوری نوبت — یک ردیف به‌ازای (نوبت، فاصلهٔ زمانی).

    - قید یکتا (appointment_id, offset_hours) تکرار یادآوری را ناممکن می‌کند
      (اجرای مکرر حلقهٔ زمان‌بندی idempotent است).
    - با جابه‌جایی نوبت، remind_at تنها تا پیش از queued به‌روزرسانی می‌شود؛
      پس از صف‌شدن، پیامک قبلی معتبر می‌ماند و یادآوری جدید صفحهٔ کلید
      یکتا را در offset دیگر می‌گیرد.
    """

    __tablename__ = "appointment_reminders"
    __table_args__ = (
        UniqueConstraint("appointment_id", "offset_hours", name="uq_appointment_reminder"),
        CheckConstraint("offset_hours >= 1 AND offset_hours <= 168", name="ck_appointment_reminder_offset"),
        Index("ix_appointment_reminders_status_remind", "status", "remind_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    appointment_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("appointments.id", ondelete="CASCADE"), nullable=False, index=True
    )
    offset_hours: Mapped[int] = mapped_column(Integer, default=24)
    remind_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    status: Mapped[str] = mapped_column(String(20), default=ReminderStatus.PENDING, index=True)
    recipient_mobile: Mapped[str | None] = mapped_column(String(20), nullable=True)
    skip_reason: Mapped[str | None] = mapped_column(String(200), nullable=True)
    sms_outbox_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("sms_outbox.id", ondelete="SET NULL"), nullable=True
    )
    queued_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
