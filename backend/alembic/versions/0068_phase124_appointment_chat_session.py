"""فاز ۱۲۴ — گفتگوی چت متصل به نوبت آنلاین: گفتگو فقط در بازهٔ زمانی نوبت فعال است.

درخواست کارفرما: وقتی متقاضی در رزرو، «چت آنلاین» را با زمان مشخص انتخاب می‌کند،
گفتگو با مشاور انتخابی فقط در همان بازهٔ زمانی نوبت باز باشد و پس از آن
غیرفعال شود؛ ساختنِ گفتگوی جدیدِ آزاد هم برای متقاضی وجود ندارد.
"""

from alembic import op

revision = "0068_phase124_appointment_chat_session"
down_revision = "0067_phase111b_org_referral_vouchers"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
    ALTER TABLE appointments
        ADD COLUMN IF NOT EXISTS chat_conversation_id UUID NULL
        REFERENCES conversations(id) ON DELETE SET NULL;
    """)
    op.execute("""
    CREATE INDEX IF NOT EXISTS ix_appointments_chat_conversation
        ON appointments(chat_conversation_id);
    """)


def downgrade() -> None:
    op.execute("ALTER TABLE appointments DROP COLUMN IF EXISTS chat_conversation_id;")
