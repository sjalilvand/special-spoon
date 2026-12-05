"""فاز ۱۰۷ — ماژول پیام‌رسان رز (الگوی مخزن rosemassge): گروه و کانال + نقش اعضا +
فایل ضمیمهٔ پیام + پاسخ/فوروارد/ویرایش/حذف/سنجاق + حضور آنلاین (last_seen_at).

تغییرها:
- ``conversations``: kind='channel' (کانال اطلاع‌رسانی؛ فقط مدیران پیام می‌گذارند)
  + ستون توضیحات.
- ``conversation_members``: نقش owner/admin/member برای مدیریت گروه/کانال.
- ``messages``: kindهای image/video/file (فایل در ذخیره‌ساز ADR-04) + ستون‌های
  reply_to_id، forwarded_from، edited_at، is_deleted، pinned_at و متادیتای فایل.
- ``users``: last_seen_at برای وضعیت آنلاین/آخرین بازدید.

idempotent با IF NOT EXISTS / IF EXISTS (الگوی مایگریشن‌های 0050+).
"""

from alembic import op

revision = "0058_phase107_messenger"
down_revision = "0057_phase106_auth_counselor_wf"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ۱) کانال + توضیحات
    op.execute("ALTER TABLE conversations DROP CONSTRAINT IF EXISTS ck_conversations_kind")
    op.execute(
        "ALTER TABLE conversations ADD CONSTRAINT ck_conversations_kind "
        "CHECK (kind IN ('dm','group','channel'))"
    )
    op.execute("ALTER TABLE conversations ADD COLUMN IF NOT EXISTS description TEXT")

    # ۲) نقش اعضا (owner/admin/member)
    op.execute(
        "ALTER TABLE conversation_members ADD COLUMN IF NOT EXISTS role VARCHAR(10) "
        "NOT NULL DEFAULT 'member'"
    )
    op.execute("ALTER TABLE conversation_members DROP CONSTRAINT IF EXISTS ck_conversation_members_role")
    op.execute(
        "ALTER TABLE conversation_members ADD CONSTRAINT ck_conversation_members_role "
        "CHECK (role IN ('owner','admin','member'))"
    )

    # ۳) ستون‌های پیام + kindهای فایل
    op.execute("ALTER TABLE messages DROP CONSTRAINT IF EXISTS ck_messages_kind")
    op.execute(
        "ALTER TABLE messages ADD CONSTRAINT ck_messages_kind "
        "CHECK (kind IN ('text','voice','system','image','video','file'))"
    )
    op.execute("ALTER TABLE messages ADD COLUMN IF NOT EXISTS file_key VARCHAR(500)")
    op.execute("ALTER TABLE messages ADD COLUMN IF NOT EXISTS file_provider VARCHAR(20)")
    op.execute("ALTER TABLE messages ADD COLUMN IF NOT EXISTS file_name VARCHAR(300)")
    op.execute("ALTER TABLE messages ADD COLUMN IF NOT EXISTS file_mime VARCHAR(120)")
    op.execute("ALTER TABLE messages ADD COLUMN IF NOT EXISTS file_bytes BIGINT")
    op.execute("ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_to_id UUID")
    op.execute("ALTER TABLE messages ADD COLUMN IF NOT EXISTS forwarded_from VARCHAR(200)")
    op.execute("ALTER TABLE messages ADD COLUMN IF NOT EXISTS edited_at TIMESTAMPTZ")
    op.execute("ALTER TABLE messages ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT false")
    op.execute("ALTER TABLE messages ADD COLUMN IF NOT EXISTS pinned_at TIMESTAMPTZ")
    # FK پاسخ به پیام (idempotent —duplicate_object نادیده گرفته می‌شود)
    op.execute("""
        DO $$
        BEGIN
            ALTER TABLE messages ADD CONSTRAINT fk_messages_reply_to
                FOREIGN KEY (reply_to_id) REFERENCES messages(id) ON DELETE SET NULL;
        EXCEPTION
            WHEN duplicate_object THEN NULL;
        END $$;
    """)

    # ۴) حضور آنلاین/آخرین بازدید
    op.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ")


def downgrade() -> None:
    op.execute("ALTER TABLE users DROP COLUMN IF EXISTS last_seen_at")
    op.execute("ALTER TABLE messages DROP CONSTRAINT IF EXISTS fk_messages_reply_to")
    for col in (
        "pinned_at", "is_deleted", "edited_at", "forwarded_from",
        "reply_to_id", "file_bytes", "file_mime", "file_name", "file_provider", "file_key",
    ):
        op.execute(f"ALTER TABLE messages DROP COLUMN IF EXISTS {col}")
    op.execute("ALTER TABLE messages DROP CONSTRAINT IF EXISTS ck_messages_kind")
    op.execute(
        "ALTER TABLE messages ADD CONSTRAINT ck_messages_kind "
        "CHECK (kind IN ('text','voice','system'))"
    )
    op.execute("ALTER TABLE conversation_members DROP CONSTRAINT IF EXISTS ck_conversation_members_role")
    op.execute("ALTER TABLE conversation_members DROP COLUMN IF EXISTS role")
    op.execute("ALTER TABLE conversations DROP COLUMN IF EXISTS description")
    op.execute("ALTER TABLE conversations DROP CONSTRAINT IF EXISTS ck_conversations_kind")
    op.execute(
        "ALTER TABLE conversations ADD CONSTRAINT ck_conversations_kind "
        "CHECK (kind IN ('dm','group'))"
    )
