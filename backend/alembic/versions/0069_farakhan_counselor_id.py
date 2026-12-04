"""فاز ۱۰۰ موج ۳ - SITE-002: پیوند ثبت‌نام فراخوان به پروندهٔ مشاور ساخته‌شده."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0069_farakhan_counselor_id"
down_revision = "0068_site_page_seo"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("farakhan_submissions",
                  sa.Column("counselor_id", postgresql.UUID(as_uuid=True),
                            sa.ForeignKey("counselors.id", ondelete="SET NULL"), nullable=True))


def downgrade():
    op.drop_column("farakhan_submissions", "counselor_id")
