# چک‌لیست تحویل و فعال‌سازی اقلام کارفرما — فاز ۱۰۰

**مرجع:** «سند اجرایی تکمیل، توسعه و تحویل سامانه مرکز مشاوره رز» نسخه ۱.۰ — آذر ۱۴۰۵
**تاریخ:** 2026-12-04 | **وضعیت کد:** تمام اقلام کد ۱۷ سند تحویل شد (موج ۵ — کامیت `156394d`)
**این سند برای کارفرماست:** هر بند دقیقاً می‌گوید «چه چیزی لازم است، کجا می‌رود، چطور وارسی می‌شود».

> تمام مقادیر زیر در فایل `C:\rosepsy\app\backend\.env` قرار می‌گیرند و پس از هر تغییر:
> `Restart-Service rosepsy-api` لازم است. متن‌ها را بدون گیومه در سمت راست `=` بنویسید.

---

## ۱) درگاه پرداخت واقعی (Zarinpal) — ماژول‌های ۷/۸

| | |
|---|---|
| از کارفرما | `merchant_id` پنل زرین‌پال (پرداخت‌های واقعی) |
| در .env | `ZARINPAL_MERCHANT_ID=xxxx` و `ZARINPAL_SANDBOX=false` |
| وارسی | یک سفارش آزمایشی کوچک ثبت و پرداخت شود؛ سپس در پنل: تطبیق گزارش درگاه با دورهٔ مالی (FIN-002) |
| یادآوری | تا وقتی merchant_id خالی باشد، سامانه روی درگاه sandbox/غیرفعال است — این رفتار عمدی و امن است |

## ۲) پنل پیامک واقعی — ماژول‌های ۴/۱۴

| | |
|---|---|
| از کارفرما | کلید API پنل پیامک + شمارهٔ خط ارسال |
| در .env | `SMS_ENABLED=true` ، `SMS_PROVIDER=kavenegar` یا `smsir` ، `SMS_API_KEY=xxxx` ، `SMS_SENDER=xxxx` |
| وارسی | ورود موبایل: پاسخ OTP دیگر نباید `dev_notice`/`dev_code` داشته باشد؛ ردیف صف `sms_outbox` «sent» شود |
| مهم عملیاتی | در عملیات `OTP_DEV_MODE=false` باشد (اکنون true است) |
| یادآوری | `sms_provider=log` یعنی فقط در لاگ ثبت می‌شود — پیامکی به مشتری نمی‌رود |

## ۳) موبایل ۴ مشاور بدون شماره (SEC-004) — ماژول ۱۵/۲

از کارفرما شمارهٔ واقعی این ۴ نفر:

```
0311476031 → فاطمه حاجی محمدی
0943165504 → غلامحسین عسگری
0055919405 → اعظم حیدری
2280808692 → فاطمه الله وردی
```

```powershell
Push-Location C:\rosepsy\app\backend
& "C:\rosepsy\runtime\venv\Scripts\python.exe" set_counselor_mobile.py --national-id 0311476031 --mobile 09XXXXXXXX --reset-password
& "C:\rosepsy\runtime\venv\Scripts\python.exe" set_counselor_mobile.py --national-id 0943165504 --mobile 09XXXXXXXX --reset-password
& "C:\rosepsy\runtime\venv\Scripts\python.exe" set_counselor_mobile.py --national-id 0055919405 --mobile 09XXXXXXXX --reset-password
& "C:\rosepsy\runtime\venv\Scripts\python.exe" set_counselor_mobile.py --national-id 2280808692 --mobile 09XXXXXXXX --reset-password
Pop-Location
```

وارسی: خروجی seed دیگر هشدار «بدون موبایل» ندارد؛ ورود OTP این ۴ نفر کار می‌کند.

## ۴) TLS (HTTPS) — ماژول ۱۵ (بخش باقی‌ماندهٔ SEC-002)

| | |
|---|---|
| از کارفرما | در پنل هاستینگ: قانون Allow برای **TCP 443 و 80 و 8080** |
| سپس روی سرور | `powershell -NoProfile -ExecutionPolicy Bypass -File deploy\windows\rosepsy-server-tls.ps1` |
| وارسی | باز کردن `https://rosedoctor.ir` و `/panel/` با قفل سبز؛ تست از موبایل با 4G |
| یادآوری | خطای `ERR_CONNECTION_TIMED_OUT` از موبایل یعنی پورت‌ها در فایروال هاستینگ بسته‌اند، نه مشکل سرور |

## ۵) ساخت APK موبایل (MOB-001) — ماژول ۱۴

کد اپ نسخهٔ **0.40.0** در مخزن کامل است (ورود OTP، رزرو، پرداخت، مرکز آزمون). برای ساخت:

```powershell
# یک‌بار: نصب Flutter SDK stable + Android SDK (flutter doctor باید سبز شود)
cd C:\rosepsy\app\mobile
flutter pub get
flutter build apk --release
# خروجی: build\app\outputs\flutter-apk\app-release.apk
```

وارسی: نصب روی یک گوشی؛ ورود با OTP، رزرو تا تأیید، پرداخت، اجرای یک آزمون منتشرشده.

## ۶) SSO با سامانهٔ برادر (INT-001) — ماژول ۱۷

سمت رز آماده است (توکن یک‌بارمصرف JWT HS256، ttl=300، مایگریشن 0070). از کارفرما برای هر سامانهٔ مقصد:

| سامانه | در .env |
|---|---|
| تکنورز | `SSO_OUTBOUND_TEKNURZ_BASE_URL=` و `SSO_OUTBOUND_TEKNURZ_SECRET=` |
| رز سنتر | `SSO_OUTBOUND_ROSE_CENTER_BASE_URL=` و `SSO_OUTBOUND_ROSE_CENTER_SECRET=` |
| حضور و غیاب | `SSO_OUTBOUND_ATTENDANCE_BASE_URL=` و `SSO_OUTBOUND_ATTENDANCE_SECRET=` |
| حسابداری | `SSO_OUTBOUND_ACCOUNTING_BASE_URL=` و `SSO_OUTBOUND_ACCOUNTING_SECRET=` |

وارسی: `GET /api/v1/integrations/sso/status` برای مدیر؛ launch آزمایشی از پنل.

## ۷) TEST-001 — تأیید علمی کلیدهای نمره‌گذاری

از کارفرما: یک متخصص (روان‌سنج/دکترای روان‌شناسی) کلیدهای ۱۶PF / MCMI-III / MMPI-370 / HEXACO را بازبینی و **تأییدیهٔ کتبی** (نام، امضا، تاریخ) بدهد. متن تأییدیه در `docs/specialist-confirmation.md` ثبت و وضعیت TEST-001 در تختهٔ کار «تأییدشده» می‌شود. نسخه‌بندی ابزار (TEST-002) آماده است؛ هر اصلاح کلید به‌صورت نسخهٔ جدید با ثبت منبع می‌رود.

## ۸) TEST-004 — فایل رسمی ابزارهای نفت پارس

از کارفرما: فایل رسمی/مجاز سؤالات و کلیدهای `minnesota-msq-19` و `osipow-osi-60` (این ابزارها حق نشر دارند و بدون منبع رسمی قابل نگارش نیستند). پس از رسیدن، با زیرساخت نسخه‌بندی TEST-002 به بانک آزمون اضافه می‌شود.

## ۹) امنیت مخزن

پس از پایان کار: **توکن GitHub را از پنل حساب rotate کنید** (توکن در چت و لاگ‌ها مانده است).

## ۱۰) تست صحنهٔ واقعی — ابزار آماده

برای ۳۶ قلم «آماده تست» تختهٔ کار، اسکریپت تست دود تحویل شد:

```powershell
Push-Location C:\rosepsy\app\backend
& "C:\rosepsy\runtime\venv\Scripts\python.exe" scripts\smoke_test_phase100.py --base http://127.0.0.1:8000 --username <admin> --password '<رمز>'
Pop-Location
```

خروجی: جدول `[OK]/[FAIL]/[SKIP]` به تفکیک شناسهٔ تختهٔ کار (≈۲۸ وارسی: سلامت، OTP، خروجی‌های Excel/PDF، مقایسهٔ فرم، SSO، گزارش‌ها، AI و…). `SKIP` یعنی آن وارسی به داده/دسترسی واقعی نیاز دارد (مثل OTP با پیامک واقعی). اجرای بعد از هر استقرار توصیه می‌شود.
