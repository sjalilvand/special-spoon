import json
from datetime import datetime, timedelta, timezone
from io import BytesIO
from uuid import uuid4

from PIL import Image
from sqlalchemy import select

from app.api.v1 import academy
from app.core.config import get_settings
from app.db.session import SessionLocal
from app.models.audit import AuditEvent
from app.services import av_scan
from conftest import bearer, login


def test_material_previews_release_permissions_replacement_and_scan(client, env, monkeypatch, tmp_path):
    settings = get_settings()
    monkeypatch.setattr(settings, "upload_dir", str(tmp_path))
    monkeypatch.setattr(settings, "academy_require_antivirus", False)
    monkeypatch.setattr(settings, "clamav_enabled", False)
    manager = bearer(login(client, "t_manager"))
    student = bearer(login(client, "t_appa"))
    other = bearer(login(client, "t_counsa"))
    date = datetime.now(timezone.utc)
    monkeypatch.setattr(academy, "_now", lambda: date)
    api = "/api/v1"
    result = client.post(f"{api}/courses", headers=manager, json={"slug": f"resource-{uuid4().hex}", "title": "منابع آموزشی"})
    assert result.status_code == 201, result.text
    course = result.json()["id"]
    client.patch(f"{api}/courses/{course}", headers=manager, json={"status": "published"})
    session = client.post(f"{api}/courses/{course}/sessions", headers=manager, json={
        "title": "جلسه نخست", "is_free": True,
    }).json()["id"]
    path = f"{api}/academy-admin/sessions/{session}/materials"

    def add(kind, *, preview=False, file=None, url=None, role=manager):
        return client.post(path, headers=role, data={"metadata": json.dumps({
            "title": kind, "material_type": kind, "status": "published",
            "is_preview": preview, "is_downloadable": file is not None, "external_url": url,
        })}, files={"file": file} if file else None)

    assert add("external_link", url="https://example.org", role=other).status_code == 403
    assert add("external_link", url="http://example.org").status_code == 422
    assert add("pdf", file=("bad.pdf", b"not a pdf")).status_code == 415
    pdf = add("pdf", file=("lesson.pdf", b"%PDF-1.6\nexample"))
    assert pdf.status_code == 201, pdf.text
    buffer = BytesIO()
    Image.new("RGB", (20, 20), "orange").save(buffer, "PNG")
    image = add("image", preview=True, file=("slide.png", buffer.getvalue()))
    assert image.status_code == 201, image.text
    link = add("external_link", preview=True, url="https://example.org/lesson")
    assert link.status_code == 201, link.text
    assert len(client.get(path, headers=manager).json()["items"]) == 3

    pdf_id = pdf.json()["id"]
    image_id = image.json()["id"]
    link_id = link.json()["id"]
    access = lambda item: f"{api}/academy/materials/{item}/access"
    assert client.get(access(pdf_id), headers=student).status_code == 403
    assert client.get(access(pdf_id)).status_code == 401
    assert client.get(access(uuid4()), headers=student).status_code == 404
    assert client.get(access(image_id), headers=student).status_code == 200
    assert client.get(access(link_id), headers=student).status_code == 200
    assert "external_url" not in client.get(access(link_id), headers=student).json()
    assert client.post(f"{api}/academy/materials/{link_id}/link", headers=student).json()["url"] == "https://example.org/lesson"

    assert client.post(f"{api}/academy/checkout", headers=student, json={"course_ids": [course]}).status_code == 200
    client.patch(f"{api}/courses/{course}/sessions/{session}", headers=manager, json={"release_after_days": 1})
    assert client.get(access(pdf_id), headers=student).status_code == 403
    date += timedelta(days=2)
    assert client.get(access(pdf_id), headers=student).status_code == 200
    assert client.patch(f"{api}/courses/{course}/sessions/{session}", headers=manager, json={"published": False}).status_code == 200
    assert client.get(access(pdf_id), headers=student).status_code == 404
    assert client.patch(f"{api}/courses/{course}/sessions/{session}", headers=manager, json={"published": True}).status_code == 200
    ticket = client.post(f"{api}/academy/materials/{pdf_id}/download-ticket", headers=student)
    assert ticket.status_code == 200, ticket.text
    url = ticket.json()["url"]
    downloaded = client.get(url, headers={"Range": "bytes=0-4"})
    assert downloaded.status_code == 206 and downloaded.content == b"%PDF-"
    replaced = client.post(f"{api}/academy-admin/materials/{pdf_id}/replace", headers=manager,
                           files={"file": ("fresh.pdf", b"%PDF-1.7\nfresh")})
    assert replaced.status_code == 201, replaced.text
    assert client.get(url).status_code == 404
    new_id = replaced.json()["id"]
    with SessionLocal() as db:
        event = db.scalar(select(AuditEvent).where(AuditEvent.action == "academy.material.replaced", AuditEvent.entity_id == new_id))
        assert event.detail["previous_material_id"] == pdf_id

    bad = add("pdf", file=("test.pdf", b"%PDF-1.6\n" + av_scan.EICAR_PREFIX))
    assert bad.status_code == 201, bad.text
    assert bad.json()["scan_status"] == "quarantined" and bad.json()["status"] == "draft"
    bad_id = bad.json()["id"]
    assert client.patch(f"{api}/academy-admin/materials/{bad_id}", headers=manager,
                        json={"status": "published"}).status_code == 409
    assert client.get(access(bad_id), headers=student).status_code == 403

    lessons = client.get(f"{api}/academy/me/courses/{course}", headers=student).json()["episodes"]
    assert new_id in {item["id"] for item in lessons[0]["materials"]}
    assert "storage_key" not in repr(lessons) and "storage_provider" not in repr(lessons)


def test_paid_material_access_is_activated_only_after_payment(client, env, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "environment", "test")
    monkeypatch.setattr(settings, "payment_gateway", "sandbox")
    manager = bearer(login(client, "t_manager"))
    student = bearer(login(client, "t_appa"))
    api = "/api/v1"
    course = client.post(f"{api}/courses", headers=manager, json={
        "title": "دوره پولی", "slug": f"paid-resource-{uuid4().hex}", "price_amount": 120000,
    }).json()["id"]
    client.patch(f"{api}/courses/{course}", headers=manager, json={"status": "published"})
    session = client.post(f"{api}/courses/{course}/sessions", headers=manager, json={"title": "جلسه درس"}).json()["id"]
    added = client.post(f"{api}/academy-admin/sessions/{session}/materials", headers=manager, data={"metadata": json.dumps({
        "title": "پیوند کلاس", "material_type": "external_link", "status": "published",
        "external_url": "https://example.org/class",
    })})
    assert added.status_code == 201, added.text
    material = added.json()["id"]
    access = f"{api}/academy/materials/{material}/access"
    order = client.post(f"{api}/academy/checkout", headers=student, json={"course_ids": [course]}).json()["order"]["id"]
    pay_url = f"{api}/academy/orders/{order}/pay"
    callback = f"{api}/payments/callback/sandbox"
    first = client.post(pay_url, headers=student).json()["authority"]
    client.get(callback, params={"authority": first, "status": "NOK"}, follow_redirects=False)
    assert client.get(access, headers=student).status_code == 403
    second = client.post(pay_url, headers=student).json()["authority"]
    assert first != second
    client.get(callback, params={"authority": second, "status": "OK"}, follow_redirects=False)
    assert client.get(access, headers=student).status_code == 200
