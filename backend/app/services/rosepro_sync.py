r"""فاز ۱۳۲ — پل همگام‌سازی مدارک و عکس مشاوران با کارتابل رزپرو (rosepro).

هر عکس/مدرکی که در پنل رز دکتر ثبت یا تأیید می‌شود به‌صورت خودکار به سامانهٔ
کارتابل رزپرو (C:\opt\rosepro روی همان سرور، پورت 8086) ارسال می‌شود:
- عکس مشاور            → doc_type=personal_photo (ستون «عکس پرسنلی» کارتابل)
- مدرک license         → doc_type=permit_photo   (ستون «عکس پروانه کار»)
- مدرک degree/certificate → سند در فهرست «مدارک دیگر» کارتابل
وضعیت بازبینی هم سینک می‌شود: تأیید در رز دکتر = تأیید در کارتابل.
خرابی ارسال هرگز جریان اصلی را نمی‌شکند (fail-soft) و در audit ثبت می‌شود.
"""
import base64
import json
import logging
import threading
import urllib.error
import urllib.request
from pathlib import Path

from app.core.config import get_settings

log = logging.getLogger("rosepro-sync")

STATUS_APPROVED = "approved"
STATUS_PENDING = "pending"
STATUS_REJECTED = "rejected"

# نگاشت نوع مدرک رز دکتر به نوع سند کارتابل
_KIND_TO_DOC = {"license": "permit_photo", "degree": "degree", "certificate": "certificate"}


def _payload(counselor, items: list[dict]) -> dict:
    return {
        "national_id": counselor.national_id,
        "first_name": counselor.first_name or "",
        "last_name": counselor.last_name or "",
        "mobile": counselor.work_mobile or "",
        "items": items,
    }


def _item_from_file(doc_type: str, rel_path: str | None, filename: str,
                    review_status: str) -> dict | None:
    """خواندن فایل از پوشهٔ uploads و ساخت آیتم payload (نبود فایل → None)"""
    if not rel_path:
        return None
    # رفع ۱۳۳: ریشه از settings.upload_dir (env: UPLOAD_DIR) نه CWD — هم‌راستا با import رزپرو
    p = Path(get_settings().upload_dir) / rel_path
    try:
        data = p.read_bytes()
    except OSError:
        return None
    return {
        "doc_type": doc_type,
        "filename": filename or p.name,
        "content_b64": base64.b64encode(data).decode("ascii"),
        "review_status": review_status,
    }


def _post(payload: dict) -> tuple[bool, str]:
    s = get_settings()
    if not s.rosepro_sync_enabled:
        return False, "disabled"
    req = urllib.request.Request(
        s.rosepro_sync_url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "X-Sync-Token": s.rosepro_sync_token,
            "User-Agent": "rosepsy-sync",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=s.rosepro_sync_timeout_seconds) as resp:
            body = json.loads(resp.read().decode("utf-8") or "{}")
            if body.get("ok"):
                return True, "ok"
            return False, str(body.get("error", "unknown"))
    except urllib.error.HTTPError as e:
        return False, f"http {e.code}"
    except Exception as e:  # noqa: BLE001 — fail-soft
        return False, str(e)[:120]


def _fire(action: str, entity_id: str, fn, *args) -> None:
    """ارسال در نخ پس‌زمینه + ثبت نتیجه در audit (نشست تازه، مستقل از درخواست)"""
    def run() -> None:
        ok, msg = fn(*args)
        try:
            from app.db.session import SessionLocal
            from app.services.audit import record_audit
            with SessionLocal() as s:
                record_audit(s, action=action, entity_type="counselor",
                             entity_id=entity_id,
                             detail={"rosepro": "ok" if ok else msg})
        except Exception:  # noqa: BLE001
            pass
        log.info("rosepro sync %s -> %s (%s)", action, "ok" if ok else "fail", msg)
    threading.Thread(target=run, daemon=True, name="rosepro-sync").start()


def sync_photo(counselor) -> tuple[bool, str]:
    """ارسال عکس مشاور به کارتابل (متقارن — برای backfill)"""
    item = _item_from_file("personal_photo", counselor.photo_path,
                           (counselor.photo_path or "photo.jpg").split("/")[-1],
                           STATUS_APPROVED)
    if item is None:
        return False, "photo file missing"
    return _post(_payload(counselor, [item]))


def sync_credential(counselor, cred, review_status: str = STATUS_PENDING) -> tuple[bool, str]:
    """ارسال مدرک مشاور به کارتابل (متقارن — برای backfill)"""
    doc_type = _KIND_TO_DOC.get(cred.kind, "other")
    item = _item_from_file(doc_type, cred.file_path, cred.title or cred.kind, review_status)
    if item is None:
        return False, "credential file missing"
    return _post(_payload(counselor, [item]))


def fire_photo(counselor) -> None:
    """همگام‌سازی خودکار عکس پس از آپلود در پنل"""
    _fire("rosepro.sync_photo", str(counselor.id), sync_photo, counselor)


def fire_credential(counselor, cred, review_status: str = STATUS_PENDING) -> None:
    """همگام‌سازی خودکار مدرک پس از ثبت/بازبینی در پنل"""
    _fire("rosepro.sync_credential", str(counselor.id),
          sync_credential, counselor, cred, review_status)
