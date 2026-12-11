"""فاز ۱۲۴d — ستون مبدأ رکورد مشاور + ترمیم دادهٔ موجود.

ریشهٔ اشکال میدانی: seed فهرست‌جایگزین (seed_rose_data) در هر استقرار، همهٔ
مشاورانِ فعالِ خارج از فهرست رسمی را — از جمله بارگذاری‌های اکسل کاربر —
غیرفعال می‌کرد و حسابشان را DISABLED می‌کرد («834 غیرفعال» در لاگ استقرار).

راه‌حل:
1) ستون ``record_source`` روی counselors: 'official' (مدیریت seed) یا
   'excel' (بارگذاری/ثبت کاربر — هرگز توسط seed غیرفعال نمی‌شود).
2) بک‌فیل دادهٔ موجود: رکوردهای الگوی C-<کد ملی> که کد ملی‌شان در
   rose_seed/counselors.json نیست → 'excel'. اگر فایل رسمی در دسترس
   نباشد، بک‌فیل به عهدهٔ repair_imported_counselors.py می‌ماند.

Run: alembic upgrade head
"""
import json
from pathlib import Path

from alembic import op
import sqlalchemy as sa

revision = "0070_phase124d_counselor_source"
down_revision = "0069_phase124b_request_chat_link"
branch_labels = None
depends_on = None

# نرمال‌سازی ارقام — هم‌الگوی seed_rose_data._norm_nid
_FA_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")


def _norm_nid(value) -> str:
    return str(value or "").translate(_FA_DIGITS).replace(" ", "").replace("\u200c", "").strip()


def _listed_nids() -> set[str]:
    """کد ملی‌های فهرست رسمی رز از همان فایل seed؛ نبود فایل → مجموعهٔ خالی."""
    path = Path(__file__).resolve().parents[2] / "rose_seed" / "counselors.json"
    if not path.is_file():
        print("[0070] rose_seed/counselors.json یافت نشد — بک‌فیل انجام نمی‌شود")
        return set()
    docs = json.loads(path.read_text(encoding="utf-8"))
    out: set[str] = set()
    for doc in docs:
        nid = _norm_nid(doc.get("national_id"))
        if nid:
            out.add(nid)
    return out


def upgrade() -> None:
    op.add_column(
        "counselors",
        sa.Column("record_source", sa.String(20), nullable=False, server_default="official"),
    )
    op.create_check_constraint(
        "ck_counselors_record_source", "counselors", "record_source IN ('official','excel')"
    )

    listed = _listed_nids()
    if not listed:
        return
    conn = op.get_bind()
    rows = conn.execute(
        sa.text("SELECT id, national_id, counselor_code FROM counselors WHERE record_source = 'official'")
    ).fetchall()
    to_excel: list[str] = []
    for rid, nid, code in rows:
        cnid = _norm_nid(nid)
        if cnid and cnid not in listed and (code or "").startswith("C-") and not (code or "").startswith("C-10"):
            # رکوردهای دموی seed در بازهٔ C-10xx رسمی می‌مانند تا فاز ۶۷ رفتار
            # خودش را داشته باشد؛ بقیهٔ الگوی C-<کد ملی> = بارگذاری کاربر
            to_excel.append(str(rid))
    for rid in to_excel:
        conn.execute(
            sa.text("UPDATE counselors SET record_source = 'excel' WHERE id = CAST(:rid AS UUID)"),
            {"rid": rid},
        )
    print(f"[0070] بک‌فیل: {len(to_excel)} رکورد → record_source='excel'")


def downgrade() -> None:
    op.drop_constraint("ck_counselors_record_source", "counselors", type_="check")
    op.drop_column("counselors", "record_source")
