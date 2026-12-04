"""فاز ۳۶ - B28 سند جامع: صف خروجی پیامک (یکپارچه‌سازی‌های بیرونی).

- هر پیامک بیرونی (کپی اعلان‌ها) یک ردیف در صف پایگاه‌داده می‌سازد؛ ارسال
  واقعی بعداً توسط process انجام می‌شود (ADR-02: تا پیش از صف کار اختصاصی
  Celery/arq، صف در سطح DB نگه داشته می‌شود — همان الگوی email_outbox).
- آداپتور پلاگین‌پذیر همان الگوی D02/D03/D07:
  log = توسعه/آزمون بدون کلید (قطعی)؛ kavenegar/smsir فقط با کلید API؛
  کلید هرگز به کلاینت و به لاگ نمی‌رود.
- وضعیت disabled = سرویس پیامک پیکربندی نشده (شفافیت عملیاتی/DPO).

فاز ۱۰۰ موج ۳ - INT-001: توکن‌های SSO خروجی — رز دکتر به‌عنوان IdP برای
سامانه‌های خواهر (تکنورز/RoseCenter/حضور و غیاب/حسابداری): هر توکن JWT
HS256 یک‌بارمصرف با ttl کوتاه که مصرفش در این جدول ثبت می‌شود.
"""

import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class SmsOutboxStatus:
    PENDING = "pending"
    SENT = "sent"
    FAILED = "failed"
    DISABLED = "disabled"


class SmsOutbox(Base):
    __tablename__ = "sms_outbox"
    __table_args__ = (
        CheckConstraint(
            "status IN ('pending','sent','failed','disabled')", name="ck_sms_outbox_status"
        ),
        CheckConstraint(
            "provider IN ('log','kavenegar','smsir')", name="ck_sms_outbox_provider"
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    notification_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("notifications.id", ondelete="SET NULL"), nullable=True, index=True
    )
    recipient_mobile: Mapped[str] = mapped_column(String(20))
    purpose: Mapped[str] = mapped_column(String(30), default="notification")
    body: Mapped[str] = mapped_column(Text)
    provider: Mapped[str] = mapped_column(String(30), default="log")
    status: Mapped[str] = mapped_column(String(20), default="pending", index=True)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    last_error: Mapped[str | None] = mapped_column(String(500), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), index=True
    )
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


# فاز ۱۰۰ موج ۳ - INT-001: سامانه‌های خواهر با SSO خروجی رز
SSO_OUTBOUND_SYSTEMS = ("teknurz", "rose_center", "attendance", "accounting")


class SsoLaunchToken(Base):
    """INT-001 — توکن ورود یکتا به سامانهٔ خواهر (یک‌بارمصرف، ttl کوتاه).

    - jti همان claim توکن است؛ verify باید ردیف همین jti را «مصرف‌شده» کند؛
    - توکن منقضی/مصرف‌شده/ناشناخته = ۴۰۱؛ هیچ کلید secret در این جدول نیست.
    """

    __tablename__ = "sso_launch_tokens"
    __table_args__ = (
        CheckConstraint(
            "system IN ('teknurz','rose_center','attendance','accounting')",
            name="ck_sso_launch_system",
        ),
        Index("ix_sso_launch_user", "user_id"),
        Index("ix_sso_launch_created", "issued_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    jti: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    system: Mapped[str] = mapped_column(String(30))
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    consumed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ip: Mapped[str | None] = mapped_column(String(64), nullable=True)
