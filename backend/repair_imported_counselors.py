"""فاز ۱۲۴d — ترمیم یک‌بارهٔ مشاوران بارگذاری‌شده که seed پیشین غیرفعال کرده بود.

مشکل میدانی: تا نسخهٔ قبل، seed_rose_data در هر استقرار همهٔ مشاورانِ فعالِ
خارج از فهرست رسمی را غیرفعال و حسابشان را DISABLED می‌کرد («834 غیرفعال»).
این اسکریپت همان رکوردها را بازیابی می‌کند:

- ملاک «رکورد کاربر»: record_source='excel' (مهاجرت 0070 یا ایمپورت جدید)
  یا الگوی C-<کد ملی> با کد ملی خارج از rose_seed/counselors.json
- فعال‌سازی رکورد (status=active) + فعال‌سازی حساب DISABLED
- تأیید مجوز پایه (license_verified=true) تا طبق B05 در «لیست مشاوره‌ها»ی
  قابل رزرو عمومی ظاهر شوند (با --no-verify-licenses خاموش می‌شود)

اجرا روی سرور (پس از استقرار نسخهٔ 124d و اجرای مایگریشن):
  Push-Location C:\\rosepsy\\app\\backend
  & "C:\\rosepsy\\runtime\\venv\\Scripts\\python.exe" repair_imported_counselors.py
  Pop-Location

Idempotent است؛ اجرای مکرر بی‌ضرر است. با --dry-run فقط گزارش می‌دهد.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from sqlalchemy import select  # noqa: E402

from app.db.session import SessionLocal  # noqa: E402
from app.models.people import Counselor  # noqa: E402
from app.models.user import User, UserStatus  # noqa: E402
from seed_rose_data import _norm_nid  # noqa: E402

COUNSELORS_JSON = Path(__file__).resolve().parent / "rose_seed" / "counselors.json"


def _listed_nids() -> set[str]:
    if not COUNSELORS_JSON.is_file():
        return set()
    import json
    docs = json.loads(COUNSELORS_JSON.read_text(encoding="utf-8"))
    return {_norm_nid(d.get("national_id")) for d in docs if _norm_nid(d.get("national_id"))}


def repair(db, verify_licenses: bool = True) -> dict:
    """بازیابی مشاوران کاربر-بارگذاری‌شده؛ idempotent — برای تست هم صدا زده می‌شود.

    فاز ۱۲۴e: علاوه بر فعال‌سازی، مشاورِ بی‌شعبه با کد استانِ ثبت‌شده در
    فایل اکسل به شعبهٔ همان استان متصل می‌شود — بدون شعبه/استان، سایت
    (فیلتر استان صفحهٔ رزرو و کارت‌های کلینیک) نشان‌شان نمی‌داد.
    """
    from app.models.branch import Branch

    listed = _listed_nids()
    branch_by_code = {
        b.province_code: b
        for b in db.scalars(select(Branch).where(Branch.province_code.isnot(None))).all()
    }
    rows = db.scalars(select(Counselor)).all()
    reactivated, licenses_set, users_reenabled, branch_attached = [], [], [], 0
    kept = 0
    for c in rows:
        cnid = _norm_nid(c.national_id)
        code = c.counselor_code or ""
        is_import = (getattr(c, "record_source", "official") == "excel") or (
            cnid and cnid not in listed and code.startswith("C-") and not code.startswith("C-10")
        )
        if not is_import:
            continue
        changed = False
        if c.status != "active":
            c.status = "active"
            reactivated.append(f"{c.first_name} {c.last_name}".strip())
            changed = True
        if verify_licenses and not c.license_verified:
            c.license_verified = True
            licenses_set.append(f"{c.first_name} {c.last_name}".strip())
            changed = True
        if c.user_id:
            u = db.get(User, c.user_id)
            if u is not None and u.status == UserStatus.DISABLED:
                u.status = UserStatus.ACTIVE
                users_reenabled.append(u.username)
                changed = True
        # فاز ۱۲۴e — اتصال شعبهٔ استانی برای ظاهرشدن در سایت (فیلتر استان +
        # کارت‌های کلینیک)؛ بدون بازنویسی شعبه‌ای که ادمین دستی بسته
        if c.branch_id is None and c.province_code and c.province_code in branch_by_code:
            c.branch_id = branch_by_code[c.province_code].id
            branch_attached += 1
            changed = True
        if changed:
            kept += 1
    db.flush()  # commit با caller — تا --dry-run بتواند rollback کند
    return {
        "reactivated": reactivated,
        "licenses_set": licenses_set,
        "users_reenabled": users_reenabled,
        "branch_attached": branch_attached,
        "changed_total": kept,
        "listed_official": len(listed),
    }


def main() -> int:
    dry = "--dry-run" in sys.argv
    verify = "--no-verify-licenses" not in sys.argv
    db = SessionLocal()
    try:
        result = repair(db, verify_licenses=verify)
        if dry:
            db.rollback()
            print("[dry-run] تغییرات اعمال نشد (rollback شد)")
        else:
            db.commit()
        print(f"فهرست رسمی رز: {result['listed_official']} مشاور")
        print(f"رکوردهای بازیابی‌شده: {result['changed_total']}")
        print(f"  فعال‌شده: {len(result['reactivated'])}")
        print(f"  مجوز تأییدشده (ورود به لیست قابل رزرو): {len(result['licenses_set'])}")
        print(f"  حساب بازفعال‌شده: {len(result['users_reenabled'])}")
        print(f"  متصل به شعبهٔ استان (نمایش در سایت): {result['branch_attached']}")
        for n in result["reactivated"][:20]:
            print(f"    + {n}")
        if len(result["reactivated"]) > 20:
            print(f"    … و {len(result['reactivated']) - 20} مورد دیگر")
        # وارسی پایانی: چند مشاور واقعاً در فهرست قابل رزرو عمومی می‌آیند؟
        from app.services.qualification import bookable_counselors
        bookable = bookable_counselors(db)
        print(f"[وارسی] فهرست قابل رزرو عمومی (B05) اکنون: {len(bookable)} مشاور")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
