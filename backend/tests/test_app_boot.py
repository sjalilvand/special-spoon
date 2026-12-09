"""فاز ۱۱۹ — تست boot اپلیکیشن.

بازدارندهٔ خطای فاز ۱۱۸: helper تابعی بین دکوراتور مسیر و تابع endpoint
جای‌گذاری شده بود و FastAPI هنگام import با FastAPIError کرش می‌کرد
(سرویس rosepsy-api روی سرور Stopped شد). این تست تضمین می‌کند:
۱) کل app بدون خطا import شود (رجیستر همهٔ مسیرها با امضای درست)
۲) endpoint مسیر POST /appointments همان create_appointment باشد
"""
from app.main import app


def test_app_imports_and_appointments_route_maps_to_create_appointment():
    hit = None
    for r in app.routes:
        if "POST" in getattr(r, "methods", set()) and str(r.path).endswith("/appointments"):
            hit = getattr(r, "endpoint", None)
            break
    assert hit is not None, "POST /appointments رجیستر نشده است"
    assert hit.__name__ == "create_appointment", (
        f"endpoint مسیر POST /appointments باید create_appointment باشد، نه {hit.__name__}"
    )
