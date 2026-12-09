"""فاز ۱۱۲ — پذیرش سازمانی (سند توسعهٔ ثبت درخواست، رزرو نوبت و خدمات مشاوره).

چهار موجودیت جدید بر پایهٔ بند‌های ۶، ۸، ۱۰، ۱۱ و ۱۲ سند:

- ``OrganizationIntakePolicy``  — قواعد اختصاصی پذیرش هر سازمان (بند ۱۰)؛
- ``OrganizationReferral``      — معرفی‌نامهٔ سازمانی: شماره، تاریخ، اعتبار و
  فایل اسکن (بند ۶ـ۳ و ۷ـ۱)؛
- ``ReferralVerification``      — نتیجهٔ کنترل کارت ملی/پیامک/معرفی‌نامه با
  کاربر و زمان کنترل (بند ۶ـ۲)؛
- ``OrganizationServiceRecord`` — رکورد خدمت قابل گزارش به سازمان، بدون
  محتوای بالینی (بند ۶ـ۷ و ۱۵)؛ رکوردهای جلسهٔ بالینی در «جلسات» موجود
  باقی می‌مانند و داده تکراری نگه داشته نمی‌شود.

نکتهٔ محرمانگی (بند ۱۴): این موجودیت‌ها فقط دادهٔ اداری حمل می‌کنند؛
یادداشت بالینی در پرونده/جلسه محرمانه می‌ماند و گزارش سازمانی از همین
رکوردهای اداری ساخته می‌شود.
"""
from __future__ import annotations

import uuid
from datetime import date, datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base

# کانال ورود درخواست = request_type موجود در ConsultationRequest
# (online | in_person | phone) — بند ۲ سند: کانال از نوع پذیرش جداست.
INTAKE_TYPES = ("open", "organizational", "referred")
REFERRAL_METHODS = ("paper", "file", "list", "api")
REFERRAL_STATUSES = ("pending", "verified", "mismatch", "accepted", "rejected", "cancelled")
VERIFY_METHODS = ("id_card", "sms", "letter")
VERIFY_RESULTS = ("match", "mismatch", "pending")
SERVICE_RECORD_STATUSES = ("done", "cancelled", "no_show")


class OrganizationIntakePolicy(Base):
    """قواعد پذیرش هر سازمان — بند ۱۰ سند (قابل تعمیم به سازمان‌های بعدی)."""

    __tablename__ = "organization_intake_policies"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), unique=True
    )
    # روش معرفی: معرفی‌نامه کاغذی | فایل الکترونیکی | فهرست معرفی‌شدگان | API
    referral_method: Mapped[str] = mapped_column(String(20), default="paper")
    # الزام رزرو قبلی
    booking_required: Mapped[bool] = mapped_column(Boolean, default=True)
    # کنترل کارت ملی (تطبیق کد ملی/نام)
    require_id_card: Mapped[bool] = mapped_column(Boolean, default=True)
    # فاز ۱۱۳ — الزام بارگذاری اسکن معرفی‌نامه پیش از تأیید پذیرش
    require_file: Mapped[bool] = mapped_column(Boolean, default=False)
    # تطبیق پیامک معرفی/تأیید و ثبت منبع اعتبارسنجی
    require_sms_match: Mapped[bool] = mapped_column(Boolean, default=False)
    # مدت اعتبار معرفی‌نامه (روز) — خالی = بدون سقف اعتبار
    referral_validity_days: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # سقف جلسات هر دوره خدمت (طبق قرارداد) — خالی = بدون سقف
    session_cap: Mapped[int | None] = mapped_column(Integer, nullable=True)
    note: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class OrganizationReferral(Base):
    """معرفی‌نامهٔ سازمانی — شماره/تاریخ/اعتبار + اسکن امن (بند ۶ـ۳، ۷ـ۱)."""

    __tablename__ = "organization_referrals"
    __table_args__ = (
        # شمارهٔ معرفی‌نامه در محدودهٔ هر سازمان یکتاست (بند ۱۴ سند)
        UniqueConstraint("organization_id", "referral_no", name="uq_org_referral_no"),
        CheckConstraint(
            "status IN ('pending','verified','mismatch','accepted','rejected','cancelled')",
            name="ck_org_referral_status",
        ),
        Index("ix_org_referral_org_status", "organization_id", "status"),
        Index("ix_org_referral_applicant", "applicant_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE")
    )
    applicant_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("applicants.id", ondelete="SET NULL"), nullable=True
    )
    consultation_request_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("consultation_requests.id", ondelete="SET NULL"), nullable=True
    )
    referral_no: Mapped[str] = mapped_column(String(80))
    referral_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    valid_until: Mapped[date | None] = mapped_column(Date, nullable=True)
    # فایل اسکن معرفی‌نامه — ذخیره‌سازی امن + اسکن AV (بند ۱۴)
    file_path: Mapped[str | None] = mapped_column(String(400), nullable=True)
    file_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    file_size: Mapped[int | None] = mapped_column(Integer, nullable=True)
    file_scan_status: Mapped[str | None] = mapped_column(String(30), nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="pending")
    verify_note: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    verified_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    accepted_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ReferralVerification(Base):
    """نتیجهٔ هر کنترل مدارک — کارت ملی، پیامک یا معرفی‌نامه (بند ۶ـ۲)."""

    __tablename__ = "referral_verifications"
    __table_args__ = (
        CheckConstraint(
            "method IN ('id_card','sms','letter')",
            name="ck_referral_verify_method",
        ),
        CheckConstraint(
            "result IN ('match','mismatch','pending')",
            name="ck_referral_verify_result",
        ),
        Index("ix_referral_verification_referral", "referral_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    referral_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("organization_referrals.id", ondelete="CASCADE")
    )
    method: Mapped[str] = mapped_column(String(20))
    result: Mapped[str] = mapped_column(String(20))
    note: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    checked_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    checked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class OrganizationServiceRecord(Base):
    """رکورد خدمت ارائه‌شده به سازمان — فقط دادهٔ اداریِ قابل گزارش (بند ۶ـ۷)."""

    __tablename__ = "organization_service_records"
    __table_args__ = (
        CheckConstraint(
            "status IN ('done','cancelled','no_show')",
            name="ck_org_service_status",
        ),
        Index("ix_org_service_org_date", "organization_id", "service_date"),
        Index("ix_org_service_applicant", "applicant_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE")
    )
    applicant_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("applicants.id", ondelete="SET NULL"), nullable=True
    )
    referral_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("organization_referrals.id", ondelete="SET NULL"), nullable=True
    )
    consultation_request_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("consultation_requests.id", ondelete="SET NULL"), nullable=True
    )
    case_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cases.id", ondelete="SET NULL"), nullable=True
    )
    counselor_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("counselors.id", ondelete="SET NULL"), nullable=True
    )
    service_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("services.id", ondelete="SET NULL"), nullable=True
    )
    service_date: Mapped[date] = mapped_column(Date)
    service_type: Mapped[str] = mapped_column(String(100))
    # شمارهٔ ترتیبی جلسه در دورهٔ خدمت — مستقل از شمارهٔ نوبت (بند ۶ـ۶)
    session_no: Mapped[int | None] = mapped_column(Integer, nullable=True)
    duration_min: Mapped[int | None] = mapped_column(Integer, nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="done")
    # یادداشت اداری غیربالینی — محتوای بالینی در جلسه/پرونده محرمانه می‌ماند
    note: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
