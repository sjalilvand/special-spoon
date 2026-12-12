"""فاز ۱۳۳ — ورود مدارک از رزپرو: کلید یکتای همگام‌سازی روی مدارک مشاور.

ستون external_key کلید پایدار هر مدرکِ رسیده از کارتابل رزپرو است
(rosepro:<کدملی>:<doc_type>:<نام فایل>) — اجرای مکرر اسکریپت sync با آن
idempotent می‌شود: ردیف موجود بروزرسانی می‌شود، تکراری ساخته نمی‌شود.
"""
import sqlalchemy as sa
from alembic import op

revision = "0075_phase133_rosepro_import"
down_revision = "0074_phase120_test_cart"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("counselor_credentials",
                  sa.Column("external_key", sa.String(120), nullable=True))
    op.create_index("ix_counselor_credentials_external_key",
                    "counselor_credentials", ["external_key"])


def downgrade() -> None:
    op.drop_index("ix_counselor_credentials_external_key",
                  table_name="counselor_credentials")
    op.drop_column("counselor_credentials", "external_key")
