"""فاز ۱۱۵ — کارتابل متقاضی: تخصیص آزمون/پرسشنامه به مراجع پرونده.

جدول ``case_task_assignments``: مشاور در جلسه، آزمون روان‌شناسی یا پرسشنامه
(فرم) را به مراجع تخصیص می‌دهد؛ مراجع در «کارتابل من» فهرست در انتظار و
تکمیل‌شده را می‌بیند و مشاور هم وضعیت را می‌بیند. تکمیل به‌صورت پویا از
PsychAttempt / FormResponse محاسبه می‌شود (فقط ساخت ردیف‌ها اینجاست).
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import UUID

revision = "0064_phase115_case_tasks"
down_revision = "0063_phase114_session_type"
branch_labels = None
depends_on = None


def _has_table(conn, table: str) -> bool:
    row = conn.execute(
        sa.text(
            "SELECT 1 FROM information_schema.tables "
            "WHERE table_schema='public' AND table_name=:t"
        ),
        {"t": table},
    ).first()
    return row is not None


def upgrade() -> None:
    conn = op.get_bind()
    if _has_table(conn, "case_task_assignments"):
        return
    op.create_table(
        "case_task_assignments",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("case_id", UUID(as_uuid=True), sa.ForeignKey("cases.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("applicant_id", UUID(as_uuid=True), sa.ForeignKey("applicants.id", ondelete="SET NULL"), nullable=True),
        sa.Column("kind", sa.String(20), nullable=False),
        sa.Column("test_id", UUID(as_uuid=True), sa.ForeignKey("psych_tests.id", ondelete="CASCADE"), nullable=True),
        sa.Column("template_id", UUID(as_uuid=True), sa.ForeignKey("form_templates.id", ondelete="CASCADE"), nullable=True),
        sa.Column("assigned_by", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("note", sa.String(500), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("kind IN ('psych_test','form')", name="ck_case_task_kind"),
    )
    op.create_index("ix_case_task_case", "case_task_assignments", ["case_id"])
    op.create_index("ix_case_task_applicant", "case_task_assignments", ["applicant_id"])


def downgrade() -> None:
    conn = op.get_bind()
    if not _has_table(conn, "case_task_assignments"):
        return
    op.drop_index("ix_case_task_applicant", table_name="case_task_assignments")
    op.drop_index("ix_case_task_case", table_name="case_task_assignments")
    op.drop_table("case_task_assignments")
