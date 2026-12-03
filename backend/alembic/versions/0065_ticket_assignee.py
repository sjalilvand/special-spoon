"""فاز ۱۰۰ - CHAT-001: مسئول رسیدگی تیکت پشتیبانی (صف پشتیبانی، ماژول ۹ سند)."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0065_ticket_assignee"
down_revision = "0064_form_response_signature"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "tickets",
        sa.Column("assignee_user_id", postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
    )
    op.add_column(
        "tickets",
        sa.Column("assigned_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_tickets_assignee", "tickets", ["assignee_user_id"])


def downgrade():
    op.drop_index("ix_tickets_assignee", table_name="tickets")
    op.drop_column("tickets", "assigned_at")
    op.drop_column("tickets", "assignee_user_id")
