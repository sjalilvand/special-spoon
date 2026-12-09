"""فاز ۱۱۲ — پذیرش سازمانی: قواعد پذیرش، معرفی‌نامه، کنترل مدارک و رکورد خدمت.

بر پایهٔ سند «فرایند ثبت درخواست پذیرش، رزرو نوبت و ارائه خدمات مشاوره»
(بند ۶، ۸، ۱۰، ۱۱ و ۱۲):

- جدول ``organization_intake_policies`` — قواعد اختصاصی پذیرش هر سازمان؛
- جدول ``organization_referrals`` — معرفی‌نامهٔ سازمانی + اسکن امن؛
- جدول ``referral_verifications`` — نتیجهٔ کنترل کارت ملی/پیامک/معرفی‌نامه؛
- جدول ``organization_service_records`` — رکورد اداری خدمت قابل گزارش؛
- دو ستون ``consultation_requests.intake_type`` و
  ``consultation_requests.organization_id`` — نوع پذیرش و سازمان؛
- seed اولیهٔ سازمان «بانک مسکن» (slug=bank-maskan) + قواعد پیشنهادی
  بند ۱۰ـ۱ سند (معرفی‌نامهٔ کاغذی، رزرو الزامی، کنترل کارت ملی،
  تطبیق پیامک) — فقط در صورت نبودِ سازمان.
"""
from __future__ import annotations

import uuid

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import UUID

revision = "0060_phase112_org_intake"
down_revision = "0059_phase110_profile"
branch_labels = None
depends_on = None


def _has_table(conn, name: str) -> bool:
    row = conn.execute(
        sa.text(
            "SELECT 1 FROM information_schema.tables "
            "WHERE table_schema='public' AND table_name=:t"
        ),
        {"t": name},
    ).first()
    return row is not None


def _has_column(conn, table: str, column: str) -> bool:
    row = conn.execute(
        sa.text(
            "SELECT 1 FROM information_schema.columns "
            "WHERE table_schema='public' AND table_name=:t AND column_name=:c"
        ),
        {"t": table, "c": column},
    ).first()
    return row is not None


def upgrade() -> None:
    conn = op.get_bind()

    op.create_table(
        "organization_intake_policies",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "organization_id",
            UUID(as_uuid=True),
            sa.ForeignKey("organizations.id", ondelete="CASCADE"),
            nullable=False,
            unique=True,
        ),
        sa.Column("referral_method", sa.String(20), nullable=False, server_default="paper"),
        sa.Column("booking_required", sa.Boolean, nullable=False, server_default=sa.true()),
        sa.Column("require_id_card", sa.Boolean, nullable=False, server_default=sa.true()),
        sa.Column("require_sms_match", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("referral_validity_days", sa.Integer, nullable=True),
        sa.Column("session_cap", sa.Integer, nullable=True),
        sa.Column("note", sa.String(1000), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            onupdate=sa.func.now(),
            nullable=False,
        ),
    )

    op.create_table(
        "organization_referrals",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "organization_id",
            UUID(as_uuid=True),
            sa.ForeignKey("organizations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "applicant_id",
            UUID(as_uuid=True),
            sa.ForeignKey("applicants.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "consultation_request_id",
            UUID(as_uuid=True),
            sa.ForeignKey("consultation_requests.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("referral_no", sa.String(80), nullable=False),
        sa.Column("referral_date", sa.Date, nullable=True),
        sa.Column("valid_until", sa.Date, nullable=True),
        sa.Column("file_path", sa.String(400), nullable=True),
        sa.Column("file_name", sa.String(255), nullable=True),
        sa.Column("file_size", sa.Integer, nullable=True),
        sa.Column("file_scan_status", sa.String(30), nullable=True),
        sa.Column("status", sa.String(20), nullable=False, server_default="pending"),
        sa.Column("verify_note", sa.String(1000), nullable=True),
        sa.Column("verified_by", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("accepted_by", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("accepted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_by", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("organization_id", "referral_no", name="uq_org_referral_no"),
        sa.CheckConstraint(
            "status IN ('pending','verified','mismatch','accepted','rejected','cancelled')",
            name="ck_org_referral_status",
        ),
    )
    op.create_index("ix_org_referral_org_status", "organization_referrals", ["organization_id", "status"])
    op.create_index("ix_org_referral_applicant", "organization_referrals", ["applicant_id"])

    op.create_table(
        "referral_verifications",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "referral_id",
            UUID(as_uuid=True),
            sa.ForeignKey("organization_referrals.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("method", sa.String(20), nullable=False),
        sa.Column("result", sa.String(20), nullable=False),
        sa.Column("note", sa.String(1000), nullable=True),
        sa.Column("checked_by", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("checked_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("method IN ('id_card','sms','letter')", name="ck_referral_verify_method"),
        sa.CheckConstraint("result IN ('match','mismatch','pending')", name="ck_referral_verify_result"),
    )
    op.create_index("ix_referral_verification_referral", "referral_verifications", ["referral_id"])

    op.create_table(
        "organization_service_records",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "organization_id",
            UUID(as_uuid=True),
            sa.ForeignKey("organizations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "applicant_id",
            UUID(as_uuid=True),
            sa.ForeignKey("applicants.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "referral_id",
            UUID(as_uuid=True),
            sa.ForeignKey("organization_referrals.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "consultation_request_id",
            UUID(as_uuid=True),
            sa.ForeignKey("consultation_requests.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("case_id", UUID(as_uuid=True), sa.ForeignKey("cases.id", ondelete="SET NULL"), nullable=True),
        sa.Column(
            "counselor_id",
            UUID(as_uuid=True),
            sa.ForeignKey("counselors.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "service_id",
            UUID(as_uuid=True),
            sa.ForeignKey("services.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("service_date", sa.Date, nullable=False),
        sa.Column("service_type", sa.String(100), nullable=False),
        sa.Column("session_no", sa.Integer, nullable=True),
        sa.Column("duration_min", sa.Integer, nullable=True),
        sa.Column("status", sa.String(20), nullable=False, server_default="done"),
        sa.Column("note", sa.String(1000), nullable=True),
        sa.Column("created_by", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("status IN ('done','cancelled','no_show')", name="ck_org_service_status"),
    )
    op.create_index("ix_org_service_org_date", "organization_service_records", ["organization_id", "service_date"])
    op.create_index("ix_org_service_applicant", "organization_service_records", ["applicant_id"])

    if not _has_column(conn, "consultation_requests", "intake_type"):
        op.add_column(
            "consultation_requests",
            sa.Column("intake_type", sa.String(20), nullable=False, server_default="open"),
        )
    if not _has_column(conn, "consultation_requests", "organization_id"):
        op.add_column(
            "consultation_requests",
            sa.Column(
                "organization_id",
                UUID(as_uuid=True),
                sa.ForeignKey("organizations.id", ondelete="SET NULL"),
                nullable=True,
            ),
        )
    op.create_index(
        "ix_consult_organization_id",
        "consultation_requests",
        ["organization_id"],
        if_not_exists=True,
    )

    # ---------- seed بانک مسکن (بند ۶ و ۱۰ـ۱ سند) ----------
    org = conn.execute(
        sa.text("SELECT id FROM organizations WHERE slug = 'bank-maskan' LIMIT 1")
    ).first()
    if org is None:
        org_id = uuid.uuid4()
        conn.execute(
            sa.text(
                "INSERT INTO organizations (id, name, slug, note, is_active) "
                "VALUES (:id, :n, :s, :note, true)"
            ),
            {
                "id": str(org_id),
                "n": "بانک مسکن",
                "s": "bank-maskan",
                "note": "اولین پروفایل سازمانی — معرفی‌نامهٔ کاغذی (سند فاز ۱۱۲)",
            },
        )
    else:
        org_id = org[0]
    conn.execute(
        sa.text(
            "INSERT INTO organization_intake_policies "
            "(id, organization_id, referral_method, booking_required, require_id_card, "
            " require_sms_match, referral_validity_days, session_cap, note) "
            "VALUES (:id, :o, 'paper', true, true, true, 30, NULL, "
            "'قالب اولیهٔ بند ۱۰ـ۱ سند — رزرو الزامی، کنترل کارت ملی، "
            "تطبیق پیامک، اعتبار معرفی‌نامه ۳۰ روز') "
            "ON CONFLICT (organization_id) DO NOTHING"
        ),
        {"id": str(uuid.uuid4()), "o": str(org_id)},
    )

    # ---------- دسترسی ماتریس منوی «پذیرش سازمانی» ----------
    for role_code, level in (
        ("SYSTEM_ADMIN", "edit"),
        ("ORG_MANAGER", "edit"),
        ("RECEPTION", "edit"),
        ("ORG_OFFICER", "edit"),
        ("TECHNICAL_SUPERVISOR", "read"),
        ("FINANCE_OFFICER", "view"),
    ):
        conn.execute(
            sa.text(
                "INSERT INTO role_menu_permissions (role_code, menu_key, level) "
                "VALUES (:r, 'org-intake', :l) ON CONFLICT (role_code, menu_key) DO NOTHING"
            ),
            {"r": role_code, "l": level},
        )


def downgrade() -> None:
    op.drop_index("ix_consult_organization_id", table_name="consultation_requests", if_not_exists=True)
    op.drop_column("consultation_requests", "organization_id")
    op.drop_column("consultation_requests", "intake_type")
    op.drop_index("ix_org_service_applicant", table_name="organization_service_records")
    op.drop_index("ix_org_service_org_date", table_name="organization_service_records")
    op.drop_table("organization_service_records")
    op.drop_index("ix_referral_verification_referral", table_name="referral_verifications")
    op.drop_table("referral_verifications")
    op.drop_index("ix_org_referral_applicant", table_name="organization_referrals")
    op.drop_index("ix_org_referral_org_status", table_name="organization_referrals")
    op.drop_table("organization_referrals")
    op.drop_table("organization_intake_policies")
    op.execute("DELETE FROM role_menu_permissions WHERE menu_key = 'org-intake'")
