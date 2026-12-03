# تاریخچه نسخه‌ها (docs/release-notes.md)

نمایش خلاصه؛ شرح کامل هر فاز در پیام‌های commit مربوطه.

## فاز ۱۰۰ — موج دوم تکمیل سند اجرایی (BOOK/FIN/CHAT/REP/FORM)
- BOOK-002: پیامک یادآوری نوبت — ردیف‌های idempotent (نوبت×فاصلهٔ ساعت، مایگریشن 0062) در پنجرهٔ ``APPOINTMENT_REMINDER_HOURS_BEFORE`` (پیش‌فرض ۲۴) + صف پیامک موجود B28 (purpose=appointment_reminder) + حلقهٔ زمان‌بندی پس‌زمینه در lifespan (``APPOINTMENT_REMINDER_INTERVAL_SECONDS``، 0=خاموش) + ``POST /appointments/reminders/process`` و ``GET /appointments/reminders`` — بدون موبایل مراجع → skipped با دلیل (ماژول ۴).
- FIN-002: دورهٔ مالی قابل بستن — ``POST/GET /finance-periods`` (بازهٔ غیرهمپوشان، شماره FP-<سال شمسی>)، ورود گزارش درگاه ``POST /finance-periods/{id}/statement`` (JSON ردیف‌های authority/amount) و تطبیق matched/amount_mismatch/unmatched، بستن ``POST .../close`` (مغایرت باز فقط با force+ثبت دلیل؛ پس از بستن فقط-خواندنی) + snapshot جمع‌ها از payments/refunds (مایگریشن 0063، ماژول ۸).
- CHAT-001: مدیریت پشتیبانی — ``GET /tickets/queue`` (اولویت+انتظار)، تخصیص مسئول ``POST /tickets/{id}/assign``، بازگشایی ``POST /tickets/{id}/reopen`` (فقط از closed؛ مالک/کارکنان) و ``GET /reports/ticket-metrics`` (زمان اولین پاسخ/حل + میانگین‌ها) (مایگریشن 0065 — assignee، ماژول ۹).
- CHAT-002: سیاست نگهداری پیام — ``CHAT_RETENTION_DAYS``/``CHAT_VOICE_RETENTION_DAYS`` (۰=همیشگی) + ``GET /chat/retention/policy`` و ``POST /chat/retention/process`` (dry_run، سقف limit، صوت با سیاست مستقل)؛ شمارنده‌ها در Audit، محتوا هرگز (ماژول ۹).
- REP-001: ``GET /reports/consistency`` — تطبیق گزارش با دادهٔ اصلی: پرداخت موفق↔اسناد حسابداری، سفارش پرداخت‌شده↔فاکتور (شمارش/مبلغ)، نوبت انجام‌شده↔جلسه (اطلاعی) با delta و وضعیت ok/mismatch (ماژول ۱۲).
- FORM-003: امضای دیجیتال پاسخ فرم — جدول ``form_response_signatures`` (مایگریشن 0064): ``POST /form-templates/admin/responses/{id}/sign`` (SHA-256 محتوای قیدشده + امضاکننده؛ یک امضا برای هر پاسخ) و ``GET .../verify`` — تغییر answers پس از امضا → نامعتبر با دلیل. گواه دست‌نخوردگی رمزنگاشتی است، نه امضای مُهر قانونی (ماژول ۵).
- تست: ``tests/test_phase100_wave2.py`` (۱۴ تست)؛ کل مجموعه‌تست **۵۲۵ پاس / ۱ اسکیپ**.
- پیکربندی جدید (.env — اختیاری، پیش‌فرض امن): ``APPOINTMENT_REMINDER_ENABLED``، ``APPOINTMENT_REMINDER_HOURS_BEFORE``، ``APPOINTMENT_REMINDER_INTERVAL_SECONDS``، ``CHAT_RETENTION_DAYS``، ``CHAT_VOICE_RETENTION_DAYS``؛ برای ارسال واقعی پیامک همان B28: ``SMS_ENABLED=true`` + ``SMS_PROVIDER``/``SMS_API_KEY``.
- شاخهٔ کاری: ``feat/phase100-wave2`` → ادغام در ``feat/academy-session-materials``.

## فاز ۱۰۰ — موج اول تکمیل سند اجرایی (COUN/BOOK/PROC/BRANCH/FORM)
- COUN-001: ستون `counselors.contract_end_date` (مایگریشن 0060) + `GET /counselors/expiring-credentials?days=90` + وضعیت `license_state`/`contract_state` در خروجی API مشاوران (هشدار انقضای مجوز/قرارداد، ماژول ۲).
- COUN-002: `GET /counselors/export.xlsx` با فیلتر جست‌وجو/تخصص/شعبه/وضعیت + ثبت رخداد خروجی در Audit Log (ماژول ۲).
- BOOK-003: `GET /appointments/reports/counselor-utilization` — آمار نوبت‌ها، نرخ لغو/عدم حضور و ساعت ارائهٔ خدمت به تفکیک مشاور در بازهٔ زمانی (ماژول ۴).
- PROC-001: ستون `process_instances.due_at` + اندیس (مایگریشن 0061) + `PATCH /process-instances/{id}/due-at` + `GET /processes/overdue` با `days_overdue` و `is_overdue` (ماژول ۱۶).
- BRANCH-001: `GET /branches/{id}/performance` (عملکرد مستقل شعبه) + `GET /contracts/expiring` (هشدار انقضای قرارداد سازمانی، ماژول ۱۱).
- FORM-002: کتابخانهٔ ۱۳ فرم استاندارد رز (`app/services/standard_forms.py` + `seed_standard_forms.py` idempotent؛ گام خودکار در rosepsy-server-native.ps1) — ماژول ۵.
- تست: `tests/test_phase100_wave1.py` (۱۰ تست)؛ کل مجموعه‌تست ۵۱۱ پاس / ۱ اسکیپ.
- شاخهٔ کاری: `feat/phase100-wave1` → ادغام در `feat/academy-session-materials`.

## فاز ۹۸ — بازسازی رسمی بانک آزمون‌ها (کامیت c8e2a4b4..e8bf19e)
- بازسازی ۱۶PF / MCMI-III / MMPI-370 از PDF منبع با کلیدهای «امید مهر» + آزمون جدید HEXACO-PI-R (۱۰۰ گویه).
- آیکون اختصاصی هر آزمون (ماژول PsychTestIcons) + تصاویر گویه‌های ریون (cpm/rspm).
- scales.json بازنویسی (+۴,۸۸۹ خط): مقیاس سلسله‌مراتبی عامل→وجه با تفسیر فارسی و راهنمای اقدام.
- اصلاح مسیر assetهای پنل (`--base=/panel/`)؛ اسکریپت یک‌مرحله‌ای استقرار (rosepsy-server-native.ps1).
- خروجی استقرار: ۴۱ آزمون در کاتالوگ عمومی شامل hexaco-pi-r-100.

## فاز ۹۷ — برندینگ کلینیک فراخوان + ریشه‌یابی خطای ۵۰۰ (46cde74)
- حذف بایت NUL پاسخ ClamAV در منبع (services/av_scan.py) — رفع قطعی DataError psycopg.
- سقف ۵۰۰KB هر فایل + برچسب‌های کلینیک/مرکز مشاوره در متای فراخوان.
- تکمیل بازطراحی فراخوان همکاری روی سایت.

## فاز ۹۵ — سخت‌سازی ارسال فراخوان (ebfc30b)
- ذخیرهٔ مرحله‌به‌مرحله با لاگ، کلاس استثنا در 500، CORS جایگزین، تلاش مجدد فرم عمومی، اسکریپت عیب‌یابی.

## فاز ۹۳..۹۴ — فراخوان و برندینگ
- کنترل زندهٔ کد ملی، بازهٔ سن ۱۸–۸۰، منع کد ملی تکراری؛ جدول ثبت‌نام‌شدگان؛ هم‌راستایی rosedoctor.ir.

## فاز ۸۹..۹۲ — پایدارسازی فرم عمومی و پنل
- نشست فرم یک‌ساعته، پیام‌های خطای فارسی روی برچسب فیلد، پایدارسازی‌های پنل.

## فاز ۶۸..۸۸ — توسعهٔ پنل و ماژول‌ها (خلاصه)
- RBAC کامل (۷۱)، SSO ورود (۷۲)، نقشهٔ رز (۶۶)، گزارش نتیجهٔ آزمون (۶۵)، ورود مشاوران از Excel (۶۴)،
  فرایندها/کارتابل (۴۹)، بانک/کیف پول/تخفیف (۵۰)، ایدمپوتنسی (۴۲)، دستیار (فاز ۵۳ به بعد)،
  محتوای سایت، چت عمومی، برنامه‌های سازمانی، مایگریشن‌های فراخوان تا ۰۰۵۵.

## فازهای پایه (۹..۴۸)
- هستهٔ احراز هویت/نقش، پرونده، جلسه، فرم نسخه‌دار (۲۴)، فایل امن و ClamAV واقعی (۲۵/۲۷)،
  سفارش/پرداخت/فاکتور (۲۹)، شعب و خدمات (۲۹)، کیف پول/تخفیف (۳۰)، آموزش، DPO و حاکمیت داده.
