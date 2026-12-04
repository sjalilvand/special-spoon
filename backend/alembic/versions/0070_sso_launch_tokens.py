"""فاز ۱۰۰ موج ۳ - INT-001: توکن‌های SSO خروجی رز (یک‌بارمصرف)."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0070_sso_launch_tokens"
down_revision = "0069_farakhan_counselor_id"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "sso_launch_tokens",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("jti", sa.String(64), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("system", sa.String(30), nullable=False),
        sa.Column("issued_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("consumed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ip", sa.String(64), nullable=True),
        sa.UniqueConstraint("jti", name="uq_sso_launch_jti"),
        sa.CheckConstraint(
            "system IN ('teknurz','rose_center','attendance','accounting')",
            name="ck_sso_launch_system",
        ),
    )
    op.create_index("ix_sso_launch_jti", "sso_launch_tokens", ["jti"], unique=True)
    op.create_index("ix_sso_launch_user", "sso_launch_tokens", ["user_id"])
    op.create_index("ix_sso_launch_created", "sso_launch_tokens", ["issued_at"])


def downgrade():
    op.drop_index("ix_sso_launch_created", table_name="sso_launch_tokens")
    op.drop_index("ix_sso_launch_user", table_name="sso_launch_tokens")
    op.drop_index("ix_sso_launch_jti", table_name="sso_launch_tokens")
    op.drop_table("sso_launch_tokens")
