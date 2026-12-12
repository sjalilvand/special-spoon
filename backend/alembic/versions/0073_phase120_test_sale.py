"""فاز ۱۲۰ — فروش آزمون روان‌شناسی در سایت عمومی

۱) PsychTest: price_amount (ریال؛ صفر = رایگان) + discount_percent (۰..۱۰۰)
۲) Order: kind='psych_test' + ستون psych_test_id (الگوی exam آکادمی)
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import UUID

revision = "0073_phase120_test_sale"
down_revision = "0072_phase130_appointments_menu"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    op.add_column("psych_tests", sa.Column("price_amount", sa.Numeric(16, 2), nullable=False, server_default="0"))
    op.add_column("psych_tests", sa.Column("discount_percent", sa.Integer(), nullable=False, server_default="0"))

    op.drop_constraint("ck_orders_kind", "orders", type_="check")
    op.create_check_constraint(
        "ck_orders_kind", "orders",
        "kind IN ('service','topup','course','exam','psych_test')",
    )
    op.add_column("orders", sa.Column(
        "psych_test_id", UUID(as_uuid=True),
        sa.ForeignKey("psych_tests.id", ondelete="RESTRICT"), nullable=True,
    ))


def downgrade() -> None:
    bind = op.get_bind()
    op.drop_column("orders", "psych_test_id")
    op.drop_constraint("ck_orders_kind", "orders", type_="check")
    op.create_check_constraint(
        "ck_orders_kind", "orders",
        "kind IN ('service','topup','course','exam')",
    )
    op.drop_column("psych_tests", "discount_percent")
    op.drop_column("psych_tests", "price_amount")
