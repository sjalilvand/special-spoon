import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    CheckConstraint, Date, DateTime, ForeignKey, Index, Integer, Numeric,
    String, Text, UniqueConstraint, func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class VoucherStatus:
    REGISTERED = "registered"
    CONTACTED = "contacted"
    ACTIVE = "active"
    COMPLETED = "completed"
    SETTLED = "settled"
    EXPIRED = "expired"
    CANCELLED = "cancelled"


class OrgReferralVoucher(Base):
    __tablename__ = "org_referral_vouchers"
    __table_args__ = (
        CheckConstraint(
            "status IN ('registered','contacted','active','completed','settled','expired','cancelled')",
            name="ck_org_voucher_status",
        ),
        CheckConstraint(
            "patient_relation IN ('self','spouse','child','parent','other')",
            name="ck_org_voucher_relation",
        ),
        Index("ix_org_vouchers_org", "organization_id"),
        Index("ix_org_vouchers_emp_nid", "employee_national_id"),
        Index("ix_org_vouchers_mobile", "patient_mobile"),
        Index("ix_org_vouchers_case", "case_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="RESTRICT"), nullable=False
    )
    contract_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("contracts.id", ondelete="SET NULL"), nullable=True
    )
    voucher_number: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    issue_date: Mapped[date] = mapped_column(Date, nullable=False)
    expiry_date: Mapped[date | None] = mapped_column(Date, nullable=True)

    employee_national_id: Mapped[str] = mapped_column(String(20), nullable=False)
    employee_personnel_code: Mapped[str | None] = mapped_column(String(50), nullable=True)
    employee_full_name: Mapped[str] = mapped_column(String(200), nullable=False)

    patient_full_name: Mapped[str] = mapped_column(String(200), nullable=False)
    patient_relation: Mapped[str] = mapped_column(String(30), default="self")
    patient_mobile: Mapped[str] = mapped_column(String(20), nullable=False)

    applicant_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("applicants.id", ondelete="SET NULL"), nullable=True
    )
    case_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cases.id", ondelete="SET NULL"), nullable=True
    )

    max_sessions: Mapped[int] = mapped_column(Integer, default=10)
    used_sessions: Mapped[int] = mapped_column(Integer, default=0)
    max_tests: Mapped[int] = mapped_column(Integer, default=2)
    used_tests: Mapped[int] = mapped_column(Integer, default=0)

    status: Mapped[str] = mapped_column(String(30), default=VoucherStatus.REGISTERED)
    sms_sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    reception_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    reception_verified_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    settlement_statement_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("org_statements.id", ondelete="SET NULL"), nullable=True
    )
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    rows: Mapped[list["OrgReferralVoucherRow"]] = relationship(
        back_populates="voucher",
        cascade="all, delete-orphan",
        order_by="OrgReferralVoucherRow.row_number",
        lazy="selectin",
    )


class OrgReferralVoucherRow(Base):
    __tablename__ = "org_referral_voucher_rows"
    __table_args__ = (
        UniqueConstraint("voucher_id", "row_number", name="uq_voucher_row_num"),
        CheckConstraint("service_kind IN ('counseling','psych_test')", name="ck_voucher_row_kind"),
        CheckConstraint("status IN ('pending','confirmed','voided')", name="ck_voucher_row_status"),
        Index("ix_voucher_rows_voucher", "voucher_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    voucher_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("org_referral_vouchers.id", ondelete="CASCADE"), nullable=False
    )
    row_number: Mapped[int] = mapped_column(Integer, nullable=False)
    service_kind: Mapped[str] = mapped_column(String(30), default="counseling")
    service_date: Mapped[date] = mapped_column(Date, nullable=False)
    appointment_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("appointments.id", ondelete="SET NULL"), nullable=True
    )
    session_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("sessions.id", ondelete="SET NULL"), nullable=True
    )
    psych_attempt_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("psych_attempts.id", ondelete="SET NULL"), nullable=True
    )
    counselor_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("counselors.id", ondelete="SET NULL"), nullable=True
    )
    counselor_confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    client_confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    gross_amount: Mapped[Decimal] = mapped_column(Numeric(16, 2), default=0)
    org_share_amount: Mapped[Decimal] = mapped_column(Numeric(16, 2), default=0)
    applicant_share_amount: Mapped[Decimal] = mapped_column(Numeric(16, 2), default=0)
    status: Mapped[str] = mapped_column(String(20), default="confirmed")
    note: Mapped[str | None] = mapped_column(String(500), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    voucher: Mapped["OrgReferralVoucher"] = relationship(back_populates="rows")


class CaseTestAssignment(Base):
    __tablename__ = "case_test_assignments"
    __table_args__ = (
        CheckConstraint("execution_mode IN ('in_clinic','online_link')", name="ck_case_test_mode"),
        CheckConstraint("status IN ('assigned','in_progress','completed','cancelled')", name="ck_case_test_status"),
        Index("ix_case_test_assign_case", "case_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    case_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("cases.id", ondelete="CASCADE"), nullable=False
    )
    test_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("psych_tests.id", ondelete="RESTRICT"), nullable=False
    )
    voucher_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("org_referral_vouchers.id", ondelete="SET NULL"), nullable=True
    )
    assigned_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    execution_mode: Mapped[str] = mapped_column(String(20), default="in_clinic")
    status: Mapped[str] = mapped_column(String(20), default="assigned")
    attempt_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("psych_attempts.id", ondelete="SET NULL"), nullable=True
    )
    counselor_note: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    assigned_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
