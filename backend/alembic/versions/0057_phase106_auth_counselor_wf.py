"""فاز ۱۰۶ — ماتریس ۱۳ نقش (AUTH-02) + قرارداد نسخه‌دار مشاور (COUN-05) + مهلت گام فرایند (WF-03).

سه تغییر مستقل از فاز ۱۰۶:
- نقش‌های باقی‌ماندهٔ ماتریس ۱۳گانهٔ بند ۱-۲ سند اجرایی seed می‌شوند
  (idempotent با ON CONFLICT DO NOTHING) + ردیف‌های ماتریس منوی
  ``MENU_SEED`` فقط برای همین نقش‌های تازه (تنظیم‌های مدیر برای نقش‌های
  قدیمی هرگز بازنویسی نمی‌شود — همان قاعدهٔ مایگریشن ۰۰۴۵).
- ``counselor_contracts``: قرارداد نسخه‌دار مشاور، append-only؛ ثبت نسخهٔ
  جدید نسخهٔ قبلی را غیرفعال می‌کند و سوابق حفظ می‌ماند.
- ``process_instance_events.due_at``: مهلت انجام گام گردش کار (بند ۱۶-۳
  سند: تعیین مهلت + هشدار تأخیر + گزارش معوقه).

idempotent با IF NOT EXISTS (الگوی مایگریشن‌های 0050+).
"""

from alembic import op
import sqlalchemy as sa

revision = "0057_phase106_auth_counselor_wf"
down_revision = "0056_course_session_files"
branch_labels = None
depends_on = None

# نقش‌های جدید فاز ۱۰۶ — فقط همین‌ها در ماتریس منو seed می‌شوند
NEW_ROLES_106 = (
    "BRANCH_MANAGER",
    "SOCIAL_WORKER",
    "FINANCE_OFFICER",
    "EDUCATION_OFFICER",
    "SUPPORT_OFFICER",
    "ORG_OFFICER",
    "COURSE_INSTRUCTOR",
)


def upgrade() -> None:
    from app.core.menu_registry import MENU_SEED
    from app.models.user import ROLE_CODES

    conn = op.get_bind()

    # ۱) نقش‌های سیستمی جدید (idempotent)
    inserted: list[str] = []
    for code in NEW_ROLES_106:
        row = conn.execute(
            sa.text(
                "INSERT INTO roles (code, title, data_scope) "
                "VALUES (:r, :t, 'all') ON CONFLICT (code) DO NOTHING "
                "RETURNING code"
            ),
            {"r": code, "t": ROLE_CODES[code]},
        ).first()
        if row is not None:
            inserted.append(code)

    # ۲) ماتریس منو — فقط برای نقش‌هایی که همین حالا ساخته شدند تا
    # بازتنظیم‌های قبلی مدیر روی نقش‌های موجود بازنویسی نشود
    if inserted:
        for role_code, menu_key, level in MENU_SEED:
            if role_code not in inserted:
                continue
            conn.execute(
                sa.text(
                    "INSERT INTO role_menu_permissions (role_code, menu_key, level) "
                    "VALUES (:r, :m, :l) ON CONFLICT (role_code, menu_key) DO NOTHING"
                ),
                {"r": role_code, "m": menu_key, "l": level},
            )

    # ۳) قرارداد نسخه‌دار مشاور (COUN-05)
    op.execute("""
        CREATE TABLE IF NOT EXISTS counselor_contracts (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            counselor_id UUID NOT NULL REFERENCES counselors(id) ON DELETE CASCADE,
            version_no INTEGER NOT NULL,
            title VARCHAR(200) NOT NULL,
            contract_number VARCHAR(100),
            start_date DATE,
            end_date DATE,
            share_center_pct INTEGER CHECK (
                share_center_pct IS NULL OR (share_center_pct BETWEEN 0 AND 100)
            ),
            share_counselor_pct INTEGER CHECK (
                share_counselor_pct IS NULL OR (share_counselor_pct BETWEEN 0 AND 100)
            ),
            file_path VARCHAR(255),
            notes VARCHAR(1000),
            is_active BOOLEAN NOT NULL DEFAULT true,
            created_by UUID REFERENCES users(id) ON DELETE SET NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            CONSTRAINT uq_counselor_contract_version UNIQUE (counselor_id, version_no)
        )
    """)
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_counselor_contract_counselor "
        "ON counselor_contracts (counselor_id)"
    )

    # ۴) مهلت انجام گام فرایند (WF-03)
    op.execute(
        "ALTER TABLE process_instance_events ADD COLUMN IF NOT EXISTS due_at TIMESTAMPTZ"
    )


def downgrade() -> None:
    op.execute("ALTER TABLE process_instance_events DROP COLUMN IF EXISTS due_at")
    op.execute("DROP TABLE IF EXISTS counselor_contracts")
    conn = op.get_bind()
    for code in NEW_ROLES_106:
        conn.execute(sa.text("DELETE FROM roles WHERE code = :r"), {"r": code})
