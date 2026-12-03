"""فاز ۱۰۰ - FIN-002: دورهٔ مالی قابل بستن + ردیف‌های گزارش درگاه برای تطبیق (ماژول ۸ سند)."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0063_finance_periods"
down_revision = "0062_appointment_reminders"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "finance_periods",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("period_no", sa.String(40), nullable=False, unique=True),
        sa.Column("title", sa.String(200), nullable=True),
        sa.Column("period_start", sa.Date(), nullable=False),
        sa.Column("period_end", sa.Date(), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default="open", index=True),
        sa.Column("payments_count", sa.Numeric(16, 2), nullable=False, server_default="0"),
        sa.Column("gross_amount", sa.Numeric(16, 2), nullable=False, server_default="0"),
        sa.Column("refund_amount", sa.Numeric(16, 2), nullable=False, server_default="0"),
        sa.Column("net_amount", sa.Numeric(16, 2), nullable=False, server_default="0"),
        sa.Column("gateway_breakdown", postgresql.JSONB(), nullable=True),
        sa.Column("close_note", sa.String(500), nullable=True),
        sa.Column("opened_by", postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("closed_by", postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("status IN ('open','closed')", name="ck_finance_periods_status"),
        sa.CheckConstraint("period_end >= period_start", name="ck_finance_periods_range"),
        sa.UniqueConstraint("period_start", "period_end", name="uq_finance_period_range"),
    )
    op.create_table(
        "finance_statement_rows",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("period_id", postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("finance_periods.id", ondelete="CASCADE"), nullable=False),
        sa.Column("authority", sa.String(120), nullable=False, index=True),
        sa.Column("gateway_ref", sa.String(120), nullable=True),
        sa.Column("amount", sa.Numeric(16, 2), nullable=False),
        sa.Column("paid_at_text", sa.String(30), nullable=True),
        sa.Column("match_status", sa.String(20), nullable=False, server_default="unmatched"),
        sa.Column("matched_payment_id", postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("payments.id", ondelete="SET NULL"), nullable=True),
        sa.Column("matched_amount", sa.Numeric(16, 2), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("match_status IN ('matched','unmatched','amount_mismatch')",
                           name="ck_finance_statement_match"),
        sa.CheckConstraint("amount >= 0", name="ck_finance_statement_amount_nonneg"),
    )
    op.create_index("ix_finance_statement_rows_period", "finance_statement_rows", ["period_id"])


def downgrade():
    op.drop_index("ix_finance_statement_rows_period", table_name="finance_statement_rows")
    op.drop_table("finance_statement_rows")
    op.drop_table("finance_periods")
