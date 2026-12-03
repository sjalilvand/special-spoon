"""فاز ۱۰۰ - FORM-003: امضای دیجیتال پاسخ فرم (گواه دست‌نخوردگی، ماژول ۵ سند)."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0064_form_response_signature"
down_revision = "0063_finance_periods"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "form_response_signatures",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("response_id", postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("form_responses.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("payload_hash", sa.String(64), nullable=False),
        sa.Column("signature_hash", sa.String(64), nullable=False),
        sa.Column("signed_by_user_id", postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("signer_name", sa.String(200), nullable=False),
        sa.Column("signed_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("note", sa.String(500), nullable=True),
        sa.UniqueConstraint("response_id", name="uq_form_response_signature"),
    )


def downgrade():
    op.drop_table("form_response_signatures")
