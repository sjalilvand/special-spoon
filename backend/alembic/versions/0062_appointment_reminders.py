"""فاز ۱۰۰ - BOOK-002: جدول یادآوری نوبت (پیامک یادآوری زمان‌بندی‌شده، ماژول ۴ سند)."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0062_appointment_reminders"
down_revision = "0061_process_instance_due_at"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "appointment_reminders",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("appointment_id", postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("appointments.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("offset_hours", sa.Integer(), nullable=False, server_default="24"),
        sa.Column("remind_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default="pending", index=True),
        sa.Column("recipient_mobile", sa.String(20), nullable=True),
        sa.Column("skip_reason", sa.String(200), nullable=True),
        sa.Column("sms_outbox_id", postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("sms_outbox.id", ondelete="SET NULL"), nullable=True),
        sa.Column("queued_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("appointment_id", "offset_hours", name="uq_appointment_reminder"),
        sa.CheckConstraint("offset_hours >= 1 AND offset_hours <= 168", name="ck_appointment_reminder_offset"),
    )
    op.create_index(
        "ix_appointment_reminders_status_remind",
        "appointment_reminders",
        ["status", "remind_at"],
    )


def downgrade():
    op.drop_index("ix_appointment_reminders_status_remind", table_name="appointment_reminders")
    op.drop_table("appointment_reminders")
