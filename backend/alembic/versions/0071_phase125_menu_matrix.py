"""فاز ۱۲۵ — کلیدهای منوی «رفتارشناسی متقاضیان» و «ارزیابی مشاوره‌ها»

دو منوی تحلیلی جدید در گروه «میز کار» به رجیستری منوها اضافه شدند. سمت فرانت،
ناوبری پنل وقتی ماتریس منو بار شده باشد فقط کلیدهای موجود در ماتریس را نشان
می‌دهد؛ پس بدون درج ردیف‌های زیر، منوها برای نقش‌های غیر SYSTEM_ADMIN پنهان
می‌مانند (باگ گزارش‌شده پس از استقرار ۷b332f0).

- سطح پیش‌فرض: «رفتارشناسی» read (پروفایل رکوردی با مسیر UUID سطح خواندن
  می‌خواهد) و «ارزیابی مشاوره‌ها» view (فقط تجمیعی).
- SYSTEM_ADMIN عمداً ردیفی ندارد (ماتریسش همیشه کامل است — bypass).
- idempotent با ON CONFLICT DO NOTHING: تنظیم بعدی مدیر در ماتریس گرافیکی
  («نقش‌ها و دسترسی‌ها») با ری‌استارت سرور بازنویسی نمی‌شود.
"""

from alembic import op
import sqlalchemy as sa

revision = "0071_phase125_menu_matrix"
down_revision = "0070_phase124d_counselor_source"
branch_labels = None
depends_on = None

SEEDS = [
    # رفتارشناسی: read — پروفایل رکوردی متقاضی (مسیر UUID) سطح «خواندن» می‌خواهد
    ("ORG_MANAGER", "behavior-analytics", "read"),
    ("RECEPTION", "behavior-analytics", "read"),
    ("TECHNICAL_SUPERVISOR", "behavior-analytics", "read"),
    # ارزیابی مشاوره‌ها: فقط تجمیعی → «دیدن» کافی است
    ("ORG_MANAGER", "counseling-evaluation", "view"),
    ("RECEPTION", "counseling-evaluation", "view"),
    ("TECHNICAL_SUPERVISOR", "counseling-evaluation", "view"),
]


def upgrade() -> None:
    conn = op.get_bind()
    for role, key, level in SEEDS:
        conn.execute(
            sa.text(
                "INSERT INTO role_menu_permissions (role_code, menu_key, level) "
                "VALUES (:r, :m, :l) ON CONFLICT (role_code, menu_key) DO NOTHING"
            ),
            {"r": role, "m": key, "l": level},
        )


def downgrade() -> None:
    conn = op.get_bind()
    keys = tuple({k for _r, k, _l in SEEDS})
    for key in keys:
        conn.execute(
            sa.text("DELETE FROM role_menu_permissions WHERE menu_key = :m"),
            {"m": key},
        )
