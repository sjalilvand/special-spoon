"""خدمات رزرو آنلاین اسلات - فاز ۲۱

قرارداد زمانی سیستم (مانند بقیه ماژول‌ها): ساعت محلی ایران به‌صورت
naive در ستون timestamptz با آفست UTC ذخیره می‌شود؛ یعنی «09:00» ثبت‌شده
نماینده ساعت ۹ صبح محلی است. برای مقایسه «اکنون» آفست +03:30 اعمال می‌شود.

پیش‌فرض‌ها: شنبه تا چهارشنبه ۹-۱۷، پنجشنبه ۹-۱۳، جمعه تعطیل،
طول هر اسلات ۶۰ دقیقه، بازه قابل رزرو از فردا تا ۳۰ روز آینده.
"""
from datetime import date, datetime, time, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.appointment import Appointment, AppointmentStatus
from app.models.consultation import ConsultPaymentStatus, ConsultationRequest
from app.models.people import CounselorAvailability
from app.core.config import get_settings

UTC = timezone.utc
WALL_OFFSET = timedelta(hours=3, minutes=30)  # آفست ثابت ایران (بدون ساعت تابستانی)

SLOT_MINUTES = 60
DAYS_AHEAD = 30

WORK_HOURS = {
    5: (time(9, 0), time(17, 0)),   # شنبه
    6: (time(9, 0), time(17, 0)),   # یکشنبه
    0: (time(9, 0), time(17, 0)),   # دوشنبه
    1: (time(9, 0), time(17, 0)),   # سه‌شنبه
    2: (time(9, 0), time(17, 0)),   # چهارشنبه
    3: (time(9, 0), time(13, 0)),   # پنجشنبه
}
CLOSED_WEEKDAYS = {4}  # جمعه

# فاز ۱۱۹ — P1-03: کلیدهای روز هفتهٔ JSONB ساعات کاری شعبه (سه‌حرفی ISO)
_WEEKDAY_KEYS = {"mon": 0, "tue": 1, "wed": 2, "thu": 3, "fri": 4, "sat": 5, "sun": 6}


def _parse_windows(value) -> dict[int, list[tuple[time, time]]] | None:
    """working_hours شعبه → weekday→windows.

    - کلیدهای غیر روز هفته (مثل «text») نادیده گرفته می‌شوند — سازگار با دادهٔ قدیمی.
    - اگر هیچ کلید روزی نباشد None = «پیکربندی نشده» (رفتار پیش‌فرض سامانه).
    - مقدار null برای یک روز = همان روز صریحاً بسته است.
    """
    if not isinstance(value, dict):
        return None
    out: dict[int, list[tuple[time, time]]] = {}
    for k, v in value.items():
        wd = _WEEKDAY_KEYS.get(str(k).strip().lower()[:3])
        if wd is None:
            continue
        ws: list[tuple[time, time]] = []
        if isinstance(v, list):
            for item in v:
                try:
                    if isinstance(item, (list, tuple)) and len(item) == 2:
                        o, c = str(item[0]), str(item[1])
                    elif isinstance(item, dict):
                        o, c = str(item.get("start")), str(item.get("end"))
                    else:
                        continue
                    ot, ct = time.fromisoformat(o), time.fromisoformat(c)
                    if ot < ct:
                        ws.append((ot, ct))
                except Exception:  # noqa: BLE001 — بازهٔ خراب نادیده
                    continue
        out[wd] = ws
    return out if out else None


def branch_windows(db: Session, branch) -> dict[int, list[tuple[time, time]]] | None:
    """پنجره‌های هفتگی شعبه؛ شعبه/پیکربندی نبود → None."""
    if branch is None:
        return None
    return _parse_windows(getattr(branch, "working_hours", None))


def branch_calendar(db, branch) -> tuple[set, dict]:
    """(روزهای بسته، روزهای استثنایی باز با پنجره) از holidays شعبه — بند ۵-۱ سند."""
    closed: set = set()
    extra: dict = {}
    if branch is None:
        return closed, extra
    h = getattr(branch, "holidays", None)
    if not isinstance(h, dict):
        return closed, extra
    for d in (h.get("closed") or []):
        try:
            closed.add(date.fromisoformat(str(d)))
        except Exception:  # noqa: BLE001
            continue
    for item in (h.get("extra_open") or []):
        try:
            if not isinstance(item, dict):
                continue
            dd = date.fromisoformat(str(item.get("date")))
            ws: list[tuple[time, time]] = []
            for seg in (item.get("windows") or []):
                try:
                    o, c = str(seg[0]), str(seg[1])
                    ot, ct = time.fromisoformat(o), time.fromisoformat(c)
                    if ot < ct:
                        ws.append((ot, ct))
                except Exception:  # noqa: BLE001
                    continue
            if ws:
                extra[dd] = ws
        except Exception:  # noqa: BLE001
            continue
    return closed, extra


def _intersect_windows(a: dict[int, list[tuple[time, time]]],
                       b: dict[int, list[tuple[time, time]]]) -> dict[int, list[tuple[time, time]]]:
    """اشتراک بازه‌های مشاور و شعبه (بند ۵-۲: ترکیب بازهٔ کاری با محدودیت‌ها)."""
    out: dict[int, list[tuple[time, time]]] = {}
    for wd in set(a) | set(b):
        merged = []
        for o1, c1 in a.get(wd, []):
            for o2, c2 in b.get(wd, []):
                o, c = max(o1, o2), min(c1, c2)
                if o < c:
                    merged.append((o, c))
        if merged:
            out[wd] = sorted(set(merged))
    return out


def counselor_branch(db: Session, counselor_id):
    """شعبهٔ مشاور از Counselor.branch_id (ممکن است None باشد)."""
    from app.models.branch import Branch
    from app.models.people import Counselor

    c = db.get(Counselor, counselor_id)
    if c is None or getattr(c, "branch_id", None) is None:
        return None
    return db.get(Branch, c.branch_id)


def combined_windows(db: Session, counselor_id) -> tuple[dict[int, list[tuple[time, time]]] | None, object | None]:
    """پنجرهٔ هفتگی مؤثر مشاور = مشاور ∩ شعبه؛ خروجی (پنجره یا None، شعبه یا None)."""
    cw = counselor_windows(db, counselor_id)
    branch = counselor_branch(db, counselor_id)
    bw = branch_windows(db, branch)
    if cw is not None and bw is not None:
        return _intersect_windows(cw, bw), branch
    if cw is not None:
        return cw, branch
    if bw is not None:
        return bw, branch
    return None, branch


def day_plan(day: date, *, windows=None, closed=(), extra_open=None) -> list[tuple[time, time]]:
    """پنجرهٔ نهایی یک روز — بند ۵-۲ سند: استثنای باز > روز بسته > پنجرهٔ هفتگی > پیش‌فرض سامانه."""
    if extra_open and day in extra_open:
        return extra_open[day]
    if closed and day in closed:
        return []
    if windows is not None:
        return windows.get(day.weekday()) or []
    if day.weekday() in CLOSED_WEEKDAYS:
        return []
    return [WORK_HOURS[day.weekday()]]


def _now_wall() -> datetime:
    """«اکنون» با قرارداد ذخیره‌سازی سیستم"""
    return datetime.now(UTC) + WALL_OFFSET


def counselor_windows(db: Session, counselor_id) -> dict[int, list[tuple[time, time]]] | None:
    """فاز ۷۴ — بازه‌های هفتگی مشاور از تعریف خودش در کارتابلش.

    اگر مشاور هیچ بازه‌ای تعریف نکرده باشد None برمی‌گردد و ساعت‌های
    پیش‌فرض سامانه (WORK_HOURS) ملاک می‌ماند — سازگاری کامل با رفتار قبلی.
    """
    rows = db.scalars(
        select(CounselorAvailability).where(
            CounselorAvailability.counselor_id == counselor_id,
            CounselorAvailability.is_active.is_(True),
        )
    ).all()
    if not rows:
        return None
    out: dict[int, list[tuple[time, time]]] = {}
    for r in rows:
        out.setdefault(r.weekday, []).append((r.start_time, r.end_time))
    return out


def _slot_starts(day: date, day_windows: list[tuple[time, time]] | None = None) -> list[datetime]:
    """اسلات‌های یک روز — پنجرهٔ نهایی روز (فاز ۱۱۹: از day_plan می‌آید)."""
    if day_windows is None:  # سازگاری: پنجرهٔ پیش‌فرض سامانه
        if day.weekday() in CLOSED_WEEKDAYS:
            return []
        day_windows = [WORK_HOURS[day.weekday()]]
    out: list[datetime] = []
    for open_t, close_t in day_windows:
        cur = datetime.combine(day, open_t, tzinfo=UTC)
        close = datetime.combine(day, close_t, tzinfo=UTC)
        while cur + timedelta(minutes=SLOT_MINUTES) <= close:
            if cur not in out:
                out.append(cur)
            cur += timedelta(minutes=SLOT_MINUTES)
    return sorted(out)


def bookable_range() -> tuple[date, date]:
    today = _now_wall().date()
    return today + timedelta(days=1), today + timedelta(days=DAYS_AHEAD)


def _busy_intervals(db: Session, counselor_id, from_day: date, to_day: date) -> list[tuple[datetime, datetime]]:
    start_dt = datetime.combine(from_day, time.min, tzinfo=UTC)
    end_dt = datetime.combine(to_day + timedelta(days=1), time.min, tzinfo=UTC)

    out: list[tuple[datetime, datetime]] = []
    rows = db.scalars(
        select(Appointment).where(
            Appointment.counselor_id == counselor_id,
            Appointment.status == AppointmentStatus.SCHEDULED,
            Appointment.scheduled_at >= start_dt,
            Appointment.scheduled_at < end_dt,
        )
    ).all()
    for a in rows:
        dur = a.duration_minutes or SLOT_MINUTES
        s = a.scheduled_at
        if s.tzinfo is None:
            s = s.replace(tzinfo=UTC)
        out.append((s, s + timedelta(minutes=dur)))

    # فاز ۶۹: رزرو در انتظار پرداخت آنلاین فقط تا سقف TTL اسلات را اشغال
    # می‌کند؛ پس از آن (پرداخت‌نشده) اسلات آزاد اعلام می‌شود تا رزرو رهاشده
    # در درگاه، تقویم را برای همیشه ببندد. رزرو پرداخت‌شده یا بدون پرداخت
    # آنلاین (جریان قدیمی) همیشه اشغال است.
    # توجه: created_at با server_default=now() ذخیره می‌شود (UTC واقعی)،
    # پس مقایسه هم با UTC واقعی انجام می‌شود نه قرارداد ساعت محلی.
    unpaid_ttl = timedelta(minutes=get_settings().booking_unpaid_ttl_minutes)
    stale_cutoff = datetime.now(UTC) - unpaid_ttl
    pending = db.scalars(
        select(ConsultationRequest).where(
            ConsultationRequest.preferred_counselor_id == counselor_id,
            ConsultationRequest.status.in_(("new", "in_review")),
            ConsultationRequest.preferred_start_at.is_not(None),
            ConsultationRequest.preferred_start_at >= start_dt,
            ConsultationRequest.preferred_start_at < end_dt,
        )
    ).all()
    for r in pending:
        if r.payment_status == ConsultPaymentStatus.FAILED:
            continue  # پرداخت در درگاه تأیید نشد → اسلات دوباره آزاد است
        if r.payment_status == ConsultPaymentStatus.PENDING:
            created = r.created_at
            if created is not None:
                if created.tzinfo is None:
                    created = created.replace(tzinfo=UTC)
                if created < stale_cutoff:
                    continue  # منتظر پرداخت منقضی‌شده → اسلات آزاد
        s = r.preferred_start_at
        if s.tzinfo is None:
            s = s.replace(tzinfo=UTC)
        out.append((s, s + timedelta(minutes=SLOT_MINUTES)))

    # فاز ۲۶ - B09: اسلات‌های نگه‌داشت‌شده (hold فعال) هم اشغال محسوب می‌شوند
    from app.services.booking_hold import active_hold_intervals
    out.extend(active_hold_intervals(db, counselor_id, from_day, to_day))
    return out


def free_slots(db: Session, counselor_id, from_day: date, to_day: date) -> list[dict]:
    """لیست روزها و اسلات‌های آزاد مشاور در بازه داده‌شده"""
    if (to_day - from_day).days > 31:
        to_day = from_day + timedelta(days=31)
    busy = _busy_intervals(db, counselor_id, from_day, to_day)
    # فاز ۱۱۹ — P1-03: پنجرهٔ مؤثر مشاور ∩ شعبه + تقویم تعطیلات شعبه
    windows, branch = combined_windows(db, counselor_id)
    closed, extra_open = branch_calendar(db, branch)
    now = _now_wall()
    days: list[dict] = []
    day = from_day
    while day <= to_day:
        slots = []
        for s in _slot_starts(day, day_plan(day, windows=windows, closed=closed, extra_open=extra_open)):
            if s <= now:
                continue
            s_end = s + timedelta(minutes=SLOT_MINUTES)
            if any(s < e and b < s_end for b, e in busy):
                continue
            slots.append({"start_at": s.isoformat(), "label": s.strftime("%H:%M")})
        if slots:
            days.append({"date": day.isoformat(), "slots": slots})
        day += timedelta(days=1)
    return days


def busy_slots(db: Session, counselor_id, from_day: date, to_day: date) -> list[dict]:
    """فاز ۱۲۴ — اسلات‌های «پر» هر روز برای نمایش غیرفعال در فرم رزرو (درخواست کارفرما).

    خروجی هم‌شکل free_slots است؛ فرانت این‌ها را کنار اسلات‌های آزاد با حالت
    disabled نشان می‌دهد تا متقاضی ببیند کدام زمان‌ها اشغال‌اند، نه اینکه فقط
    محو شده باشند.
    """
    if (to_day - from_day).days > 31:
        to_day = from_day + timedelta(days=31)
    busy = _busy_intervals(db, counselor_id, from_day, to_day)
    windows, branch = combined_windows(db, counselor_id)
    closed, extra_open = branch_calendar(db, branch)
    now = _now_wall()
    days: list[dict] = []
    day = from_day
    while day <= to_day:
        slots = []
        for s in _slot_starts(day, day_plan(day, windows=windows, closed=closed, extra_open=extra_open)):
            if s <= now:
                continue
            s_end = s + timedelta(minutes=SLOT_MINUTES)
            if any(s < e and b < s_end for b, e in busy):
                slots.append({"start_at": s.isoformat(), "label": s.strftime("%H:%M")})
        if slots:
            days.append({"date": day.isoformat(), "slots": slots})
        day += timedelta(days=1)
    return days


def validate_slot(db: Session, counselor_id, raw: datetime) -> datetime | None:
    """اعتبارسنجی اسلات انتخاب کاربر؛ نامعتبر/اشغال/خارج بازه => None"""
    if raw.tzinfo is None:
        raw = raw.replace(tzinfo=UTC)
    s = raw
    day = s.date()
    # فاز ۱۱۹ — P1-03: اعتبارسنجی با پنجرهٔ مؤثر مشاور ∩ شعبه + تعطیلات
    windows, branch = combined_windows(db, counselor_id)
    closed, extra_open = branch_calendar(db, branch)
    if all(x != s for x in _slot_starts(day, day_plan(day, windows=windows, closed=closed, extra_open=extra_open))):
        return None
    f, t = bookable_range()
    if not (f <= day <= t):
        return None
    busy = _busy_intervals(db, counselor_id, day - timedelta(days=1), day + timedelta(days=1))
    s_end = s + timedelta(minutes=SLOT_MINUTES)
    if any(s < e and b < s_end for b, e in busy):
        return None
    return s

def release_stale_unpaid_requests(db: Session) -> int:
    """فاز ۶۹ - آزادسازی رزروهای در انتظار پرداختِ منقضی.

    رزروی که payment_status='pending' و پرداخت آن تا سقف TTL
    (BOOKING_UNPAID_TTL_MINUTES) تأیید نشد «archived» می‌شود تا:
    ۱) ایندکس یکتای جزئی اسلات آزاد شود (کاربر دیگری بتواند همان اسلات را رزرو کند)؛
    ۲) درخواست برای پیگیری پذیرش حفظ شود (پاک نمی‌شود).
    در create_booking_hold و submit_consultation فراخوانی می‌شود.
    """
    cutoff = datetime.now(UTC) - timedelta(
        minutes=get_settings().booking_unpaid_ttl_minutes
    )
    rows = db.scalars(
        select(ConsultationRequest).where(
            ConsultationRequest.payment_status == ConsultPaymentStatus.PENDING,
            ConsultationRequest.status.in_(("new", "in_review")),
            ConsultationRequest.created_at < cutoff,
        )
    ).all()
    if not rows:
        return 0
    for r in rows:
        r.status = "archived"
    db.commit()
    return len(rows)
