"""فاز ۱۰۰ - COUN-001: تاریخ انقضای قرارداد مشاور (هشدار انقضای مجوز/قرارداد سند، ماژول ۲)."""
from alembic import op
import sqlalchemy as sa

revision = "0060_counselor_contract_end_date"
down_revision = "0059_material_management"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "counselors",
        sa.Column("contract_end_date", sa.Date(), nullable=True),
    )


def downgrade():
    op.drop_column("counselors", "contract_end_date")
