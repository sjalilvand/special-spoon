"""فاز ۱۰۰ موج ۵ - AI-003: نسخه‌بندی Prompt + ارزیابی پاسخ دستیار.

- ai_prompt_versions: نسخه‌های متن Prompt (per key) با نسخهٔ فعال و
  امکان بازگشت به نسخهٔ پیشین؛ پیش‌فرض نسخهٔ ۱ در نخستین مصرف ساخته می‌شود؛
- ai_response_feedback: ارزیابی هر تعامل دستیار (امتیاز ۱..۵ + یادداشت)
  توسط کاربر صاحب تعامل یا مدیر سامانه؛
- ai_usage_logs.prompt_version_id: ردیابی اینکه هر پاسخ با کدام نسخهٔ
  Prompt تولید شده است (SET NULL هنگام حذف نسخه).
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0071_ai_prompts_feedback"
down_revision = "0070_sso_launch_tokens"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "ai_prompt_versions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("key", sa.String(100), nullable=False),
        sa.Column("version", sa.Integer, nullable=False),
        sa.Column("title", sa.String(200), nullable=True),
        sa.Column("prompt_text", sa.Text, nullable=False),
        sa.Column("params", postgresql.JSONB, nullable=True),
        sa.Column("is_active", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("created_by", postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("activated_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("key", "version", name="uq_ai_prompt_versions_key_version"),
    )
    op.create_index("ix_ai_prompt_versions_key", "ai_prompt_versions", ["key"])

    op.create_table(
        "ai_response_feedback",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("usage_log_id", postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("ai_usage_logs.id", ondelete="CASCADE"), nullable=True),
        sa.Column("rating", sa.Integer, nullable=False),
        sa.Column("note", sa.Text, nullable=True),
        sa.Column("evaluator_user_id", postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("rating BETWEEN 1 AND 5", name="ck_ai_response_feedback_rating"),
    )
    op.create_index("ix_ai_response_feedback_usage", "ai_response_feedback", ["usage_log_id"])
    op.create_index("ix_ai_response_feedback_created", "ai_response_feedback", ["created_at"])

    op.add_column(
        "ai_usage_logs",
        sa.Column("prompt_version_id", postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("ai_prompt_versions.id", ondelete="SET NULL"), nullable=True),
    )


def downgrade():
    op.drop_column("ai_usage_logs", "prompt_version_id")
    op.drop_index("ix_ai_response_feedback_created", table_name="ai_response_feedback")
    op.drop_index("ix_ai_response_feedback_usage", table_name="ai_response_feedback")
    op.drop_table("ai_response_feedback")
    op.drop_index("ix_ai_prompt_versions_key", table_name="ai_prompt_versions")
    op.drop_table("ai_prompt_versions")
