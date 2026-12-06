"""فاز ۱۱۰ — پروفایل کاربر: معرفی کوتاه + تصویر پروفایل.

- ``users.bio``: معرفی کوتاه اختیاری (تا ۶۰۰ نویسه در API اعتبارسنجی می‌شود).
- ``users.avatar_key/provider/mime/bytes``: تصویر پروفایل در ذخیره‌ساز
  پلاگین‌پذیر ADR-04 (local/S3) — سرو با ``GET /users/{id}/avatar``.
- ``users.avatar_ver``: نسخهٔ تصویر برای شکستن کش مرورگر پس از هر بارگذاری.

idempotent با IF NOT EXISTS / IF EXISTS (الگوی مایگریشن‌های 0050+).
"""

from alembic import op

revision = "0059_phase110_profile"
down_revision = "0058_phase107_messenger"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS bio TEXT")
    op.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_key VARCHAR(255)")
    op.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_provider VARCHAR(20)")
    op.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_mime VARCHAR(100)")
    op.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_bytes BIGINT")
    op.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_ver INTEGER NOT NULL DEFAULT 0")


def downgrade() -> None:
    op.execute("ALTER TABLE users DROP COLUMN IF EXISTS avatar_ver")
    op.execute("ALTER TABLE users DROP COLUMN IF EXISTS avatar_bytes")
    op.execute("ALTER TABLE users DROP COLUMN IF EXISTS avatar_mime")
    op.execute("ALTER TABLE users DROP COLUMN IF EXISTS avatar_provider")
    op.execute("ALTER TABLE users DROP COLUMN IF EXISTS avatar_key")
    op.execute("ALTER TABLE users DROP COLUMN IF EXISTS bio")
