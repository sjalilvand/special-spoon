"""فاز ۱۱۸ — صحت رزرو و پیگیری درخواست مشاوره

۱) قید یکتای سطح DB برای جلوگیری از دوباره‌رزرو یک اسلات (AC-06 سند فرایند):
   ایندکس یکتای جزئی روی (counselor_id, scheduled_at) فقط برای نوبت‌های scheduled.
۲) tracking_code یکتا برای درخواست‌های مشاوره (کد پیگیری غیرقابل‌حدس برای مراجعه‌کننده) —
   با backfill رکوردهای موجود.
"""
import secrets

import sqlalchemy as sa
from alembic import op

revision = "0065_phase118_booking_integrity"
down_revision = "0064_phase115_case_tasks"
branch_labels = None
depends_on = None

_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # بدون 0/O/1/I — ضدابهام خواندنی


def _new_code() -> str:
    return "RZ" + "".join(secrets.choice(_ALPHABET) for _ in range(8))


def upgrade() -> None:
    # ۲) کد پیگیری درخواست مشاوره
    op.add_column("consultation_requests", sa.Column("tracking_code", sa.String(16), nullable=True))
    bind = op.get_bind()
    ids = [row[0] for row in bind.execute(sa.text("SELECT id FROM consultation_requests WHERE tracking_code IS NULL"))]
    for rid in ids:
        while True:
            code = _new_code()
            dup = bind.execute(
                sa.text("SELECT 1 FROM consultation_requests WHERE tracking_code = :c"), {"c": code}
            ).first()
            if dup is None:
                break
        bind.execute(
            sa.text("UPDATE consultation_requests SET tracking_code = :c WHERE id = :i"), {"c": code, "i": rid}
        )
    op.create_index(
        "uq_consult_tracking", "consultation_requests", ["tracking_code"], unique=True,
        postgresql_where=sa.text("tracking_code IS NOT NULL"),
    )
    # ۱) قید یکتای نوبت فعال — اگر دادهٔ موجود ناسازگار باشد، مایگریشن نمی‌شکند
    #    (هشدار چاپ می‌شود و اصلاح داده به عملیات واگذار می‌شود)
    dup_rows = bind.execute(sa.text(
        "SELECT counselor_id, scheduled_at, count(*) FROM appointments "
        "WHERE status = 'scheduled' GROUP BY counselor_id, scheduled_at HAVING count(*) > 1"
    )).fetchall()
    if dup_rows:
        print(f"[WARN] فاز ۱۱۸ — {len(dup_rows)} جفت نوبت هم‌زمان موجود؛ ایندکس یکتا ساخته نشد. این ردیف‌ها را اصلاح کنید:")
        for r in dup_rows[:10]:
            print("       ", tuple(r))
    else:
        op.create_index(
            "uq_appointments_active_slot", "appointments", ["counselor_id", "scheduled_at"], unique=True,
            postgresql_where=sa.text("status = 'scheduled'"),
        )


def downgrade() -> None:
    op.drop_index("uq_consult_tracking", table_name="consultation_requests", postgresql_where=sa.text("tracking_code IS NOT NULL"))
    op.drop_column("consultation_requests", "tracking_code")
    bind = op.get_bind()
    has = bind.execute(sa.text("SELECT 1 FROM pg_indexes WHERE indexname = 'uq_appointments_active_slot'")).first()
    if has:
        op.drop_index("uq_appointments_active_slot", table_name="appointments")
