"""فاز ۱۲۵ — موتور رفتارشناسی متقاضیان + داشبورد تحلیلی + ارزیابی مشاوره‌ها.

هیچ جدول جدیدی ساخته نمی‌شود؛ همهٔ شاخص‌ها از داده‌های عملیاتی موجود
(متقاضیان، پرونده‌ها، نوبت‌ها، جلسات، ارزیابی‌های روان‌سنجی، درخواست‌های
مشاوره و نظرات) محاسبه می‌شوند — بازتاب رفتار واقعی سیستم، بدون دادهٔ
خوداظهاری.

امتیاز تعاملی (۰ تا ۱۰۰) چهار مؤلفه دارد:
  - تازگی فعالیت (۰..۳۰): فاصله از آخرین رخداد متقاضی در سیستم
  - مشارکت درمانی (۰..۲۵): جلسات واقعاً انجام‌شده
  - ارزیابی‌خوانی (۰..۲۰): آزمون‌های روان‌سنجی و دیده‌شدن نتیجه
  - قابلیت‌اعتماد حضور (۰..۲۵): نسبت «انجام‌شده» به کل نوبت‌ها
بخش‌بندی رفتاری: >=۷۰ پرتحرک | >=۴۵ فعال | >=۲۵ کم‌تحرک | <۲۵ در خطر ریزش
"""
from collections import defaultdict
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.appointment import Appointment, Session as SessionRecord
from app.models.case import Case
from app.models.consultation import ConsultationRequest
from app.models.org_contract import Organization
from app.models.people import Applicant
from app.models.psych_test import PsychAttempt
from app.models.reviews import CounselorReview

SEGMENT_LABELS = {
    "high": "پرتحرک",
    "active": "فعال",
    "low": "کم‌تحرک",
    "risk": "در خطر ریزش",
}
SEGMENT_COLORS = {
    "high": "#2e7d32",
    "active": "#1565c0",
    "low": "#ed8c37",
    "risk": "#c62828",
}
# ترتیب روز هفتهٔ شمسی؛ extract(dow) در PostgreSQL: ۰=یکشنبه … ۶=شنبه
FA_WEEKDAYS = ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه"]


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _days_idle(last: datetime | None) -> int:
    if last is None:
        return 365
    delta = _now() - last
    return max(0, delta.days)


def _merge_max(a, b):
    return max(x for x in (a, b) if x is not None) if (a is not None or b is not None) else None


def _merge_min(a, b):
    return min(x for x in (a, b) if x is not None) if (a is not None or b is not None) else None


def _engagement(row: dict) -> tuple[int, str, list[str]]:
    """امتیاز ۰..۱۰۰ + بخش رفتاری + پرچم‌های ریسک — قواعد مستند در docstring."""
    score = 0
    idle = row["days_idle"]
    if idle <= 7:
        score += 30
    elif idle <= 30:
        score += 20
    elif idle <= 90:
        score += 10

    sessions = row["sessions_count"]
    score += min(sessions, 2) * 10 + (5 if sessions >= 3 else 0)

    attempts = row["attempts_count"]
    score += min(attempts, 2) * 8 + (4 if row["attempts_viewed"] > 0 else 0)

    appt_total = row["appointments_total"]
    if appt_total > 0:
        score += round(25 * row["appointments_done"] / appt_total)
    elif sessions > 0:
        score += 15
    else:
        score += 5

    score = max(0, min(100, score))
    if score >= 70:
        seg = "high"
    elif score >= 45:
        seg = "active"
    elif score >= 25:
        seg = "low"
    else:
        seg = "risk"

    flags: list[str] = []
    if idle > 60:
        flags.append("بی‌فعالیتی بیش از ۶۰ روز")
    if row["appointments_no_show"] >= 2:
        flags.append("غیبت مکرر در نوبت‌ها")
    if row["cases_count"] > 0 and sessions == 0:
        flags.append("پرونده بدون جلسهٔ انجام‌شده")
    if attempts > 0 and row["attempts_viewed"] == 0:
        flags.append("نتیجهٔ ارزیابی دیده نشده")
    if row["consults_accepted"] > 0 and row["cases_count"] == 0:
        flags.append("پذیرش پذیرفته‌شده بدون پرونده")
    return score, seg, flags


def _collect_rows(db: Session) -> list[dict]:
    """ردیف رفتاری هر متقاضی با کوئری‌های گروهی (بدون N+1)."""
    applicants = db.scalars(select(Applicant)).all()
    if not applicants:
        return []
    ids = [a.id for a in applicants]
    org_ids = {a.organization_id for a in applicants if a.organization_id}
    org_names = {}
    if org_ids:
        org_names = dict(db.execute(
            select(Organization.id, Organization.name).where(Organization.id.in_(org_ids))
        ).all())

    # پرونده‌ها: تعداد + وضعیت + اولین/آخرین ایجاد
    case_stats: dict = defaultdict(lambda: {"count": 0, "active": 0, "first": None, "last": None})
    for aid, status, cnt, first_c, last_c in db.execute(
        select(Case.applicant_id, Case.status, func.count(), func.min(Case.created_at),
               func.max(Case.created_at)).group_by(Case.applicant_id, Case.status)
    ).all():
        s = case_stats[aid]
        s["count"] += cnt
        if status == "active":
            s["active"] += cnt
        s["first"] = _merge_min(s["first"], first_c)
        s["last"] = _merge_max(s["last"], last_c)

    # نوبت‌ها به تفکیک وضعیت (از طریق پرونده)
    appt_stats: dict = defaultdict(lambda: {"scheduled": 0, "done": 0, "cancelled": 0, "no_show": 0, "last": None})
    for aid, status, cnt, last_c in db.execute(
        select(Case.applicant_id, Appointment.status, func.count(), func.max(Appointment.created_at))
        .join(Appointment, Appointment.case_id == Case.id)
        .group_by(Case.applicant_id, Appointment.status)
    ).all():
        appt_stats[aid][status] = appt_stats[aid].get(status, 0) + cnt
        appt_stats[aid]["last"] = _merge_max(appt_stats[aid]["last"], last_c)

    # جلسات انجام‌شده
    sess_stats: dict = {}
    for aid, cnt, last_o in db.execute(
        select(Case.applicant_id, func.count(), func.max(SessionRecord.occurred_at))
        .join(SessionRecord, SessionRecord.case_id == Case.id)
        .group_by(Case.applicant_id)
    ).all():
        sess_stats[aid] = {"count": cnt, "last": last_o}

    # ارزیابی‌های روان‌سنجی: از مسیر حساب کاربری یا پروندهٔ متصل
    user_to_applicant = {a.user_id: a.id for a in applicants if a.user_id}
    case_to_applicant = {}
    for c in db.scalars(select(Case)).all():
        case_to_applicant[c.id] = c.applicant_id
    attempt_rows = db.execute(
        select(PsychAttempt.id, PsychAttempt.user_id, PsychAttempt.case_id,
               PsychAttempt.created_at, PsychAttempt.viewed_at)
    ).all()
    at_stats: dict = defaultdict(lambda: {"count": 0, "viewed": 0, "last": None})
    for _aid, user_id, case_id, created, viewed in attempt_rows:
        owner = user_to_applicant.get(user_id) or case_to_applicant.get(case_id)
        if owner is None:
            continue
        at_stats[owner]["count"] += 1
        if viewed is not None:
            at_stats[owner]["viewed"] += 1
        at_stats[owner]["last"] = _merge_max(at_stats[owner]["last"], created)

    # درخواست‌های مشاوره
    cons_stats: dict = defaultdict(lambda: {"count": 0, "accepted": 0, "last": None})
    for aid, status, cnt, last_c in db.execute(
        select(ConsultationRequest.applicant_id, ConsultationRequest.status, func.count(),
               func.max(ConsultationRequest.created_at))
        .where(ConsultationRequest.applicant_id.isnot(None))
        .group_by(ConsultationRequest.applicant_id, ConsultationRequest.status)
    ).all():
        cons_stats[aid]["count"] += cnt
        if status == "accepted":
            cons_stats[aid]["accepted"] += cnt
        cons_stats[aid]["last"] = _merge_max(cons_stats[aid]["last"], last_c)

    rows: list[dict] = []
    for a in applicants:
        cs = case_stats.get(a.id, {"count": 0, "active": 0, "first": None, "last": None})
        ap = appt_stats.get(a.id, {"scheduled": 0, "done": 0, "cancelled": 0, "no_show": 0, "last": None})
        se = sess_stats.get(a.id, {"count": 0, "last": None})
        at = at_stats.get(a.id, {"count": 0, "viewed": 0, "last": None})
        co = cons_stats.get(a.id, {"count": 0, "accepted": 0, "last": None})
        last_activity = max(
            (x for x in (cs["last"], ap["last"], se["last"], at["last"], co["last"]) if x is not None),
            default=None,
        )
        row = {
            "id": str(a.id),
            "full_name": f"{a.first_name} {a.last_name}".strip(),
            "national_id": a.national_id,
            "mobile": a.mobile,
            "organization_name": org_names.get(a.organization_id),
            "status": a.status,
            "record_source": a.record_source,
            "created_at": a.created_at.isoformat() if a.created_at else None,
            "cases_count": cs["count"],
            "cases_active": cs["active"],
            "appointments_total": ap["scheduled"] + ap["done"] + ap["cancelled"] + ap["no_show"],
            "appointments_done": ap["done"],
            "appointments_cancelled": ap["cancelled"],
            "appointments_no_show": ap["no_show"],
            "appointments_scheduled": ap["scheduled"],
            "sessions_count": se["count"],
            "attempts_count": at["count"],
            "attempts_viewed": at["viewed"],
            "consults_count": co["count"],
            "consults_accepted": co["accepted"],
            "last_activity_at": last_activity.isoformat() if last_activity else None,
        }
        row["days_idle"] = _days_idle(last_activity)
        score, seg, flags = _engagement(row)
        row["engagement_score"] = score
        row["segment"] = seg
        row["segment_label"] = SEGMENT_LABELS[seg]
        row["risk_flags"] = flags
        rows.append(row)
    return rows


def applicant_behavior_rows(db: Session, *, search: str | None = None,
                            segment: str | None = None,
                            page: int = 1, page_size: int = 20) -> dict:
    """لیست متقاضیان با امتیاز تعاملی — مرتب بر اساس کمترین امتیاز (ریسکی‌ترین اول)."""
    rows = _collect_rows(db)
    if search:
        q = search.strip()
        rows = [r for r in rows if q in (r["full_name"] or "") or q in (r["mobile"] or "")
                or q in (r["national_id"] or "")]
    if segment:
        rows = [r for r in rows if r["segment"] == segment]
    rows.sort(key=lambda r: (r["engagement_score"], -r["days_idle"]))
    total = len(rows)
    start = (page - 1) * page_size
    return {
        "items": rows[start:start + page_size],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


def applicant_behavior_profile(db: Session, applicant_id) -> dict | None:
    """پروفایل رفتاری کامل یک متقاضی: خط زمانی، الگوی ساعتی/هفتگی، حضور."""
    rows = _collect_rows(db)
    row = next((r for r in rows if r["id"] == str(applicant_id)), None)
    if row is None:
        return None

    # خط زمانی رخدادها (۴۰ رخداد آخر از پنج منبع)
    events: list[dict] = []
    for c in db.scalars(select(Case).where(Case.applicant_id == applicant_id)).all():
        events.append({"type": "case", "at": c.created_at, "title": f"پروندهٔ {c.case_number}",
                       "meta": c.status})
    case_ids = [uuid_val for uuid_val in
                db.scalars(select(Case.id).where(Case.applicant_id == applicant_id)).all()]
    if case_ids:
        for ap in db.scalars(select(Appointment).where(Appointment.case_id.in_(case_ids))).all():
            events.append({"type": "appointment", "at": ap.scheduled_at,
                           "title": {"scheduled": "نوبت تعیین‌شده", "done": "نوبت انجام‌شده",
                                     "cancelled": "نوبت لغوشده", "no_show": "عدم حضور"}.get(ap.status, ap.status),
                           "meta": ap.status})
        for se in db.scalars(select(SessionRecord).where(SessionRecord.case_id.in_(case_ids))).all():
            events.append({"type": "session", "at": se.occurred_at,
                           "title": f"جلسهٔ شمارهٔ {se.session_number}", "meta": "done"})
        for at in db.scalars(select(PsychAttempt).where(PsychAttempt.case_id.in_(case_ids))).all():
            events.append({"type": "psych", "at": at.created_at, "title": "ارزیابی روان‌سنجی",
                           "meta": "دیده‌شده" if at.viewed_at else "دیده‌نشده"})
    for co in db.scalars(select(ConsultationRequest).where(
            ConsultationRequest.applicant_id == applicant_id)).all():
        events.append({"type": "consultation", "at": co.created_at,
                       "title": f"درخواست مشاوره ({co.topic})", "meta": co.status})
    events.sort(key=lambda e: e["at"] or _now(), reverse=True)

    # الگوی ساعتی و روز هفتهٔ رخدادهای رفتاری (نوبت + ارزیابی + درخواست)
    hour_hist = defaultdict(int)
    dow_hist = defaultdict(int)
    for e in events:
        if e["at"] is None:
            continue
        hour_hist[e["at"].hour] += 1
        dow_hist[e["at"].weekday()] += 1  # پایتون: ۰=دوشنبه … ۶=یکشنبه؛ فارسی‌سازی زیر

    # نگاشت به ترتیب شمسی: python weekday() → ۰=دوشنبه … ۵=شنبه، ۶=یکشنبه
    fa_dow = ["دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه", "یکشنبه"]
    weekday_items = [{"label": fa_dow[i], "value": dow_hist.get(i, 0)} for i in range(7)]
    hour_items = [{"label": f"{h:02d}", "value": hour_hist.get(h, 0)} for h in range(24)]

    profile = dict(row)
    profile["timeline"] = [{
        "type": e["type"], "at": e["at"].isoformat() if e["at"] else None,
        "title": e["title"], "meta": e["meta"],
    } for e in events[:40]]
    profile["weekday_pattern"] = weekday_items
    profile["hour_pattern"] = hour_items
    return profile


def behavior_dashboard(db: Session, days: int = 90) -> dict:
    """داشبورد توصیفی/تحلیلی رفتار متقاضیان: قیف پذیرش، روند، الگوی زمانی، بخش‌بندی."""
    rows = _collect_rows(db)
    cutoff = _now() - timedelta(days=days)

    applicants_total = len(rows)
    with_case = sum(1 for r in rows if r["cases_count"] > 0)
    with_session = sum(1 for r in rows if r["sessions_count"] > 0)
    with_attempt = sum(1 for r in rows if r["attempts_count"] > 0)

    case_by_status: dict = defaultdict(int)
    for c in db.execute(select(Case.status, func.count()).group_by(Case.status)).all():
        case_by_status[c[0]] = c[1]

    appt_by_status: dict = defaultdict(int)
    for s, cnt in db.execute(
        select(Appointment.status, func.count()).group_by(Appointment.status)
    ).all():
        appt_by_status[s] = cnt
    appt_total = sum(appt_by_status.values())

    seg_dist = defaultdict(int)
    for r in rows:
        seg_dist[r["segment"]] += 1

    # روند روزانه در بازه
    def _trend(q_rows) -> list[dict]:
        return [{"date": str(d), "count": c} for d, c in sorted(q_rows) if c]

    trend_applicants = db.execute(
        select(func.date(Applicant.created_at), func.count())
        .where(Applicant.created_at >= cutoff).group_by(func.date(Applicant.created_at))
    ).all()
    trend_cases = db.execute(
        select(func.date(Case.created_at), func.count())
        .where(Case.created_at >= cutoff).group_by(func.date(Case.created_at))
    ).all()
    trend_sessions = db.execute(
        select(func.date(SessionRecord.occurred_at), func.count())
        .where(SessionRecord.occurred_at >= cutoff).group_by(func.date(SessionRecord.occurred_at))
    ).all()
    trend_attempts = db.execute(
        select(func.date(PsychAttempt.created_at), func.count())
        .where(PsychAttempt.created_at >= cutoff).group_by(func.date(PsychAttempt.created_at))
    ).all()

    # الگوی زمانی ثبت متقاضی (تمام تاریخ)
    dow_rows = db.execute(select(func.extract("dow", Applicant.created_at), func.count())
                          .group_by(func.extract("dow", Applicant.created_at))).all()
    # PG: ۰=یکشنبه … ۶=شنبه — FA_WEEKDAYS همین ترتیب است
    dow_map = {int(d): c for d, c in dow_rows}
    weekday_items = [{"label": FA_WEEKDAYS[i], "value": dow_map.get(i, 0)}
                     for i in range(7)]
    hour_rows = db.execute(select(func.extract("hour", Applicant.created_at), func.count())
                           .group_by(func.extract("hour", Applicant.created_at))).all()
    hour_map = {int(h): c for h, c in hour_rows}
    hour_items = [{"label": f"{h:02d}", "value": hour_map.get(h, 0)} for h in range(24)]

    # منبع ارجاع (None → «نامشخص» در پایتون تا GROUP BY ساده بماند)
    ref_rows = db.execute(
        select(Applicant.referral_source, func.count())
        .group_by(Applicant.referral_source)
        .order_by(func.count().desc())
    ).all()
    referral_items = [{"label": (str(r[0]) if r[0] else "نامشخص")[:40], "value": r[1]}
                      for r in ref_rows[:8]]

    risky = sorted(rows, key=lambda r: (r["engagement_score"], -r["days_idle"]))[:10]

    return {
        "days": days,
        "generated_at": _now().isoformat(),
        "kpis": {
            "applicants_total": applicants_total,
            "applicants_active": sum(1 for r in rows if r["status"] == "active"),
            "applicants_new_window": db.scalar(
                select(func.count()).select_from(Applicant)
                .where(Applicant.created_at >= cutoff)) or 0,
            "cases_total": sum(case_by_status.values()),
            "appointments_total": appt_total,
            "appointments_done": appt_by_status.get("done", 0),
            "no_show_rate": round(100 * appt_by_status.get("no_show", 0) / appt_total, 1) if appt_total else 0.0,
            "cancel_rate": round(100 * appt_by_status.get("cancelled", 0) / appt_total, 1) if appt_total else 0.0,
            "sessions_window": db.scalar(select(func.count()).select_from(SessionRecord)
                                         .where(SessionRecord.occurred_at >= cutoff)) or 0,
            "attempts_window": db.scalar(select(func.count()).select_from(PsychAttempt)
                                         .where(PsychAttempt.created_at >= cutoff)) or 0,
            "consults_new_window": db.scalar(select(func.count()).select_from(ConsultationRequest)
                                             .where(ConsultationRequest.created_at >= cutoff)) or 0,
        },
        "funnel": {
            "applicants": applicants_total,
            "with_case": with_case,
            "with_session": with_session,
            "with_attempt": with_attempt,
            "case_rate": round(100 * with_case / applicants_total, 1) if applicants_total else 0.0,
            "session_rate": round(100 * with_session / with_case, 1) if with_case else 0.0,
        },
        "cases_by_status": dict(case_by_status),
        "appointments_by_status": dict(appt_by_status),
        "segments": [{"segment": k, "label": SEGMENT_LABELS[k],
                      "value": seg_dist.get(k, 0), "color": SEGMENT_COLORS[k]}
                     for k in ("high", "active", "low", "risk")],
        "trends": {
            "applicants": _trend(trend_applicants),
            "cases": _trend(trend_cases),
            "sessions": _trend(trend_sessions),
            "attempts": _trend(trend_attempts),
        },
        "weekday_pattern": weekday_items,
        "hour_pattern": hour_items,
        "referral_sources": referral_items,
        "top_risk": [{
            "id": r["id"], "full_name": r["full_name"],
            "engagement_score": r["engagement_score"], "segment_label": r["segment_label"],
            "days_idle": r["days_idle"], "risk_flags": r["risk_flags"],
        } for r in risky],
    }


def counseling_evaluation(db: Session, days: int = 90) -> dict:
    """ارزیابی مشاوره‌ها: عملکرد هر مشاور در بازه + رضایت سنجیده‌شده."""
    cutoff = _now() - timedelta(days=days)
    from app.models.people import Counselor

    counselors = db.scalars(select(Counselor).where(Counselor.status == "active")).all()
    if not counselors:
        return {"days": days, "items": [], "overall": {}}

    # نوبت‌ها به تفکیک مشاور و وضعیت (در بازهٔ زمانی نوبت) + مدت جلسهٔ انجام‌شده
    appt_stats: dict = defaultdict(lambda: defaultdict(int))
    dur_map: dict = defaultdict(list)
    for cid, status, cnt, avg_dur in db.execute(
        select(Appointment.counselor_id, Appointment.status, func.count(),
               func.avg(Appointment.duration_minutes))
        .where(Appointment.scheduled_at >= cutoff)
        .group_by(Appointment.counselor_id, Appointment.status)
    ).all():
        appt_stats[cid][status] = cnt
        if status == "done" and avg_dur is not None:
            dur_map[cid].append(float(avg_dur))

    # جلسات واقعی در بازه + نگه‌داشت (متقاضی با ≥۲ جلسه به همان مشاور)
    sess_rows = db.execute(
        select(SessionRecord.counselor_id, Case.applicant_id)
        .join(Case, Case.id == SessionRecord.case_id)
        .where(SessionRecord.occurred_at >= cutoff)
    ).all()
    sess_by_counselor: dict = defaultdict(int)
    clients_by_counselor: dict = defaultdict(set)
    per_client: dict = defaultdict(int)
    for cid, aid in sess_rows:
        sess_by_counselor[cid] += 1
        clients_by_counselor[cid].add(aid)
        per_client[(cid, aid)] += 1
    retained_by_counselor: dict = defaultdict(set)
    for (cid, aid), n in per_client.items():
        if n >= 2:
            retained_by_counselor[cid].add(aid)

    # نظرات منتشرشده (رضایت) — کل تاریخ، چون رضایت رفتار جاری را بازتاب می‌دهد
    rating_rows = db.execute(
        select(CounselorReview.counselor_id, func.avg(CounselorReview.rating),
               func.count())
        .where(CounselorReview.is_published.is_(True))
        .group_by(CounselorReview.counselor_id)
    ).all()
    rating_map = {r[0]: (float(r[1]), int(r[2])) for r in rating_rows if r[1] is not None}
    breakdown_rows = db.execute(
        select(CounselorReview.rating, func.count())
        .where(CounselorReview.is_published.is_(True))
        .group_by(CounselorReview.rating)
    ).all()
    rating_breakdown = {int(r): c for r, c in breakdown_rows}

    items = []
    for c in counselors:
        st = appt_stats.get(c.id, {})
        total = sum(st.values())
        done = st.get("done", 0)
        no_show = st.get("no_show", 0)
        cancelled = st.get("cancelled", 0)
        sessions = sess_by_counselor.get(c.id, 0)
        clients = len(clients_by_counselor.get(c.id, set()))
        avg_r, rc = rating_map.get(c.id, (None, 0))
        durs = dur_map.get(c.id, [])
        items.append({
            "counselor_id": str(c.id),
            "counselor_name": f"{c.first_name} {c.last_name}".strip(),
            "appointments_total": total,
            "appointments_done": done,
            "no_show": no_show,
            "cancelled": cancelled,
            "no_show_rate": round(100 * no_show / total, 1) if total else 0.0,
            "cancel_rate": round(100 * cancelled / total, 1) if total else 0.0,
            "sessions_count": sessions,
            "clients_count": clients,
            "avg_session_duration": round(sum(durs) / len(durs)) if durs else None,
            "retained_clients": len(retained_by_counselor.get(c.id, set())),
            "retention_rate": round(100 * len(retained_by_counselor.get(c.id, set())) / clients, 1) if clients else 0.0,
            "avg_rating": round(avg_r, 2) if avg_r else None,
            "review_count": rc,
        })
    items.sort(key=lambda x: (-x["sessions_count"], -(x["avg_rating"] or 0)))

    total_sessions = sum(x["sessions_count"] for x in items)
    total_reviews = sum(x["review_count"] for x in items)
    weighted_rating = (sum((x["avg_rating"] or 0) * x["review_count"] for x in items) / total_reviews
                       if total_reviews else None)
    return {
        "days": days,
        "items": items,
        "overall": {
            "sessions_total": total_sessions,
            "appointments_total": sum(x["appointments_total"] for x in items),
            "no_show_rate": round(100 * sum(x["no_show"] for x in items)
                                  / sum(x["appointments_total"] for x in items), 1)
            if sum(x["appointments_total"] for x in items) else 0.0,
            "avg_rating": round(weighted_rating, 2) if weighted_rating else None,
            "review_count": total_reviews,
            "rating_breakdown": rating_breakdown,
        },
    }
