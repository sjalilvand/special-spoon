"""فاز ۱۰۰ موج ۳ - AI-002: جدول مصرف دستیار هوشمند (توکن/هزینهٔ تخمینی)."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0066_ai_usage_logs"
down_revision = "0065_ticket_assignee"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "ai_usage_logs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("feature", sa.String(20), nullable=False, server_default="chat"),
        sa.Column("provider", sa.String(30), nullable=False, server_default="rule"),
        sa.Column("prompt_tokens", sa.Integer, nullable=False, server_default="0"),
        sa.Column("completion_tokens", sa.Integer, nullable=False, server_default="0"),
        sa.Column("total_tokens", sa.Integer, nullable=False, server_default="0"),
        sa.Column("cost_irr", sa.Numeric(16, 2), nullable=False, server_default="0"),
        sa.Column("latency_ms", sa.Integer, nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_ai_usage_logs_user_time", "ai_usage_logs", ["user_id", "created_at"])
    op.create_index("ix_ai_usage_logs_created", "ai_usage_logs", ["created_at"])


def downgrade():
    op.drop_index("ix_ai_usage_logs_created", table_name="ai_usage_logs")
    op.drop_index("ix_ai_usage_logs_user_time", table_name="ai_usage_logs")
    op.drop_table("ai_usage_logs")
