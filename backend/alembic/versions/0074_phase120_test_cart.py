"""فاز ۱۲۰ — سبد خرید آزمون: جدول ردیف‌های سفارش چندآزمونی.

یک سفارش kind='psych_test' می‌تواند چند آزمون داشته باشد (الگوی
academy_order_items): یک پرداخت زرین‌پال برای کل سبد. entitlement هر
آزمون یا از orders.psych_test_id تکی است یا از ردیف این جدول متصل به
سفارش PAID.
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import UUID

revision = "0074_phase120_test_cart"
down_revision = "0073_phase120_test_sale"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "psych_order_items",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("order_id", UUID(as_uuid=True),
                  sa.ForeignKey("orders.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("psych_test_id", UUID(as_uuid=True),
                  sa.ForeignKey("psych_tests.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("title", sa.String(300), nullable=False),
        sa.Column("price_amount", sa.Numeric(16, 2), nullable=False),
        sa.Column("discount_amount", sa.Numeric(16, 2), nullable=False, server_default="0"),
        sa.Column("payable_amount", sa.Numeric(16, 2), nullable=False),
        sa.Column("currency", sa.String(3), nullable=False, server_default="IRR"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.CheckConstraint("price_amount >= 0", name="ck_psych_order_items_price_nonneg"),
        sa.CheckConstraint("payable_amount >= 0", name="ck_psych_order_items_payable_nonneg"),
        sa.UniqueConstraint("order_id", "psych_test_id", name="uq_psych_order_item"),
    )
    op.create_index("ix_psych_order_items_order", "psych_order_items", ["order_id"])
    op.create_index("ix_psych_order_items_test", "psych_order_items", ["psych_test_id"])


def downgrade() -> None:
    op.drop_index("ix_psych_order_items_test", table_name="psych_order_items")
    op.drop_index("ix_psych_order_items_order", table_name="psych_order_items")
    op.drop_table("psych_order_items")
