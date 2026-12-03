"""فاز ۱۰۰ - PROC-001: مهلت انجام (due_at) برای نمونهٔ فرایند + هشدار تأخیر (ماژول ۱۶ سند)."""
from alembic import op
import sqlalchemy as sa

revision = "0061_process_instance_due_at"
down_revision = "0060_counselor_contract_end_date"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "process_instances",
        sa.Column("due_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index(
        "ix_process_instances_due_at",
        "process_instances",
        ["due_at"],
    )


def downgrade():
    op.drop_index("ix_process_instances_due_at", table_name="process_instances")
    op.drop_column("process_instances", "due_at")
