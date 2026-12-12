"""فاز ۱۳۰ — ماتریس منو: دسترسی صفحهٔ «نوبت‌ها» (menu_key=appointments).

صفحهٔ مدیریت نوبت‌ها (تأیید/تغییر زمان/لغو) برای نقش‌های ستادی و دیدن
برای مشاور — هماهنگ با VIEW_ROLES/STAFF_ROLES اندپوینت /appointments.
درج Idempotent (ON CONFLICT DO NOTHING) — الگوی مایگریشن 0071.

Revision ID: 0072_phase130_appointments_menu
Revises: 0071_phase125_menu_matrix
"""
from alembic import op
import sqlalchemy as sa

revision = "0072_phase130_appointments_menu"
down_revision = "0071_phase125_menu_matrix"
branch_labels = None
depends_on = None

SEEDS: list[tuple[str, str, str]] = [
    ("ORG_MANAGER", "appointments", "edit"),
    ("RECEPTION", "appointments", "edit"),
    ("TECHNICAL_SUPERVISOR", "appointments", "edit"),
    ("BRANCH_MANAGER", "appointments", "read"),
    ("COUNSELOR", "appointments", "read"),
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
    conn.execute(
        sa.text("DELETE FROM role_menu_permissions WHERE menu_key = :m"),
        {"m": "appointments"},
    )
