r"""فاز ۱۳۳ — ورود مشاوران و مدارک از کارتابل رزپرو (جهت درست: رزپرو → رزسی).

اسکریپت sync_rosepro_counselors.py هر ۵ دقیقه خروجی کارتابل
(/api/sync/counselors-export با همان توکن مشترک X-Sync-Token) را می‌خواند و:
- مشاور را با کد ملی در رزسی پیدا می‌کند؛ نبود → ساخت (record_source='excel'
  مثل ثبت دستی پنل)، بود → به‌روزرسانی نام/موبایل (update-if-exists)؛
- عکس پرسنلی → photo_path مشاور؛ بقیهٔ مدارک → ردیف CounselorCredential با
  وضعیت «در انتظار تایید» (pending) تا مدیر در پنل تایید/رد کند؛
- فایل‌ها زیر uploads/rosepro/<کدملی>/ ذخیره می‌شوند؛
- عکس‌های اصلی پرونده (پرسنلی/سند/پروانه) بر اساس «نوع» تطبیق داده می‌شوند نه
  نام فایل — بارگذاری مجدد عکس در کارتابل، همان مدرک را به‌روز می‌کند و
  رکورد تکراری نمی‌سازد (رکوردهای قدیمیِ کلید نام‌دار مهاجرت/پاکسازی می‌شوند)؛
- اجرای مکرر امن است: هر مدرک با external_key پایدار پیدا می‌شود؛ اگر محتوای
  فایل (sha256) تغییر نکرده باشد skip می‌شود و اگر تغییر کرده باشد نسخهٔ جدید
  ذخیره و مدرک دوباره «در انتظار تایید» می‌شود.
خرابی هر آیتم هرگز بقیه را نمی‌شکند و خلاصهٔ اجرا در audit ثبت می‌شود.
"""
import base64
import hashlib
import json
import logging
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from urllib.parse import urlencode
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.catalog import CounselorCredential, CredentialVerificationStatus
from app.models.location import Province
from app.models.people import Counselor
from app.services.audit import record_audit
from app.services.counselor_accounts import ensure_counselor_account
from app.services.counselor_import import _norm_province_name, normalize_province_code

log = logging.getLogger("rosepro-import")

# نگاشت نوع سند کارتابل → kind مدرک رزسی؛ personal_photo عکس پرسنلی است
# (photo_path مشاور) و مدرک محسوب نمی‌شود. kindهای کارتابلیِ بدون معادل
# رزسی (deed_photo/other) عیناً در kind ذخیره می‌شوند؛ پنل برچسب فارسی دارد.
PHOTO_DOC_TYPE = "personal_photo"
# عکس‌های اصلی پرونده — مثل کارتابل بر اساس «نوع» تطبیق داده می‌شوند نه نام فایل،
# تا بارگذاری مجدد عکس در کارتابل، همان مدرک رزسی را به‌روز کند نه رکورد تکراری بسازد.
_PHOTO_KEY_TYPES = {PHOTO_DOC_TYPE, "deed_photo", "permit_photo"}
_DOC_KINDS = {
    "permit_photo": "license",
    "license": "license",
    "degree": "degree",
    "certificate": "certificate",
    "deed_photo": "deed_photo",
    "other": "other",
}
_DOC_LABELS = {
    "personal_photo": "عکس پرسنلی",
    "deed_photo": "سند",
    "permit_photo": "پروانه کار",
    "license": "مجوز/پروانه",
    "degree": "مدرک تحصیلی",
    "certificate": "گواهی‌نامه",
    "other": "سایر مدارک",
}

_DIGIT_MAP = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
_EXT_RE = re.compile(r"^[a-z0-9]{1,5}$")


def normalize_national_id(value) -> str:
    """کد ملی: فقط رقم، ۱۰ رقمی با صفر ابتدایی (هم‌قرارداد کارتابل رزپرو)."""
    v = str(value or "").translate(_DIGIT_MAP).strip().replace(" ", "")
    if v.isdigit() and len(v) <= 10:
        v = v.zfill(10)
    return v


def _sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M")


def _safe_ext(filename: str, doc_type: str) -> str:
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if not _EXT_RE.fullmatch(ext):
        ext = "pdf" if doc_type != PHOTO_DOC_TYPE else "jpg"
    return ext


def _safe_name(name: str) -> str:
    """فقط نام فایل، بدون مسیر و کاراکترهای ناامن"""
    base = Path(str(name or "")).name.strip()
    return re.sub(r"[^\w\u0600-\u06FF.()-]+", "_", base)[:120] or "file"


# فاز ۱۴۲ — بنیهٔ همگام‌سازی: «since» فقط بعد از import کامل موفق جلو می‌رود.
# مقدار از خود دادهٔ کارتابل (updated_at/uploaded_at) برداشته می‌شود تا فرمت و
# منطقهٔ زمانی بدون حدس درست بماند؛ فایل state کنار backend/logs/.
_STATE_FILE = Path(__file__).resolve().parents[2] / "logs" / "rosepro-import-state.json"
_LOCK_FILE = _STATE_FILE.parent / "rosepro-import.lock"


def load_since() -> str:
    try:
        return str(json.loads(_STATE_FILE.read_text("utf-8")).get("since") or "")
    except Exception:  # noqa: BLE001 — state خراب/نبود یعنی خروجی کامل
        return ""


def save_since(value: str) -> None:
    if not value:
        return
    try:
        _STATE_FILE.parent.mkdir(parents=True, exist_ok=True)
        _STATE_FILE.write_text(json.dumps({"since": value}, ensure_ascii=False),
                               "utf-8")
    except OSError:
        pass  # خرابی نوشتن state هرگز جریان اصلی را نمی‌شکند


def load_stamps() -> dict:
    """نقشهٔ کدملی → stamp آخرین import موفق هر پرونده (فاز ۱۴۲)."""
    try:
        return dict(json.loads(_STATE_FILE.read_text("utf-8")).get("users") or {})
    except Exception:  # noqa: BLE001 — state خراب/نبود یعنی همه پرونده‌ها چک شود
        return {}


def save_stamps(stamps: dict) -> None:
    """ثبت پیشرفت پس از هر پروندهٔ موفق — اجرای بعدی/خراب از همین‌جا ادامه می‌دهد."""
    try:
        _STATE_FILE.parent.mkdir(parents=True, exist_ok=True)
        old = {}
        try:
            old = json.loads(_STATE_FILE.read_text("utf-8"))
            if not isinstance(old, dict):
                old = {}
        except Exception:  # noqa: BLE001
            pass
        old["users"] = stamps
        _STATE_FILE.write_text(json.dumps(old, ensure_ascii=False), "utf-8")
    except OSError:
        pass  # خرابی نوشتن state هرگز جریان اصلی را نمی‌شکند


def user_stamp(u: dict) -> str:
    """بزرگ‌ترین stamp پرونده (updated_at کاربر + uploaded_at مدارک) — مبنای تشخیص تغییر."""
    stamps = [str(u.get("updated_at") or "")]
    for d in u.get("documents") or []:
        stamps.append(str(d.get("uploaded_at") or ""))
    return max([s for s in stamps if s], default="")


def acquire_lock() -> int | None:
    """قفل اجرای هم‌زمان — schtasks هر ۵ دقیقه است و گذرِ اول ممکن است طولانی باشد.
    قفل ماندگارِ بیش از ۳۰ دقیقه کهنه فرض و شکسته می‌شود."""
    try:
        _STATE_FILE.parent.mkdir(parents=True, exist_ok=True)
        fd = os.open(str(_LOCK_FILE), os.O_CREAT | os.O_EXCL | os.O_WRONLY)
        os.write(fd, str(os.getpid()).encode())
        return fd
    except FileExistsError:
        try:
            if time.time() - _LOCK_FILE.stat().st_mtime > 1800:
                _LOCK_FILE.unlink(missing_ok=True)
                return acquire_lock()
        except OSError:
            pass
        return None


def release_lock(fd: int | None) -> None:
    if fd is None:
        return
    try:
        os.close(fd)
    except OSError:
        pass
    try:
        _LOCK_FILE.unlink(missing_ok=True)
    except OSError:
        pass


def extract_watermark(payload: dict) -> str:
    """بزرگ‌ترین stamp دیده‌شده در payload — بنیهٔ امن اجرای بعدی.

    از generated_at استفاده نمی‌کنیم تا تغییری که بین ساخت payload و پاسخ
    رخ داده ولی هنوز در payload نیامده، در اجرای بعدی از دست نرود."""
    stamps: list[str] = []
    for c in payload.get("counselors") or []:
        stamps.append(str(c.get("updated_at") or ""))
        for d in c.get("documents") or []:
            stamps.append(str(d.get("uploaded_at") or ""))
    return max([s for s in stamps if s], default="")


def fetch_export(since: str | None = None, national_id: str | None = None,
                 lite: bool = False) -> tuple[dict | None, str]:
    """خواندن خروجی کارتابل رزپرو — (payload, پیام). خطا → (None, علت).

    پارامترها (فاز ۱۴۲):
      since        فقط کاربران/مدارک تغییرکرده پس از این stamp
      national_id  فقط همان پرونده (درخواست کوچک تک‌پرونده‌ای برای flow چانکی)
      lite=True    فقط فراداده بدون محتوای فایل (فهرست سبک؛ کارتابل باید
                   ?lite=1 را پشتیبانی کند — پاسخ با lite=true مشخص می‌شود)
    بدون هیچ‌کدام، خروجی کامل (base64 همهٔ فایل‌ها) ساخته می‌شود که با ۱۰۰۰+
    پرونده از هر timeout بزرگ‌تر است (عارضهٔ میدانی: run.log = "timed out")."""
    s = get_settings()
    if not s.rosepro_sync_enabled:
        return None, "disabled"
    params: dict = {}
    if since:
        params["since"] = since
    if national_id:
        params["national_id"] = national_id
    if lite:
        params["lite"] = "1"
    url = s.rosepro_export_url
    if params:
        url += ("&" if "?" in url else "?") + urlencode(params)
    req = urllib.request.Request(
        url,
        headers={
            "X-Sync-Token": s.rosepro_sync_token,
            "User-Agent": "rosepsy-import",
        },
        method="GET",
    )
    try:
        with urllib.request.urlopen(
            req, timeout=s.rosepro_import_timeout_seconds
        ) as resp:
            body = json.loads(resp.read().decode("utf-8") or "{}")
            if not body.get("ok"):
                return None, str(body.get("error", "unknown"))
            return body, "ok"
    except urllib.error.HTTPError as e:
        return None, f"http {e.code}"
    except Exception as e:  # noqa: BLE001 — خطای شبکه هرگز سرور را نمی‌شکند
        return None, str(e)[:160]


_EMPTY_SUMMARY = {
    "counselors_created": 0,
    "counselors_updated": 0,
    "photos_updated": 0,
    "photos_skipped": 0,
    "credentials_created": 0,
    "credentials_updated": 0,
    "credentials_skipped": 0,
    "errors": [],
}


def _merge_summary(dst: dict, src: dict) -> dict:
    for k, v in (src or {}).items():
        if k == "errors":
            dst["errors"] = (dst.get("errors") or []) + list(v or [])
        elif isinstance(v, (int, float)):
            dst[k] = dst.get(k, 0) + v
        else:
            dst[k] = v
    return dst


def run_import(db: Session) -> tuple[bool, dict]:
    """جریان اصلی job (فاز ۱۴۲): فهرست سبک → فقط پرونده‌های تغییرکرده، تک‌به‌تک.

    چرا چانکی: پاسخِ کامل (base64 همهٔ فایل‌ها) با ۱۰۰۰+ پرونده حتی از timeout
    ۲۴۰ ثانیه بزرگ‌تر می‌شود. اینجا هر درخواست کوچک است، هر پروندهٔ موفق بلافاصله
    در state ثبت می‌شود (ادامه‌پذیر پس از قطع/خرابی) و اگر کارتابل قدیمی باشد و
    lite را نشناسد، همان پاسخ کامل یکجا وارد می‌شود (رفتار قبلی).
    خروجی: (ok, summary)"""
    summary: dict = {**_EMPTY_SUMMARY, "errors": []}
    listing, msg = fetch_export(lite=True)
    if listing is None:
        return False, {"error": msg}
    users = listing.get("counselors") or []
    if not listing.get("lite"):
        # کارتابل قدیمی — پارامتر lite ناشناخته و خروجی کامل آمد
        _merge_summary(summary, import_export(db, listing))
        save_stamps({str(u.get("national_id")): user_stamp(u) for u in users})
        return True, summary

    stamps = load_stamps()
    changed = [u for u in users
               if user_stamp(u) != stamps.get(str(u.get("national_id") or ""))]
    summary["total_known"] = len(users)
    summary["changed"] = len(changed)
    for u in changed:
        nid = str(u.get("national_id") or "")
        stamp = user_stamp(u)
        full, m = fetch_export(national_id=nid)
        if full is None:
            summary["errors"].append({"national_id": nid[:20], "error": m})
            continue
        _merge_summary(summary, import_export(db, full))
        stamps[nid] = stamp
        save_stamps(stamps)  # ادامه‌پذیری: فقط پرونده‌های موفق ثبت می‌شوند
    save_stamps(stamps)
    return True, summary


def _file_sha(upload_root: Path, rel_path: str | None) -> str | None:
    if not rel_path:
        return None
    try:
        return _sha256((upload_root / rel_path).read_bytes())
    except OSError:
        return None


def _save_file(upload_root: Path, nid: str, doc_type: str, data: bytes, filename: str) -> str:
    """ذخیرهٔ فایل رسیده از رزپرو؛ مسیر نسبی نسبت به ریشهٔ uploads برمی‌گردد."""
    ext = _safe_ext(filename, doc_type)
    folder = upload_root / "rosepro" / nid
    folder.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S")
    fname = f"{doc_type}_{stamp}_{_sha256(data)[:8]}.{ext}"
    (folder / fname).write_bytes(data)
    return f"rosepro/{nid}/{fname}"


def _unlink_if_rosepro(upload_root: Path, rel_path: str | None) -> None:
    """حذف فایل قدیمی بی‌مرجع — فقط زیر پوشهٔ rosepro/ (فایل‌های منبع دیگر دست‌نخورده می‌مانند)"""
    if not rel_path:
        return
    rel = str(rel_path).replace("\\", "/").lstrip("/")
    if not rel.startswith("rosepro/"):
        return
    try:
        (upload_root / rel).unlink(missing_ok=True)
    except OSError:
        pass


def _find_photo_credential(db: Session, nid: str, doc_type: str,
                           upload_root: Path) -> CounselorCredential | None:
    """مدرک عکسیِ همگام‌شده از رزپرو برای (کدملی، نوع سند).

    کلید جدید بر اساس نوع است (rosepro:{nid}:{doc_type}). رکوردهای قدیمی که با
    کلید نام‌دار (rosepro:{nid}:{doc_type}:{filename}) ساخته شده‌اند هم پیدا
    می‌شوند؛ جدیدترین‌شان به کلید نوع‌محور ارتقا می‌یابد و بقیه (تکراری‌های
    ناشی از تغییر نام فایل در رزپرو) با فایل‌شان حذف می‌شوند."""
    new_key = f"rosepro:{nid}:{doc_type}"[:120]
    cred = db.scalar(
        select(CounselorCredential).where(CounselorCredential.external_key == new_key)
    )
    if cred is not None:
        return cred
    legacy_prefix = f"rosepro:{nid}:{doc_type}:"
    legacy = list(db.scalars(
        select(CounselorCredential)
        .where(CounselorCredential.external_key.like(legacy_prefix + "%"))
        .order_by(CounselorCredential.created_at.desc())
    ))
    if not legacy:
        return None
    for extra in legacy[1:]:
        # تکراری‌های قدیمی‌تر همان عکس — حذف رکورد و فایل بی‌مرجع
        _unlink_if_rosepro(upload_root, extra.file_path)
        db.delete(extra)
    cred = legacy[0]
    cred.external_key = new_key
    return cred


def import_export(
    db: Session,
    payload: dict,
    *,
    upload_root: Path | None = None,
) -> dict:
    """ورود خروجی رزپرو به رزسی — idempotent؛ خلاصهٔ شمارشی برمی‌گرداند.

    رفع ۱۳۳: پیش‌فرضِ ریشهٔ ذخیره از settings.upload_dir (env: UPLOAD_DIR) خوانده
    می‌شود نه از CWD — عارضهٔ میدانی: runner با CWD متفاوت از سرویس API فایل را در
    پوشهٔ دیگری می‌نوشت و endpoint عکس آن را پیدا نمی‌کرد."""
    if upload_root is None:
        upload_root = Path(get_settings().upload_dir)
    summary = {
        "counselors_created": 0,
        "counselors_updated": 0,
        "photos_updated": 0,
        "photos_skipped": 0,
        "credentials_created": 0,
        "credentials_updated": 0,
        "credentials_skipped": 0,
        "errors": [],
    }

    # فاز ۱۲۶ — نگاشت استان کارتابل به جدول پایه (یک بار برای کل بارپکت)؛
    # پیش‌تر مشاورانِ سینک‌شده بدون province_code ساخته می‌شدند و ستون استان
    # پنل و فیلتر استان رزرو «—» نشان می‌داد (خواستهٔ ۱ کارفرما).
    prov_by_code = {p.code: p for p in db.scalars(select(Province)).all()}
    prov_by_name = {_norm_province_name(p.name): p.code for p in prov_by_code.values()}

    for c_data in payload.get("counselors") or []:
        nid = normalize_national_id(c_data.get("national_id"))
        if not (nid.isdigit() and len(nid) == 10):
            summary["errors"].append({"national_id": str(c_data.get("national_id"))[:20],
                                      "error": "کد ملی نامعتبر"})
            continue
        try:
            # استان: اول کد، در نبودش نام استان (نماهای province/province_name)
            prov_code = normalize_province_code(c_data.get("province_code"))
            if prov_code is None or prov_code not in prov_by_code:
                pname = _norm_province_name(
                    str(c_data.get("province") or c_data.get("province_name") or "")
                )
                prov_code = prov_by_name.get(pname)
            counselor = db.scalar(select(Counselor).where(Counselor.national_id == nid))
            if counselor is None:
                # ساخت مشاور — الگوی ثبت دستی پنل (record_source='excel')؛
                # کد مشاور یکتاست، در برخورد پسوند عددی می‌گیرد
                code = f"C-{nid}"
                base_code, k = code, 2
                while db.scalar(
                    select(Counselor).where(Counselor.counselor_code == code)
                ) is not None:
                    code = f"{base_code}-{k}"
                    k += 1
                counselor = Counselor(
                    counselor_code=code,
                    first_name=str(c_data.get("first_name") or "").strip()[:100],
                    last_name=str(c_data.get("last_name") or "").strip()[:100],
                    national_id=nid,
                    work_mobile=(str(c_data.get("mobile") or "").strip()[:20] or None),
                    province_code=prov_code,
                    status="active",
                    record_source="excel",
                )
                db.add(counselor)
                db.flush()
                # فاز ۱۲۶ — دستور کارفرما: حساب کاربری مشاور هم در همان لحظه
                # ساخته/اتخاذ می‌شود و نقش «مشاور» می‌گیرد
                ensure_counselor_account(db, counselor)
                summary["counselors_created"] += 1
            else:
                changed = False
                for field in ("first_name", "last_name"):
                    val = str(c_data.get(field) or "").strip()
                    if val and getattr(counselor, field) != val:
                        setattr(counselor, field, val[:100])
                        changed = True
                mobile = str(c_data.get("mobile") or "").strip()
                if mobile and counselor.work_mobile != mobile:
                    counselor.work_mobile = mobile[:20]
                    changed = True
                # فاز ۱۲۶ — استان فقط وقتی مشاور استان ندارد پر می‌شود (بدون بازنویسی)
                if prov_code and not counselor.province_code:
                    counselor.province_code = prov_code
                    changed = True
                # فاز ۱۲۶ — مشاورِ بدون حساب، حساب خودکار می‌گیرد
                if not counselor.user_id:
                    ensure_counselor_account(db, counselor)
                    changed = True
                if changed:
                    summary["counselors_updated"] += 1

            for item in c_data.get("documents") or []:
                doc_type = str(item.get("doc_type") or "other")
                filename = _safe_name(item.get("filename") or f"{doc_type}.jpg")
                try:
                    data = base64.b64decode(item.get("content_b64") or "")
                except Exception:
                    summary["errors"].append({"national_id": nid, "file": filename[:60],
                                              "error": "محتوای base64 نامعتبر"})
                    continue
                if not data:
                    continue
                sha = _sha256(data)

                if doc_type == PHOTO_DOC_TYPE:
                    # عکس پرسنلی — اگر همین محتوا فعلاً عکس مشاور است، skip
                    if _file_sha(upload_root, counselor.photo_path) == sha:
                        summary["photos_skipped"] += 1
                        continue
                    old_photo = counselor.photo_path
                    counselor.photo_path = _save_file(upload_root, nid, doc_type, data, filename)
                    # فایل عکس قدیمی که دیگر هیچ ارجاعی ندارد حذف می‌شود (جایگزینی، نه انباشت)
                    if old_photo and old_photo != counselor.photo_path:
                        _unlink_if_rosepro(upload_root, old_photo)
                    summary["photos_updated"] += 1
                    continue

                kind = _DOC_KINDS.get(doc_type, "other")
                if doc_type in _PHOTO_KEY_TYPES:
                    # عکس‌های اصلی پرونده — تطبیق بر اساس نوع (نه نام فایل) تا
                    # بارگذاری مجدد عکس در رزپرو همین مدرک را بروزرسانی کند
                    external_key = f"rosepro:{nid}:{doc_type}"[:120]
                    cred = _find_photo_credential(db, nid, doc_type, upload_root)
                else:
                    external_key = f"rosepro:{nid}:{doc_type}:{filename}"[:120]
                    cred = db.scalar(
                        select(CounselorCredential)
                        .where(CounselorCredential.external_key == external_key)
                    )
                if cred is not None:
                    # همان مدرک قبلی — فقط اگر محتوا عوض شده فایل جدید و بازبینی دوباره
                    if _file_sha(upload_root, cred.file_path) == sha:
                        summary["credentials_skipped"] += 1
                        continue
                    old_path = cred.file_path
                    cred.file_path = _save_file(upload_root, nid, doc_type, data, filename)
                    cred.title = f"{_DOC_LABELS.get(doc_type, doc_type)} — {filename}"[:200]
                    if cred.verification_status == CredentialVerificationStatus.APPROVED:
                        # نسخهٔ جدیدِ مدرکِ تأییدشده باید دوباره تایید شود
                        cred.verification_status = CredentialVerificationStatus.PENDING
                        cred.reviewed_by = None
                        cred.reviewed_at = None
                    cred.review_note = f"همگام‌شده از رزپرو — نسخهٔ جدید {_now()} sha256={sha[:12]}"[:500]
                    # فایل نسخهٔ قبلی که دیگر هیچ ارجاعی ندارد حذف می‌شود (جایگزینی، نه انباشت)
                    if old_path and old_path != cred.file_path:
                        _unlink_if_rosepro(upload_root, old_path)
                    summary["credentials_updated"] += 1
                else:
                    db.add(CounselorCredential(
                        counselor_id=counselor.id,
                        kind=kind,
                        title=f"{_DOC_LABELS.get(doc_type, doc_type)} — {filename}"[:200],
                        file_path=_save_file(upload_root, nid, doc_type, data, filename),
                        verification_status=CredentialVerificationStatus.PENDING,
                        external_key=external_key,
                        review_note=f"همگام‌شده از رزپرو — {_now()}"[:500],
                    ))
                    summary["credentials_created"] += 1
            db.commit()
        except Exception as exc:  # noqa: BLE001 — خطای هر مشاور مستقل است
            db.rollback()
            summary["errors"].append({"national_id": nid, "error": str(exc)[:160]})
            log.exception("rosepro import failed for %s", nid)

    record_audit(db, action="rosepro.import", entity_type="counselor", entity_id=None,
                 result="success" if not summary["errors"] else "partial",
                 detail=summary)
    db.commit()
    return summary
