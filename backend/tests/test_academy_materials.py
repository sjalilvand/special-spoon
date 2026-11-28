import json
import uuid

from app.core.config import get_settings
from app.services import payments
from conftest import bearer, login


def test_academy_material_exam_and_certificate(client, env, monkeypatch, tmp_path):
    monkeypatch.setattr(get_settings(), "upload_dir", str(tmp_path))
    manager = bearer(login(client, "t_manager"))
    instructor = bearer(login(client, "t_counsa"))
    student = bearer(login(client, "t_appa"))
    prefix = "/api/v1"
    slug = f"academy-{uuid.uuid4().hex[:12]}"
    result = client.post(f"{prefix}/courses", headers=manager, json={"slug": slug, "title": "دوره آموزشی"})
    assert result.status_code == 201, result.text
    course_id = result.json()["id"]
    result = client.patch(f"{prefix}/courses/{course_id}", headers=manager, json={
        "status": "published", "instructor_username": "t_counsa",
        "certificate_template": "مدرک ${holder} · ${title} <script> · ${number}",
    })
    assert result.status_code == 200, result.text
    result = client.post(f"{prefix}/courses/{course_id}/sessions", headers=manager, json={
        "title": "جلسه اول", "video_url": "https://media.example/private.mp4",
    })
    assert result.status_code == 201, result.text
    session_id = result.json()["id"]
    matching = client.get(f"{prefix}/academy/courses", params={"search": "دوره آموزشی", "course_ids": course_id})
    assert matching.status_code == 200, matching.text
    assert [item["id"] for item in matching.json()["items"]] == [course_id]
    result = client.get(f"{prefix}/public/courses/{slug}")
    assert "video_url" not in result.json()["sessions"][0]
    path = f"{prefix}/academy/sessions/{session_id}/materials"
    pdf = {"file": ("sample.pdf", b"%PDF-1.7\nexample", "application/pdf")}
    assert client.post(path, headers=student, files=pdf).status_code == 403
    material = client.post(path, headers=instructor, files=pdf, data={"download_access": "enrolled"})
    assert material.status_code == 201, material.text
    material_id = material.json()["id"]
    link = f"{prefix}/academy/materials/{material_id}/link?download=true"
    assert client.post(link, headers=student).status_code == 403
    assert client.post(f"{prefix}/academy/checkout", headers=student, json={"course_ids": [course_id]}).status_code == 200
    ticket = client.post(link, headers=student)
    assert ticket.status_code == 200, ticket.text
    url = ticket.json()["url"]
    assert "ticket=" not in url
    assert "httponly" in ticket.headers["set-cookie"].lower()
    file = client.get(url, headers={"Range": "bytes=0-3"})
    assert file.status_code == 206, file.text
    assert file.content == b"%PDF"
    assert file.headers["content-disposition"].startswith("attachment")
    assert client.patch(f"{prefix}/academy/materials/{material_id}", headers=instructor, json={
        "download_access": "staff",
    }).status_code == 200
    assert client.get(url).status_code == 403

    result = client.post(f"{prefix}/exams", headers=manager, json={
        "slug": f"exam-{slug}", "title": "آزمون آموزشی", "course_id": course_id,
    })
    assert result.status_code == 201, result.text
    exam_id = result.json()["id"]
    assert client.patch(f"{prefix}/exams/{exam_id}", headers=manager, json={"status": "published"}).status_code == 200
    start = f"{prefix}/academy/exams/{exam_id}/attempts"
    assert client.post(start, headers=student).status_code == 422
    questions = {"file": ("questions.json", json.dumps([
        {"prompt": "Test question", "options": ["A", "B"], "correct_index": 1},
    ]), "application/json")}
    import_path = f"{prefix}/academy/instructor/exams/{exam_id}/questions/import"
    assert client.post(import_path, headers=student, files=questions).status_code == 404
    result = client.post(import_path, headers=instructor, files=questions)
    assert result.status_code == 201, result.text
    attempt = client.post(start, headers=student)
    assert attempt.status_code == 201, attempt.text
    assert "correct_index" not in attempt.json()["questions"][0]
    assert client.post(import_path, headers=instructor, files=questions).status_code == 409
    attempt_id = attempt.json()["attempt"]["id"]
    result = client.post(f"{prefix}/academy/exams/attempts/{attempt_id}/submit", headers=student, json={"answers": [1]})
    assert result.status_code == 200, result.text
    certificate_id = result.json()["certificate"]["id"]
    path = f"{prefix}/academy/certificates/{certificate_id}/print"
    assert client.get(path, headers=instructor).status_code == 404
    document = client.get(path, headers=student)
    assert document.status_code == 200, document.text
    assert "مدرک t_appa" in document.text
    assert "&lt;script&gt;" in document.text


def test_academy_zarinpal_uses_rials_and_official_callback_parameters(client, env, monkeypatch):
    config = get_settings()
    monkeypatch.setattr(config, "payment_gateway", "zarinpal")
    monkeypatch.setattr(config, "zarinpal_merchant_id", "test-merchant")
    authority = f"A{uuid.uuid4().hex}"
    calls = []

    def gateway(url, payload):
        calls.append((url, payload))
        if url.endswith("/request.json"):
            return {"data": {"code": 100, "authority": authority}}
        return {"data": {"code": 100, "ref_id": 1900}}

    monkeypatch.setattr(payments, "_http_post_json", gateway)
    manager = bearer(login(client, "t_manager"))
    student = bearer(login(client, "t_appa"))
    course = client.post("/api/v1/courses", headers=manager, json={
        "slug": f"paid-{uuid.uuid4().hex[:12]}", "title": "دوره پولی", "price_amount": 125001,
    }).json()
    client.patch(f"/api/v1/courses/{course['id']}", headers=manager, json={"status": "published"})
    result = client.post("/api/v1/academy/checkout", headers=student, json={"course_ids": [course["id"]]})
    assert result.status_code == 200, result.text
    order_id = result.json()["order"]["id"]
    pay_path = f"/api/v1/academy/orders/{order_id}/pay"
    for _ in range(2):
        result = client.post(pay_path, headers=student)
        assert result.status_code == 200, result.text
        assert result.json()["authority"] == authority
    assert len(calls) == 1
    assert calls[0][1]["amount"] == 125001
    assert calls[0][1]["currency"] == "IRR"
    for _ in range(2):
        result = client.get("/api/v1/payments/callback/zarinpal", params={
            "Authority": authority, "Status": "OK",
        }, follow_redirects=False)
        assert result.status_code == 303
        assert f"/academy/pay/result?state=success&order={order_id}" in result.headers["location"]
    assert len(calls) == 2
    assert calls[1][1]["amount"] == 125001
    result = client.get(f"/api/v1/academy/me/courses/{course['id']}", headers=student)
    assert result.json()["enrollment_status"] == "active"
