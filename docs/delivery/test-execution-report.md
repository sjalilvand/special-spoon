# گزارش اجرای آزمون‌ها (test execution report)

اجرای واقعی مجموعه‌تست‌های pytest روی کپی محلی مخزن با PostgreSQL 16.2 (pgserver) و Python 3.12.

| مورد | مقدار |
|---|---|
| کامیت مبنای بازبینی قبلی | `f5f8ea1` — [1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) |
| کامیت مبنای اجرای نخست (قبل از تغییرات این تحویل) | `1b7d6e5` |
| محیط اجرا | Linux sandbox؛ Python 3.12.16؛ PostgreSQL 16.2؛ بدون ClamAV/Redis/MinIO (fallback های fail-soft فعال) |
| متغیر محیطی | `DATABASE_URL=postgresql+psycopg://…@127.0.0.1:5433/postgres` |
| دستور اجرا | `DATABASE_URL=… python -m pytest tests/ -q` |

## ۱) اجرای مبنای ف5f8ea1 (پیش از تغییرات)

```
4 failed, 489 passed, 1 skipped in 105.74s
```

## ۲) اجرای پس از تغییرات این تحویل (فاز ۱۰۰)

```
4 failed, 500 passed, 1 skipped in 104.78s
```

- ۱۱ آزمون جدید `tests/test_phase100_session_files.py` همگی سبز (سری و کامل).
- چهار خطای شمارش‌شده **در کامیت مبنای f5f8ea1 هم وجود داشتند** (پیش‌موجود؛ بدون رابطه با تغییرات این تحویل) و در اجرای منفرد نیز بازتولید شدند:

| آزمون | nature | شرح |
|---|---|---|
| `test_phase27::test_notification_queues_email_then_disabled_without_smtp` | برندینگ | امضای ایمیل پس از برندینگ فاز ۹۳ «رز دکتر» است ولی تست امضای قدیمی «Rosepsy» را می‌خواهد — اصلاح تست/متن امضا لازم است |
| `test_phase33::test_org_receivables_access_control` | دسترسی | پذیرش/مشاور در گزارش مطالبات سازمان ۲۰۰ می‌گیرند ولی تست ۴۰۳ می‌خواهد — مغایرت رفتار ماتریس فاز ۷۴ با انتظار تست؛ نیازمند تعیین تکلیف امنیتی |
| `test_phase66_rose_map::test_public_clinics_map` | داده | تست به ۳۱ کلینیک seed شده نیاز دارد؛ در پایگاه‌دادهٔ خالی آزمون seed اجرا نمی‌شود |
| `test_phase66_rose_map::test_clinics_map_hides_mobile_and_rank_and_flags_bookable` | داده | همان مورد بالا |

## ۳) پوشش استنادشده در دفتر شواهد

مجموع فایل‌های تست: 52؛ مجموع توابع آزمون: 500. فهرست کامل نام آزمون‌ها در `docs/delivery/evidence-register.md` درج شده است.