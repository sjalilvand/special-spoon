"""فاز ۱۲۵ — موتور رفتارشناسی متقاضیان، داشبورد تحلیلی و ارزیابی مشاوره‌ها."""
import uuid
from datetime import datetime, timedelta, timezone

from conftest import bearer, login
from test_phase124d import _mk_counselor

from app.models.appointment import Appointment, Session as SessionRecord
from app.models.consultation import ConsultationRequest
from app.models.people import Applicant
from app.models.reviews import CounselorReview

API = "/api/v1"


def _staff(client):
    return bearer(login(client, "t_manager"))


def _mk_risky_applicant(db, suffix: str = "B"):
    """متقاضی پرریسک: پذیرش پذیرفته‌شده بدون پرونده، بی‌فعال، با غیبت مکرر."""
    now = datetime.now(timezone.utc)
    b = Applicant(external_id=f"T-EXT-125{suffix}", employee_code=f"9125{suffix}",
                  national_id=f"125000000{suffix}", first_name="بهنام", last_name=f"ریسکو{suffix}",
                  status="active", record_source="manual",
                  created_at=now - timedelta(days=120))
    db.add(b)
    db.flush()
    db.add(ConsultationRequest(full_name=f"بهنام ریسکو{suffix}", mobile="09120000001",
                               topic="مشاوره فردی", status="accepted", applicant_id=b.id,
                               created_at=now - timedelta(days=100)))
    return b


def test_dashboard_shapes_and_funnel(client, env):
    r = client.get(f"{API}/analytics/behavior-dashboard?days=90", headers=_staff(client))
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["kpis"]["applicants_total"] >= 1
    assert d["funnel"]["applicants"] >= 1 and d["funnel"]["with_case"] >= 1
    assert 0 <= d["funnel"]["case_rate"] <= 100
    assert len(d["segments"]) == 4
    assert {s["segment"] for s in d["segments"]} == {"high", "active", "low", "risk"}
    assert len(d["weekday_pattern"]) == 7 and len(d["hour_pattern"]) == 24
    assert {"applicants", "cases", "sessions", "attempts"} <= set(d["trends"])
    assert isinstance(d["top_risk"], list)
    assert d["kpis"]["no_show_rate"] >= 0 and d["kpis"]["cancel_rate"] >= 0


def test_behavior_rows_scoring_segments_and_flags(client, env):
    db = env["db"]
    risky = _mk_risky_applicant(db)
    db.commit()
    r = client.get(f"{API}/analytics/applicants-behavior?page_size=50", headers=_staff(client))
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["total"] >= 2 and len(out["items"]) >= 2
    rows = {x["id"]: x for x in out["items"]}
    assert str(risky.id) in rows
    b = rows[str(risky.id)]
    assert b["segment"] == "risk", "پذیرفته‌شدهٔ بی‌پرونده و بی‌فعال → در خطر ریزش"
    assert b["days_idle"] >= 100
    assert any("بدون پرونده" in f for f in b["risk_flags"])
    a = rows[str(env["applicant_a"].id)]
    # متقاضی الف: پرونده فعال + نوبت تازه (بدون جلسه) → کم‌تحرک با پرچم «بدون جلسه»
    assert a["cases_count"] == 1 and a["appointments_total"] >= 1
    assert a["segment"] in ("low", "active")
    assert any("بدون جلسه" in f for f in a["risk_flags"])
    # مرتب‌سازی: ریسکی‌ترین اول
    scores = [x["engagement_score"] for x in out["items"]]
    assert scores == sorted(scores)


def test_behavior_rows_search_and_segment_filter(client, env):
    db = env["db"]
    _mk_risky_applicant(db, suffix="C")
    db.commit()
    r = client.get(f"{API}/analytics/applicants-behavior?segment=risk", headers=_staff(client))
    out = r.json()
    assert out["total"] >= 1
    assert all(x["segment"] == "risk" for x in out["items"])
    r2 = client.get(f"{API}/analytics/applicants-behavior?search=ریسکوC", headers=_staff(client))
    out2 = r2.json()
    assert out2["total"] == 1 and out2["items"][0]["full_name"] == "بهنام ریسکوC"


def test_profile_timeline_and_patterns(client, env):
    h = _staff(client)
    aid = env["applicant_a"].id
    r = client.get(f"{API}/analytics/applicants/{aid}/behavior", headers=h)
    assert r.status_code == 200, r.text
    p = r.json()
    types = {e["type"] for e in p["timeline"]}
    assert "case" in types and "appointment" in types
    assert len(p["hour_pattern"]) == 24 and len(p["weekday_pattern"]) == 7
    assert 0 <= p["engagement_score"] <= 100
    missing = client.get(f"{API}/analytics/applicants/{uuid.uuid4()}/behavior", headers=h)
    assert missing.status_code == 404


def test_counseling_evaluation_aggregates(client, env):
    """ارزیابی مشاوره‌ها با موجودیت‌های اختصاصی (بدون آلودگی مشاوران مشترک fixture)."""
    from app.models.case import Case
    from app.models.user import Role, User

    db = env["db"]
    now = datetime.now(timezone.utc)
    uc = User(username="t_eval_counselor", display_name="مشاور ارزیابی",
              status="active")
    uc.password_hash = "x" * 60
    uc.roles.append(db.get(Role, "COUNSELOR"))
    db.add(uc)
    db.flush()
    cA, _cu = _mk_counselor(db, nid="1250000031", source="excel", verified=True)
    cA.user_id = uc.id
    ap = Applicant(external_id="T-EXT-125E", employee_code="9125E",
                   national_id="1250000032", first_name="پروین", last_name="ارزیابی",
                   status="active", record_source="manual")
    db.add(ap)
    db.flush()
    case = Case(case_number="RS-TEST-125-EVAL", applicant_id=ap.id,
                acceptance_date=now.date(), primary_counselor_id=cA.id,
                status="active", version=1)
    db.add(case)
    db.flush()
    # نوبت انجام‌شده + نوبت غیبت در بازه
    db.add(Appointment(case_id=case.id, counselor_id=cA.id, scheduled_at=now - timedelta(days=2),
                       status="done", duration_minutes=45))
    db.add(Appointment(case_id=case.id, counselor_id=cA.id, scheduled_at=now - timedelta(days=5),
                        status="no_show"))
    # دو جلسهٔ واقعی برای همان متقاضی → نگه‌داشت ۱۰۰٪
    db.add(SessionRecord(case_id=case.id, counselor_id=cA.id, occurred_at=now - timedelta(days=2),
                         session_number=1))
    db.add(SessionRecord(case_id=case.id, counselor_id=cA.id, occurred_at=now - timedelta(days=1),
                         session_number=2))
    # نظرات منتشرشده: ۵ و ۴ → میانگین ۴.۵
    db.add(CounselorReview(counselor_id=cA.id, rating=5, comment="عالی"))
    db.add(CounselorReview(counselor_id=cA.id, rating=4))
    db.commit()

    r = client.get(f"{API}/analytics/counseling-evaluation?days=90", headers=_staff(client))
    assert r.status_code == 200, r.text
    d = r.json()
    row = next(x for x in d["items"] if x["counselor_id"] == str(cA.id))
    assert row["sessions_count"] == 2
    assert row["retained_clients"] == 1 and row["retention_rate"] == 100.0
    assert row["appointments_done"] == 1 and row["no_show"] == 1
    assert row["avg_rating"] == 4.5 and row["review_count"] == 2
    assert row["avg_session_duration"] == 45
    assert row["no_show_rate"] == 50.0
    assert d["overall"]["sessions_total"] >= 2
    assert d["overall"]["rating_breakdown"].get("5") >= 1


def test_analytics_requires_staff_role(client, env):
    h = bearer(login(client, "t_appa"))  # متقاضی — نباید تحلیل رفتار ببیند
    for path in ("/analytics/behavior-dashboard", "/analytics/applicants-behavior",
                 f"/analytics/applicants/{env['applicant_a'].id}/behavior",
                 "/analytics/counseling-evaluation"):
        assert client.get(f"{API}{path}", headers=h).status_code == 403, path
    assert client.get(f"{API}/analytics/behavior-dashboard").status_code == 401


def test_menu_matrix_registers_new_menus(client, env):
    """فاز ۱۲۵ — اصلاح «منو ظاهر نشد»: ناوبری پنل فقط کلیدهای موجود در ماتریس
    منو را نشان می‌دهد؛ پس کلیدهای جدید باید در menu_permissions کاربران مجاز
    (و کاتالوگ صفحهٔ «نقش‌ها و دسترسی‌ها») ثبت باشند."""
    # مدیر سازمان: منوها باید در menu_permissions ظاهر شوند تا ناوبری نشانشان دهد
    # (رفتارشناسی read: پروفایل رکوردی؛ ارزیابی مشاوره‌ها view: فقط تجمیعی)
    h = bearer(login(client, "t_manager"))
    me = client.get(f"{API}/auth/me", headers=h).json()
    assert me["menu_permissions"].get("behavior-analytics") == "read"
    assert me["menu_permissions"].get("counseling-evaluation") == "view"
    # متقاضی: بدون ردیف ماتریس → منو پنهان (و API از قبل ۴۰۳ دارد)
    ha = bearer(login(client, "t_appa"))
    me_a = client.get(f"{API}/auth/me", headers=ha).json()
    assert "behavior-analytics" not in me_a["menu_permissions"]
    assert "counseling-evaluation" not in me_a["menu_permissions"]
    # مدیر سامانه: ماتریس کامل — شامل کلیدهای جدید
    hs = bearer(login(client, "t_admin"))
    me_s = client.get(f"{API}/auth/me", headers=hs).json()
    assert me_s["menu_permissions"].get("behavior-analytics") == "edit"
    # کاتالوگ صفحهٔ «نقش‌ها و دسترسی‌ها» هر دو منو را دارد تا قابل واگذاری باشند
    catalog = client.get(f"{API}/rbac/menu-catalog", headers=hs).json()
    keys = {i["key"] for g in catalog["groups"] for i in g["items"]}
    assert {"behavior-analytics", "counseling-evaluation"} <= keys
    # ماتریس ذخیره‌شدهٔ سرپرست فنی هم شامل کلیدهاست (رفتارشناسی: read)
    hr = bearer(login(client, "t_super"))
    me_r = client.get(f"{API}/auth/me", headers=hr).json()
    assert me_r["menu_permissions"].get("behavior-analytics") == "read"
