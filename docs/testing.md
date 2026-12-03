# راهنمای تست (docs/testing.md) — بخش سوم بند ۵ و بخش ششم سند اجرایی

## ۱) مجموعه‌تست‌های خودکار موجود

۵۲ فایل pytest در `backend/tests/` روی پایگاه دادهٔ ایزولهٔ `rosepsy_test`
(conftest: DROP/CREATE + alembic upgrade head — خودکار).

**اجرا با Docker (توصیه‌شده):**

```bash
docker compose run --rm api pytest -q
# مجموعهٔ مشخص:
docker compose run --rm api pytest tests/test_access_matrix.py tests/test_security.py -q
```

**اجرا روی سرور ویندوز:** اسکریپت استقرار وارسی‌های عملیاتی دارد؛ برای تست کامل pytest با Docker یا یک PostgreSQL محلی روی همان سرور.

| دامنه سند | تست مرجع |
|---|---|
| دسترسی نقش‌ها (سناریوی ۶ سند) | test_access_matrix.py، test_phase71_rbac.py، test_intake_access.py |
| امنیت | test_security.py |
| فایل و آپلود (ممانعت از NUL) | test_files.py، test_phase39_frontend_v2.py |
| مالی و ایدمپوتنسی | test_phase42_idempotency.py، test_phase50_bank.py |
| نوبت و نگهداری موقت | test_booking_holds.py |
| فرم‌ها و قواعد نسخه‌دار | test_form_rules_v24.py، test_multi_forms.py |
| فراخوان عمومی | test_phase89..94 |
| آزمون‌ها و گزارش | test_phase65_result_report.py |
| یکپارچگی SSO | test_phase72_sso_entry.py |

## ۲) سناریوهای پذیرش سند (بخش ششم) — وضعیت اجرا

| سناریو | پوشش خودکار | بخش عملیاتی باقی |
|---|---|---|
| ۱ — پذیرش و تشکیل پرونده | test_phase27..29، test_intake_access | اجرا روی دادهٔ واقعی + بررسی کاربر غیرمجاز در UI |
| ۲ — رزرو و برگزاری جلسه | test_booking_holds | یادآوری پیامکی و اتصال جلسه به پرونده در UI |
| ۳ — اجرای آزمون | test_phase65_result_report | تخصیص→اجرا→گزارش→تأیید متخصص با آزمون فاز ۹۸ (HEXACO/DASS-21) |
| ۴ — ایجاد و فروش دوره | test_phase50_bank (سفارش/پرداخت) | چرخهٔ کامل دوره با چندفایل (LMS-001) |
| ۵ — تسویه مشاور | settlements (سرویس) | سناریوی کامل با مدیر مالی |
| ۶ — کنترل دسترسی | test_access_matrix، test_phase71_rbac | تلاش دستی در UI موبایل/URL |
| ۷ — هوش مصنوعی | — | سناریوی دستی پس از فعال‌سازی AI-001 |

## ۳) استاندارد تست برای تغییرات جدید (الزام سند بند ۳)

- هر قابلیت جدید: Unit + Integration + API Test با پایگاه دادهٔ ایزوله.
- تغییر اسکیمای DB: مایگریشن alembic جدید + تست روی rosepsy_test.
- تغییر دسترسی: افزودن ردیف به test_access_matrix.
- تغییر مالی: تست ایدمپوتنسی Callback.
- ثبت نتیجه در گزارش دوره‌ای برنامه‌نویس (بخش نهم بند ۳ سند).

## ۴) تست بار (فاز هفت)

پوشهٔ `perf/` در مخزن برای سناریوهای بار نگه‌داری می‌شود؛ ظرفیت هدف هم‌زمان باید طبق تصمیم کارفرما (بند ۱۲ بخش دهم) تعیین و آزمایش شود.
