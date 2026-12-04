"""فاز ۱۰۰ موج ۳ - SITE-001: بلوک SEO صفحات عمومی (پیش‌نویس/منتشرشده)."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0068_site_page_seo"
down_revision = "0067_psych_test_versions"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("site_page_content",
                  sa.Column("draft_seo", postgresql.JSONB(astext_type=sa.Text()), nullable=True))
    op.add_column("site_page_content",
                  sa.Column("published_seo", postgresql.JSONB(astext_type=sa.Text()), nullable=True))


def downgrade():
    op.drop_column("site_page_content", "published_seo")
    op.drop_column("site_page_content", "draft_seo")
