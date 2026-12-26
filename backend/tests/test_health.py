from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_root() -> None:
    response = client.get("/")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_health() -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_health_reports_db_dialect() -> None:
    """فاز ۱۳۸ — health باید موتور واقعی بانک را بگوید (حادثهٔ سرویس-on-sqlite).

    آزمون‌ها با DATABASE_URL آزمایشی (PostgreSQL طبق conftest) اجرا می‌شوند؛
    اسکریپت وارسی سرور با همین فیلد می‌فهمد سرویس روی sqlite افتاده یا نه.
    """
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    body = response.json()
    assert body["db_dialect"] == "postgresql"
