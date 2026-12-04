"""فاز ۱۰۰ — ACAD-02/LMS-001: چند فایل مستقل برای هر جلسهٔ آکادمی.

الزام کلیدی سند تحویل (بند ACAD-02): «بارگذاری هم‌زمان چند فایل و
مشاهده/دانلود همهٔ فایل‌ها» — هر جلسهٔ دوره می‌تواند چند فایل با انواع
ویدئو/صوت/PDF/جزوه/زیرنویس/تمرین/سایر داشته باشد. سابق هشدار: پیش از این
مایگریشن هر جلسه فقط یک ``video_url`` داشت (فاز ۸۶).

- ``course_session_files``: ردیف هر فایل با فرادادهٔ ذخیره‌سازی ADR-04
  (storage_key/storage)، checksum sha256 و نوع مجاز (چک دیتابیسی).
- حذف جلسه/دوره → حذف آبشاری ردیف‌ها (ondelete CASCADE)؛ محتوای فیزیکی
  در endpoint حذف فایل به‌صورت best-effort پاک می‌شود.
- ایندکس‌های واکشی per-session و per-course.

idempotent با IF NOT EXISTS (الگوی مایگریشن‌های 0050+).
"""

from alembic import op
import sqlalchemy as sa

revision = "0056_course_session_files"
down_revision = "0055_farakhan_unique_national_code"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE IF NOT EXISTS course_session_files (
            id UUID PRIMARY KEY,
            session_id UUID NOT NULL REFERENCES course_sessions (id) ON DELETE CASCADE,
            course_id UUID NOT NULL REFERENCES courses (id) ON DELETE CASCADE,
            kind VARCHAR(20) NOT NULL DEFAULT 'other',
            title VARCHAR(300),
            original_name VARCHAR(255) NOT NULL,
            mime VARCHAR(120) NOT NULL,
            size_bytes BIGINT NOT NULL DEFAULT 0,
            sha256 VARCHAR(64) NOT NULL,
            storage_key VARCHAR(500) NOT NULL,
            storage VARCHAR(20) NOT NULL,
            scan_status VARCHAR(20) NOT NULL DEFAULT 'clean',
            sort_order INTEGER NOT NULL DEFAULT 0,
            uploaded_by UUID REFERENCES users (id) ON DELETE SET NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            CONSTRAINT ck_course_session_files_kind CHECK (
                kind IN ('video','audio','pdf','handout','subtitle','exercise','other')
            ),
            CONSTRAINT ck_course_session_files_size_nonneg CHECK (size_bytes >= 0),
            CONSTRAINT ck_course_session_files_sort_nonneg CHECK (sort_order >= 0)
        )
    """)
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_course_session_files_session "
        "ON course_session_files (session_id)"
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_course_session_files_course "
        "ON course_session_files (course_id)"
    )


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS course_session_files")
