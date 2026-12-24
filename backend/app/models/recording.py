# -*- coding: utf-8 -*-
"""فاز ۱۳۷ — بخش ۴ و ۵ سند اجرایی: ضبط جلسات مشاوره + تبدیل گفتار به متن.

قواعد سند (بخش چهارم):
- ضبط بدون رضایت معتبر «همهٔ طرفین» هرگز شروع نمی‌شود (۴-۱).
- رضایت دوطرفه، نسخه‌دار (ConsentVersion kind=recording) و با اسنپ‌شات متن
  در لحظهٔ تصمیم ثبت می‌شود؛ هر طرف می‌تواند رد یا لغو کند.
- فایل ضبط از فضای عمومی جدا است: StoredFile با sensitivity=confidential و
  context=session_recording؛ دانلود فقط با بلیت HMAC کوتاه‌مدت و با audit.
- وضعیت ضبط در دیتابیس ثبت می‌شود؛ قطع اینترنت → interrupted (فایل ناقص
  با علامت روشن، نه فایل تکراری یا خاموش‌شدهٔ بی‌علامت).
- متن جلسه «پیش‌نویس» است تا تأیید مشاور؛ تأییدشده فقط برای دسترسی بالینی.
"""
import uuid
from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base

RECORDING_STATUSES = (
    "recording",
    "completed",
    "interrupted",
    "discarded",
    "expired",
)
RECORDING_MEDIA = ("audio", "video")
CONSENT_DECISIONS = ("granted", "refused", "revoked")
CONSENT_PARTY_ROLES = ("counselor", "client")
TRANSCRIPT_STATUSES = ("draft", "pending_review", "approved")


class SessionRecording(Base):
    """ضبط یک جلسهٔ مشاوره — لنگر: تماس واقعی گفتگو (call_sessions).

    جدول فایل فیزیکی StoredFile است (context=session_recording)؛ این ردیف
    فرادادهٔ چرخهٔ ضبط + وضعیت رضایت + سیاست نگهداری را نگه می‌دارد.
    """

    __tablename__ = "session_recordings"
    __table_args__ = (
        CheckConstraint("status IN ('recording','completed','interrupted','discarded','expired')", name="ck_session_recordings_status"),
        CheckConstraint("media IN ('audio','video')", name="ck_session_recordings_media"),
        Index("ix_session_recordings_case", "case_id"),
        Index("ix_session_recordings_call", "call_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    case_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cases.id", ondelete="RESTRICT"), nullable=False
    )
    appointment_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("appointments.id", ondelete="SET NULL"), nullable=True
    )
    call_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("call_sessions.id", ondelete="RESTRICT"), nullable=False
    )
    conversation_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("conversations.id", ondelete="SET NULL"), nullable=True
    )
    media: Mapped[str] = mapped_column(String(10), default="audio")
    status: Mapped[str] = mapped_column(String(20), default="recording", index=True)
    started_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    stopped_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    duration_sec: Mapped[int] = mapped_column(Integer, default=0)
    chunk_count: Mapped[int] = mapped_column(Integer, default=0)
    size_bytes: Mapped[int] = mapped_column(Integer, default=0)
    sha256: Mapped[str | None] = mapped_column(String(64), nullable=True)
    mime: Mapped[str] = mapped_column(String(100), default="audio/webm")
    storage_key: Mapped[str | None] = mapped_column(String(120), nullable=True)
    storage: Mapped[str | None] = mapped_column(String(20), nullable=True)
    file_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("files.id", ondelete="SET NULL"), nullable=True
    )
    retention_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    stop_reason: Mapped[str | None] = mapped_column(String(200), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class RecordingConsent(Base):
    """رضایت ضبط هر طرف — تصمیم آخر هر (تماس، کاربر) ملاک است.

    تصمیم‌ها append-only هستند: رد/لغو، ردیف جدید می‌سازد تا تاریخچهٔ
    تصمیم‌ها از بین نرود (الزام «امکان لغو رضایت و توقف ضبط»).
    """

    __tablename__ = "recording_consents"
    __table_args__ = (
        CheckConstraint("decision IN ('granted','refused','revoked')", name="ck_recording_consents_decision"),
        CheckConstraint("party_role IN ('counselor','client')", name="ck_recording_consents_party"),
        Index("ix_recording_consents_call_party", "call_id", "party_user_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    call_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("call_sessions.id", ondelete="SET NULL"), nullable=True, index=True
    )
    conversation_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("conversations.id", ondelete="SET NULL"), nullable=True
    )
    appointment_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("appointments.id", ondelete="SET NULL"), nullable=True
    )
    case_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cases.id", ondelete="SET NULL"), nullable=True
    )
    party_user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    party_role: Mapped[str] = mapped_column(String(20), default="client")
    decision: Mapped[str] = mapped_column(String(20), nullable=False)
    consent_version_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("consent_versions.id", ondelete="SET NULL"), nullable=True
    )
    text_snapshot: Mapped[str | None] = mapped_column(Text, nullable=True)
    decided_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    ip: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class SessionTranscript(Base):
    """متن مکالمه — خروجی STT همیشه «پیش‌نویس» است تا تأیید مشاور (۵-۳).

    متن تأییدشده ملاک پرونده است؛ ویرایش پس از تأیید مسدود است و
    بازگشایی فقط با ایجاد وضعیت pending_review توسط مسئول فنی ممکن است.
    """

    __tablename__ = "session_transcripts"
    __table_args__ = (
        CheckConstraint("status IN ('draft','pending_review','approved')", name="ck_session_transcripts_status"),
        Index("ix_session_transcripts_case", "case_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    case_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cases.id", ondelete="RESTRICT"), nullable=False
    )
    appointment_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("appointments.id", ondelete="SET NULL"), nullable=True
    )
    recording_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("session_recordings.id", ondelete="SET NULL"), nullable=True, unique=True
    )
    call_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("call_sessions.id", ondelete="SET NULL"), nullable=True
    )
    language: Mapped[str] = mapped_column(String(10), default="fa")
    status: Mapped[str] = mapped_column(String(20), default="draft", index=True)
    full_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    segments: Mapped[list | None] = mapped_column(JSONB, nullable=True)  # [{start_ms,end_ms,speaker,text}]
    engine: Mapped[str | None] = mapped_column(String(40), nullable=True)
    engine_meta: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    approved_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    edited_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
