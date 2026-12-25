# -*- coding: utf-8 -*-
"""فاز ۱۳۸ — بخش ۷/۸/۹ سند اجرایی: تکمیل آکادمی، امور مالی و اعلان‌ها.

- courses.instructor_name / courses.prerequisites: ثبت مدرس و پیش‌نیازها (۷-۱)
- بقیهٔ شکاف‌های فاز ۱۳۸ (کد تخفیف آکادمی، گزارش درآمد/اکسل، صندوق پیام مدیر)
  بدون ستون جدید و با APIهای جدید روی جداول موجود اعمال می‌شوند.
"""
import sqlalchemy as sa
from alembic import op

revision = "0077_phase138_academy_finance"
down_revision = "0076_phase137_recording_stt"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("courses", sa.Column("instructor_name", sa.String(200), nullable=True))
    op.add_column("courses", sa.Column("prerequisites", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("courses", "prerequisites")
    op.drop_column("courses", "instructor_name")
