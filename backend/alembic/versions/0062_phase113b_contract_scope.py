"""فاز ۱۱۳ب — دامنهٔ مشاوران و مراکز/شعب ارائهٔ خدمت در قرارداد سازمانی.

بر پایهٔ بازخورد میدانی: هنگام عقد قرارداد باید بتوان مشاوران و شعبه‌های
درگیر را مشخص کرد تا هنگام تخصیص مشاور/مرکز، گزینه‌ها از قرارداد فیلتر شوند:

- جدول ``contract_counselors``  — مشاوران مجاز این قرارداد؛
- جدول ``contract_locations``   — مراکز/شعب ارائهٔ خدمت این قرارداد؛
- ستون و الگوی «فعال‌سازی فوری» قرارداد از پیش‌نویس در خودِ ثبت (بدون
  مایگریشن — فقط پارامتر API).
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import UUID

revision = "0062_phase113b_contract_scope"
down_revision = "0061_phase113_org_flow"
branch_labels = None
depends_on = None


def _has_table(conn, name: str) -> bool:
    row = conn.execute(
        sa.text(
            "SELECT 1 FROM information_schema.tables "
            "WHERE table_schema='public' AND table_name=:t"
        ),
        {"t": name},
    ).first()
    return row is not None


def upgrade() -> None:
    conn = op.get_bind()

    if not _has_table(conn, "contract_counselors"):
        op.create_table(
            "contract_counselors",
            sa.Column("id", UUID(as_uuid=True), primary_key=True, nullable=False),
            sa.Column(
                "contract_id",
                UUID(as_uuid=True),
                sa.ForeignKey("contracts.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column(
                "counselor_id",
                UUID(as_uuid=True),
                # مشاور حذف‌شده فقط از دامنهٔ قرارداد خارج می‌شود
                sa.ForeignKey("counselors.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.UniqueConstraint("contract_id", "counselor_id", name="uq_contract_counselor"),
        )
        op.create_index("ix_contract_counselors_contract", "contract_counselors", ["contract_id"])
        op.create_index("ix_contract_counselors_counselor", "contract_counselors", ["counselor_id"])

    if not _has_table(conn, "contract_locations"):
        op.create_table(
            "contract_locations",
            sa.Column("id", UUID(as_uuid=True), primary_key=True, nullable=False),
            sa.Column(
                "contract_id",
                UUID(as_uuid=True),
                sa.ForeignKey("contracts.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column(
                "service_location_id",
                UUID(as_uuid=True),
                sa.ForeignKey("service_locations.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.UniqueConstraint("contract_id", "service_location_id", name="uq_contract_location"),
        )
        op.create_index("ix_contract_locations_contract", "contract_locations", ["contract_id"])
        op.create_index("ix_contract_locations_location", "contract_locations", ["service_location_id"])


def downgrade() -> None:
    conn = op.get_bind()
    if _has_table(conn, "contract_locations"):
        op.drop_table("contract_locations")
    if _has_table(conn, "contract_counselors"):
        op.drop_table("contract_counselors")
