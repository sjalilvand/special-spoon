"""فاز ۱۱۹ — وضعیت پذیرش کامل + تاریخچه + تعطیلات شعبه

۱) P1-02: واژگان کامل چرخهٔ وضعیت درخواست مشاوره + جدول تاریخچهٔ انتقال.
   مقادیر فعلی (new/in_review/converted/archived) در واژگان جدید معتبرند —
   دادهٔ قدیمی بدون تغییر معادل‌سازی می‌شود.
۲) P1-03: ستون holidays شعبه (تعطیلات/روزهای استثنایی باز).
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import UUID

revision = "0066_phase119_consult_status"
down_revision = "0065_phase118_booking_integrity"
branch_labels = None
depends_on = None

_OLD = "status IN ('new','in_review','converted','archived')"
_NEW = (
    "status IN ('new','in_review','needs_info','accepted','assignment_pending',"
    "'converted','referred','declined','cancelled','archived')"
)


def upgrade() -> None:
    bind = op.get_bind()
    # دادهٔ خارج از واژگان قدیمی؟ (نباید باشد ولی محافظت می‌کنیم)
    off = bind.execute(sa.text(
        "SELECT count(*) FROM consultation_requests WHERE status NOT IN ('new','in_review','converted','archived')"
    )).scalar()
    if off:
        print(f"[WARN] فاز ۱۱۹ — {off} درخواست با وضعیت ناشناخته؛ واژگان کامل اعمال شد")
    op.drop_constraint("ck_consult_status", "consultation_requests", type_="check")
    op.create_check_constraint("ck_consult_status", "consultation_requests", _NEW)

    op.create_table(
        "consult_request_status_history",
        sa.Column("id", UUID(as_uuid=True), primary_key=True),
        sa.Column("request_id", UUID(as_uuid=True),
                  sa.ForeignKey("consultation_requests.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("from_status", sa.String(30), nullable=True),
        sa.Column("to_status", sa.String(30), nullable=False),
        sa.Column("actor_id", UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("actor_role", sa.String(40), nullable=True),
        sa.Column("reason_code", sa.String(60), nullable=True),
        sa.Column("note_internal", sa.String(2000), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    # backfill: برای هر درخواست موجود، رکورد وضعیت جاری به‌عنوان نقطهٔ شروع تاریخچه
    bind.execute(sa.text(
        "INSERT INTO consult_request_status_history (id, request_id, from_status, to_status, note_internal) "
        "SELECT gen_random_uuid(), id, NULL, status, 'backfill فاز ۱۱۹ — وضعیت پیش از تاریخچه' "
        "FROM consultation_requests"
    ))

    op.add_column("branches", sa.Column("holidays", sa.JSON(), nullable=True))


def downgrade() -> None:
    bind = op.get_bind()
    # بند ۱۱-۳ سند توسعه v3: پیش از بازگرداندن واژگان قدیمی، وضعیت‌های جدید به
    # مقادیر مجاز چهارگانه نگاشت می‌شوند — وگرنه create_check_constraint روی
    # ردیف‌های موجود شکست می‌خورد.
    #   needs_info / accepted / assignment_pending / referred → in_review (جریان باز)
    #   declined / cancelled → archived (جریان بسته؛ واژگان قدیمی حالت «رد» نداشت)
    _MAP = (
        ("needs_info", "in_review"),
        ("accepted", "in_review"),
        ("assignment_pending", "in_review"),
        ("referred", "in_review"),
        ("declined", "archived"),
        ("cancelled", "archived"),
    )
    for src, dst in _MAP:
        n = bind.execute(sa.text(
            "UPDATE consultation_requests SET status = :dst WHERE status = :src"
        ), {"src": src, "dst": dst}).rowcount
        if n:
            print(f"[0066-downgrade] وضعیت «{src}» → «{dst}»: {n} ردیف نگاشت شد")

    op.drop_column("branches", "holidays")
    op.drop_table("consult_request_status_history")
    op.drop_constraint("ck_consult_status", "consultation_requests", type_="check")
    op.create_check_constraint("ck_consult_status", "consultation_requests", _OLD)
