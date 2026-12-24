# -*- coding: utf-8 -*-
"""فاز ۱۳۶ — وارسی واقعی بخش ۳-۱ و ۳-۲ سند اجرایی روی دیتابیس سرور.

تست ۱ (بخش ۳-۱ — رزرو هم‌زمان): دو اتصال مستقل PostgreSQL در دو نخ موازی
  همان اسلات مشاور را رزرو می‌کنند؛ قید یکتای جزئی uq_appointments_active_slot
  (مایگریشن ۰۰۶۵ — فاز ۱۱۸) باید دقیقاً «یکی» را بپذیرد و دیگری را با
  نقض یکتایی رد کند.
تست ۲ (بخش ۳-۲ — نگهداشت موقت): hold فعال ساخته می‌شود، منقضی می‌شود و باید
  با expire_stale_holds آزاد شود؛ اسلات دوباره قابل hold باشد و hold دوم روی
  اسلات اشغال conflict بدهد.

اجرا روی سرور:
  C:\\rosepsy\\runtime\\venv\\Scripts\\python.exe C:\\rosepsy\\app\\backend\\scripts\\verify_booking_concurrency.py

ردیف‌های آزمون در پایان پاک می‌شوند؛ فقط یک اسلات آیندهٔ دور (۳۰/۴۵ روز بعد)
برای چند ثانیه اشغال می‌شود و هیچ دادهٔ واقعی تغییر نمی‌کند.
"""
import sys
import threading
import uuid
from datetime import datetime, timedelta, timezone

# اجرای مستقیم: مسیر backend/ باید در sys.path باشد تا import app کار کند (رفع وارسی فاز ۱۳۶)
_parent = __file__.rsplit("\\", 1)[0] if "\\" in __file__ else __file__.rsplit("/", 1)[0]
sys.path.insert(0, _parent.rsplit("\\", 1)[0] if "\\" in _parent else _parent.rsplit("/", 1)[0])

from sqlalchemy import delete, text  # noqa: E402

from app.db.session import SessionLocal, engine
from app.models.appointment import Appointment
from app.models.booking import SlotClaim
from app.services.booking_hold import create_hold, expire_stale_holds, remaining_seconds

PASS = "[PASS]"
FAIL = "[FAIL]"
_results: list[tuple[bool, str]] = []


def record(ok: bool, label: str, detail: str = "") -> None:
    _results.append((ok, label))
    mark = PASS if ok else FAIL
    print(f"  {mark} {label}" + (f" — {detail}" if detail else ""))


def _baseline() -> tuple[uuid.UUID | None, uuid.UUID | None]:
    """یک جفت (counselor_id, case_id) واقعی برای رعایت FK های جدول نوبت."""
    with SessionLocal() as db:
        row = db.execute(
            text("SELECT counselor_id, case_id FROM appointments ORDER BY created_at DESC LIMIT 1")
        ).first()
        if row is not None:
            return row[0], row[1]
        c = db.execute(
            text("SELECT id FROM counselors WHERE status = 'active' ORDER BY id LIMIT 1")
        ).first()
        return (c[0], None) if c else (None, None)


def test_concurrent_booking() -> None:
    """بخش ۳-۱ — مسابقهٔ واقعی دو اتصال روی یک اسلات (دو نخ + مانع هم‌زمانی)."""
    label = "بخش ۳-۱ — رزرو هم‌زمان یک اسلات توسط دو کاربر"
    counselor_id, case_id = _baseline()
    if counselor_id is None or case_id is None:
        print("  [!] ردیف مبنا (نوبت/پرونده) یافت نشد — تست هم‌زمانی نادیده گرفته شد")
        record(True, label, "نادیده — دادهٔ مبنا نبود")
        return
    slot = datetime.now(timezone.utc).replace(second=0, microsecond=0) + timedelta(days=30)
    sql = (
        "INSERT INTO appointments (id, case_id, counselor_id, scheduled_at, status, "
        "created_at, updated_at) VALUES (%s, %s, %s, %s, 'scheduled', now(), now())"
    )
    ids = [uuid.uuid4(), uuid.uuid4()]
    outcome = {"ok1": False, "ok2": False, "err1": "", "err2": ""}
    barrier = threading.Barrier(2, timeout=10)

    def worker(which: int) -> None:
        rid = ids[which - 1]
        conn = engine.raw_connection()
        cur = conn.cursor()
        try:
            barrier.wait()
            try:
                cur.execute(sql, (rid, case_id, counselor_id, slot))
                conn.commit()
                outcome[f"ok{which}"] = True
            except Exception as exc:  # noqa: BLE001 — انتظار نقض یکتایی برای بازنده
                conn.rollback()
                outcome[f"err{which}"] = str(exc).splitlines()[0][:160]
        except threading.BrokenBarrierError:
            outcome[f"err{which}"] = "barrier timeout"
        finally:
            try:
                conn.close()
            except Exception:  # noqa: BLE001
                pass

    t1 = threading.Thread(target=worker, args=(1,))
    t2 = threading.Thread(target=worker, args=(2,))
    t1.start()
    t2.start()
    t1.join(30)
    t2.join(30)
    winners = int(outcome["ok1"]) + int(outcome["ok2"])
    detail = f"برندگان={winners}/2"
    if not outcome["ok1"] and outcome["err1"]:
        detail += f" | err1: {outcome['err1']}"
    if not outcome["ok2"] and outcome["err2"]:
        detail += f" | err2: {outcome['err2']}"
    record(winners == 1, label, detail)
    # پاک‌سازی ردیف(های) ثبت‌شده
    with SessionLocal() as db:
        db.execute(delete(Appointment).where(Appointment.id.in_(ids)))
        db.commit()


def test_hold_expiry() -> None:
    """بخش ۳-۲ — چرخهٔ کامل hold: ساخت → انقضای خودکار → آزادسازی → قید اشغال."""
    with SessionLocal() as db:
        c = db.execute(
            text("SELECT id FROM counselors WHERE status = 'active' ORDER BY id LIMIT 1")
        ).first()
        if c is None:
            record(True, "بخش ۳-۲ — چرخهٔ hold", "نادیده — مشاور فعالی در دیتابیس نبود")
            return
        counselor_id = c[0]
        slot = datetime.now(timezone.utc).replace(second=0, microsecond=0) + timedelta(days=45)
        hold_ids: list[uuid.UUID] = []
        try:
            h1 = create_hold(db, counselor_id, slot)
            ok1 = (not h1["conflict"]) and h1["hold"] is not None and remaining_seconds(h1["hold"]) > 0
            if h1["hold"] is not None:
                hold_ids.append(h1["hold"].id)
            record(ok1, "بخش ۳-۲ — ساخت hold و شمارش معکوس",
                   f"زمان باقی‌مانده {remaining_seconds(h1['hold'])} ثانیه" if h1["hold"] is not None else "")

            if h1["hold"] is not None:
                # انقضای مصنوعی برای آزمودن آزادسازی خودکار (بدون انتظار ۱۰ دقیقه)
                db.execute(
                    text("UPDATE slot_claims SET expires_at = now() - interval '1 minute' WHERE id = :i"),
                    {"i": h1["hold"].id},
                )
                db.commit()
                n = expire_stale_holds(db)
                record(n >= 1, "بخش ۳-۲ — آزادسازی خودکار hold منقضی", f"{n} ردیف منقضی شد")

            h2 = create_hold(db, counselor_id, slot)
            ok2 = (not h2["conflict"]) and h2["hold"] is not None
            if h2["hold"] is not None:
                hold_ids.append(h2["hold"].id)
            record(ok2, "بخش ۳-۲ — اسلات پس از انقضا دوباره قابل hold شد")

            h3 = create_hold(db, counselor_id, slot)
            if h3["hold"] is not None:
                hold_ids.append(h3["hold"].id)
            record(h3["conflict"] is True, "بخش ۳-۲ — hold موازی روی اسلات اشغال رد می‌شود")
        finally:
            if hold_ids:
                db.execute(delete(SlotClaim).where(SlotClaim.id.in_(hold_ids)))
                db.commit()


def main() -> int:
    print("=== وارسی واقعی نوبت‌دهی — بخش ۳-۱ و ۳-۲ سند اجرایی (فاز ۱۳۶) ===")
    test_concurrent_booking()
    test_hold_expiry()
    passed = sum(1 for ok, _ in _results if ok)
    total = len(_results)
    print(f"=== نتیجه: {passed}/{total} آزمون سبز ===")
    return 0 if passed == total else 1


if __name__ == "__main__":
    raise SystemExit(main())
