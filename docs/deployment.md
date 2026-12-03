# راهنمای استقرار (docs/deployment.md) — RoseDoctor / Special Spoon

دو مسیر استقرار پشتیبانی می‌شود: **Docker Compose** (توسعه/آزمون) و **Windows-native** (عملیاتی فعلی rosedoctor.ir).

## ۱) مسیر Docker (سند پایهٔ مخزن)

```bash
cp .env.example .env   # POSTGRES_PASSWORD و AUTH_SECRET_KEY تصادفی
docker compose build
docker compose up -d db
docker compose run --rm migrate
docker compose up -d
docker compose run --rm api python create_admin.py
# وب: http://localhost:8080  |  مستندات API: /api/v1/docs
```

پیش از دادهٔ واقعی: `ENVIRONMENT=production` + فعال‌سازی HTTPS.
توسعه: `compose.dev.yml` + `npm run dev` (پورت 5173، پروکسی /api به 8000).

## ۲) مسیر Windows-native (سرور عملیاتی فعلی)

**چیدمان:** `C:\rosepsy\app` (کد)، `runtime\venv` (Python 3.12)، `etc` (Caddyfile، .env)، `data\uploads`، `logs\<service>`، `backups`، `deploy\windows`.

**سرویس‌ها:** rosepsy-api (uvicorn روی 127.0.0.1:8000)، rosepsy-caddy (80/8080)، rosepsy-pg (5432)، rosepsy-clamd (3310)، rosepsy-freshclam، Redis (6379 — نیازمند ثبت مجدد سرویس).

**اسکریپت یک‌مرحله‌ای** (`deploy/windows/rosepsy-server-native.ps1`):

| مود | کار |
|---|---|
| `upgrade` | git pull + pip + ساخت site و panel (`--base=/panel/`) + مایگریشن + وارسی اسکیما + seed مقیاس‌ها + seed کلینیک/مشاوران + ری‌استارت + وارسی سلامت |
| `psychseed` | seed بانک آزمون‌ها (seed_psych_tests → seed_psych_scales) + seed سازمانی — به همین ترتیب؛ اجرای جداگانه از upgrade برای جلوگیری از هشدار ترتیب وابستگی |
| `status` | وضعیت سرویس‌ها و پورت‌ها + health |
| `doctor` | عیب‌یابی تفصیلی |

**مراحل به‌روزرسانی از مخزن:**

```powershell
Set-ExecutionPolicy -Scope Process Bypass -Force
C:\rosepsy\app\deploy\rosepsy-server-native.ps1 upgrade   # هر تغییر عمومی
C:\rosepsy\app\deploy\rosepsy-server-native.ps1 psychseed # فقط وقتی psych_seed تغییر کرده
```

- فایل‌های untracked مانند `.env` دست‌نخورده می‌مانند.
- تغییر صرفاً مستندات/docs به rebuild نیازی ندارد؛ فقط sync کافی است.

## ۳) TLS

1. در پنل شرکت هاستینگ: قانون Allow برای TCP 443 و 80 (و 8080 برای مسیر جایگزین موبایل).
2. اجرای `deploy\windows\rosepsy-server-tls.ps1`.
3. وارسی: `https://rosedoctor.ir/api/v1/health` باید 200 برگرداند.

## ۴) پشتیبان‌گیری و بازیابی

- پشتیبان خودکار روزانه 02:30، نگهداری ۱۴ نسخه در `C:\rosepsy\backups`.
- **بازیابی (باید عملاً تست شود — SEC-002):**
  1. توقف rosepsy-api؛ 2. بازگردانی پایگاه داده از dump؛ 3. بازگردانی `data\uploads`؛ 4. اجرای alembic upgrade head؛ 5. راه‌اندازی و وارسی health + شمارش ردیف جدول‌های کلیدی (users، cases، orders).

## ۵) عیب‌یابی‌های شناخته‌شده

| نشانه | علت | راه‌حل |
|---|---|---|
| 500 در آپلود/ثبت فرم با «psycopg DataError NUL» | پاسخ clamd با بایت NUL | در فاز ۹۷ در منبع رفع شد (av_scan.py حذف \x00)؛ نسخهٔ سرور را همگام کنید |
| صفحهٔ سفید /panel | base اشتباه assetها | build با `--base=/panel/` (فاز ۹۸) |
| ERR_CONNECTION_TIMED_OUT موبایل | فایروال هاستینگ | Allow TCP 80/443/8080 در پنل هاستینگ |
| شکست seed مقیاس‌ها با «ابزار یافت نشد» | ترتیب اجرای seed | ابتدا `psychseed` (آزمون‌ها سپس مقیاس‌ها) |

## ۶) لاگ‌ها

`C:\rosepsy\logs\<service-name>\` — err/out جدا. ردگیری خطاها با شناسهٔ فاز در پیام لاگ (مانند «فاز ۹۷: حذف بایت NUL»).
