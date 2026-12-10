"""فاز ۱۲۴b — گفتگوی چت از لحظهٔ رزرو/پرداخت (قبل از تبدیل پذیرش).

درخواست کارفرما: گفتگو باید در صفحهٔ گفتگو «از قبل» نمایش داده شود (غیرفعال)
و دقیقاً در زمان مشاورهٔ انتخاب‌شده فعال گردد. زمان و مشاور چت از همان
درخواست رزرو (consultation_requests) معلوم است؛ پس گفتگو بلافاصله پس از
پرداخت موفق ساخته و به خودِ درخواست متصل می‌شود و هنگام تشکیل نوبت، همان
گفتگو به نوبت adopt می‌شود.
"""

from alembic import op

revision = "0069_phase124b_request_chat_link"
down_revision = "0068_phase124_appointment_chat_session"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
    ALTER TABLE consultation_requests
        ADD COLUMN IF NOT EXISTS chat_conversation_id UUID NULL
        REFERENCES conversations(id) ON DELETE SET NULL;
    """)
    op.execute("""
    CREATE INDEX IF NOT EXISTS ix_consult_requests_chat_conversation
        ON consultation_requests(chat_conversation_id);
    """)


def downgrade() -> None:
    op.execute("ALTER TABLE consultation_requests DROP COLUMN IF EXISTS chat_conversation_id;")
