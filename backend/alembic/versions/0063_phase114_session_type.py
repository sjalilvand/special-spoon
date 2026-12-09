"""فاز ۱۱۴ — نوع مشاوره (حضوری / تلفنی / چت آنلاین صوتی‌تصویری).

بر پایهٔ بازخورد میدانی: در رزرو نوبت باید «نوع مشاوره» انتخاب شود و تا
انتهای زنجیره (درخواست → نوبت → نمایش) حفظ شود:

- ``consultation_requests.session_type`` — انتخاب مراجع در رزرو سایت/ثبت پذیرش؛
- ``appointments.session_type`` — نوع جلسه در نوبت ثبت‌شده (از درخواست یا
  انتخاب صریح پذیرش/مشاور)؛

واژه‌نامهٔ موجود سرویس‌ها (Service.session_type) بازاستفاده می‌شود.
"""
from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0063_phase114_session_type"
down_revision = "0062_phase113b_contract_scope"
branch_labels = None
depends_on = None

_ALLOWED = "('in_person','phone','online')"


def _has_column(conn, table: str, column: str) -> bool:
    row = conn.execute(
        sa.text(
            "SELECT 1 FROM information_schema.columns "
            "WHERE table_schema='public' AND table_name=:t AND column_name=:c"
        ),
        {"t": table, "c": column},
    ).first()
    return row is not None


def _add_session_type(conn, table: str) -> None:
    if _has_column(conn, table, "session_type"):
        return
    op.add_column(
        table,
        sa.Column("session_type", sa.String(20), nullable=True),
    )
    op.create_check_constraint(
        f"ck_{table}_session_type", table, f"session_type IN {_ALLOWED}"
    )


def upgrade() -> None:
    conn = op.get_bind()
    _add_session_type(conn, "consultation_requests")
    _add_session_type(conn, "appointments")


def downgrade() -> None:
    conn = op.get_bind()
    for table in ("appointments", "consultation_requests"):
        if _has_column(conn, table, "session_type"):
            op.drop_column(table, "session_type")
