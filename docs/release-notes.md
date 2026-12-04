# تاریخچه نسخه‌ها (docs/release-notes.md)

نمایش خلاصه؛ شرح کامل هر فاز در پیام‌های commit مربوطه.

## فاز ۱۰۰ — موج پنجم تکمیل سند اجرایی (REP-002 / AI-003 / FORM-004 — موج پایانی کد)
- REP-002: خروجی Excel/PDF همهٔ گزارش‌های مدیریتی (ماژول ۱۲) — ``GET /reports/query/export.xlsx`` (گزارش‌ساز) + ``GET /reports/summary/export.xlsx`` و ``GET /reports/summary/export.pdf`` (گزارش مدیریتی فارسی RTL با فونت Vazirmatn — الگوی certificate_pdf) + ``GET /reports/admin-dashboard/export.xlsx`` (داشبورد مدیر)؛ CSV قبلی دست‌نخورده ماند؛ هر خروجی در Audit با رخداد ``report.exported`` ثبت می‌شود؛ سرویس جدید ``app/services/report_export.py`` (openpyxl + reportlab + arabic_reshaper + python-bidi).
- AI-003: نسخه‌بندی Prompt + ارزیابی پاسخ دستیار (ماژول ۱۰) — جدول‌های ``ai_prompt_versions`` و ``ai_response_feedback`` و ستون ``ai_usage_logs.prompt_version_id`` (مایگریشن 0071)؛ نسخهٔ ۱ پیش‌فرض در نخستین مصرف به‌صورت idempotent ساخته می‌شود؛ ``GET/POST /ai/admin/prompts`` + ``POST /ai/admin/prompts/{id}/activate`` (غیرفعال‌سازی بقیهٔ نسخه‌های همان کلید — بازگشت‌پذیر) + ``POST /ai/feedback`` (امتیاز ۱..۵ + یادداشت، فقط صاحب تعامل یا مدیر) + ``GET /ai/admin/feedback`` (میانگین/توزیع/روند روزانه/آخرین یادداشت‌ها)؛ هر تعامل chat/agent به نسخهٔ فعال Prompt پیوند می‌خورد؛ Audit: ``ai.prompt_created/activated`` و ``ai.feedback_recorded``.
- FORM-004: مقایسهٔ نتایج فرم در طول زمان (ماژول ۵) — ``GET /cases/{id}/assessments/compare``: ارسال‌های نهایی‌شده/تأییدشدهٔ هر فرم به ترتیب زمان + فیلدهای عددی مشترک دو ارسال متوالی با دلتا و جهت (up/down/flat) + شمار پاسخ‌ها؛ همان کنترل دسترسی بالینی (مشاور تخصیص‌یافته/ناظر فنی) و Audit ``assessment.compare_viewed``.
- SEC-004 پشتیبانی: اسکریپت ``set_counselor_mobile.py`` — ثبت/نرمال‌سازی موبایل مشاور (با --national-id یا --username) + بازنشانی رمز تصادفی قوی/مشخص با ابطال نشست‌ها (برای ۴ مشاور بدون شمارهٔ هشدار seed).
- تست‌ها: ``test_phase100_wave5.py`` (۶ تست) — مجموعهٔ کامل **۵۳۹ پاس، ۱ skip**؛ مایگریشن جدید: ``0071_ai_prompts_feedback``.
- شاخهٔ کاری: ``feat/phase100-wave5``.

## فاز ۱۰۰ — موج چهارم تکمیل سند اجرایی (MOB-001 — اپ موبایل)
- ورود پیامکی (MOB-001): ``LoginScreen`` دو حالته — رمز عبور یا کد یک‌بارمصرف (``/auth/otp/request`` + ``/auth/otp/verify`` با ``purpose=login``)؛ حساب‌های متصل به موبایل (از جمله حساب خودکار رزرو فاز ۶۹) بدون رمز وارد می‌شوند (ماژول ۱۴).
- رزرو کامل نوبت در اپ: جریان ۴گامی ``BookingFlowScreen`` — خدمات فعال با تعرفه (``/public/services``) → مشاوران قابل رزرو با امتیاز و جست‌وجو (``/public/counselors``) → اسلات‌های آزاد روزانه (``/public/booking/slots``) → نگهداشت موقت با شمارش معکوس (``/public/booking-holds``) → فرم اطلاعات + تأیید موبایل با OTP (``purpose=booking``) → ثبت (``/public/consultation-requests``). رفت‌وبرگشت گام‌ها نگهداشت را آزاد می‌کند (DELETE best-effort) (ماژول ۱۴).
- پرداخت آنلاین در اپ: ``PaymentStatusScreen`` — باز کردن ``redirect_url`` درگاه در مرورگر دستگاه (``url_launcher``، حالت خارجی) + پایش خودکار وضعیت سفارش هر ۵ ثانیه با تطبیق ``order_number`` در ``GET /orders`` تا وضعیت paid/failed/cancelled؛ بدون ورود با حساب مالک (موبایل رزرو) راهنمای شفاف نمایش داده می‌شود (ماژول ۱۴).
- مرکز آزمون در اپ: فهرست ابزارهای منتشرشده (``/public/psych-tests``) + اجرای سؤال‌به‌سؤال با نوار پیشرفت (``/public/psych-tests/{slug}/paper`` — امتیاز گزینه‌ها هرگز به کلاینت نمی‌آید) + ثبت پاسخ‌ها و نمایش snapshot نتیجه (نمرهٔ کل/خام/درصد معیار + تفسیر + زیرمقیاس‌ها + سلب مسئولیت) + تب «نتایج من» (``GET /my/psych-results``) (ماژول ۱۴).
- کلاینت REST: ``getQuery`` (پارامترهای کوئری) و ``delete`` به ``ApiClient`` افزوده شد؛ همان نقطهٔ واحد سازگاری پاکت v2.
- بدون تغییر بک‌اند: همهٔ endpointهای موجود مصرف شدند؛ هیچ مایگریشن جدیدی نیست. نسخهٔ اپ 0.36.0 → **0.40.0**؛ وابستگی جدید: ``url_launcher ^6.2.0``.
- شاخهٔ کاری: ``feat/phase100-wave4`` → ادغام در ``feat/academy-session-materials``.

## فاز ۱۰۰ — موج سوم تکمیل سند اجرایی (AI/SITE/TEST/INT)
- AI-001: حاکمیت دسترسی ابزارهای هوش مصنوعی — ``AI_ENABLED`` + ``AI_BLOCKED_ROLES`` (۴۰۳ با ثبت ``ai.access_denied`` در Audit) + مرز پرونده: ماسک قطعی کارت بانکی/شبا/کد ملی برچسب‌دار/ایمیل در پاسخ دستیار، لاگ ai_chat_logs، گام‌های ابزار عامل و بازپخش نشست (ماژول ۱۰).
- AI-002: مدیریت مصرف — جدول ``ai_usage_logs`` (مایگریشن 0066): توکن تخمینی/واقعی + هزینهٔ تخمینی هر تعامل (chat/agent)؛ سقف‌های per-user: ``AI_DAILY_MESSAGE_LIMIT``، ``AI_MONTHLY_TOKEN_LIMIT``، ``AI_MONTHLY_COST_LIMIT_IRR`` (۴۲۹ با دلیل فارسی) + ``GET /ai/admin/usage`` برای مدیر (ماژول ۱۰).
- TEST-002: نسخه‌بندی ابزار آزمون — جدول ``psych_test_versions`` (مایگریشن 0067): snapshot کامل سؤال/کلید گزینه‌ها/بازه‌های تفسیر (هنجار)/مقیاس‌ها + ثبت منبع ابزار (source_name/source_detail) + ``POST/GET /psych-tests/{id}/versions`` + ``POST .../versions/{id}/activate``؛ اجرای آزمون به نسخهٔ فعال ارجاع می‌شود (ماژول ۶).
- TEST-003: تفکیک نمرهٔ خام/استاندارد + تأیید متخصص — ستون‌های raw_score/standard_score (درصد ۰..۱۰۰) + ``POST /psych-attempts/{id}/specialist-review`` (تأیید/رد با یادداشت؛ مشاور/ناظر علمی/مدیر) + ``GET /psych-attempts/pending-review`` + ``POST .../standardize`` برای بازمحاسبهٔ ردیف‌های قدیمی؛ سطح ماتریس منوی آزمون‌های برگزارشده برای مشاور/ناظر علمی به «ویرایش» ارتقا یافت (self-heal هنگام راه‌اندازی) (ماژول ۶).
- SITE-001: SEO پنل محتوا — بلوک ``draft_seo``/``published_seo`` (مایگریشن 0068) با فیلدهای meta_title/meta_description/keywords/og_image/robots (سقف طول اعتبارسنجی‌شده) در همان چرخهٔ draft→publish→revert→reset + ``GET /site-content/public/seo`` + ``GET /api/v1/public/sitemap.xml`` و ``robots.txt`` پویا (ماژول ۱۳).
- SITE-002: گردش کار کامل فراخوان همکاری — تأیید (accepted) ثبت‌نام → ساخت خودکار و idempotent پروندهٔ مشاور از دادهٔ تأییدشده (کد C-<کد ملی>، تخصص، موبایل، وضعیت پروانه) + پیوند ``counselor_id`` (مایگریشن 0069) + Audit ``farakhan.counselor_created/linked`` (ماژول ۱۳).
- INT-001: SSO خروجی رز (جهت دومِ «اتصال کامل») — ``POST /integrations/sso/launch`` برای تکنورز/رز سنتر/حضور و غیاب/حسابداری: JWT HS256 یک‌بارمصرف با ttl ۳۰۰ ثانیه (iss=rose-psy، aud=سیستم مقصد) + ردیف ``sso_launch_tokens`` (مایگریشن 0070) + ``POST /integrations/sso/verify`` برای سامانهٔ مقصد (مصرف دوم → ۴۰۱) + ``GET /integrations/sso/status|launches``؛ پیکربندی هر سامانه: ``SSO_OUTBOUND_<SYSTEM>_BASE_URL`` + ``..._SECRET`` — کلید هرگز در خروجی نیست؛ ورودی Rose Hub از فاز ۶۵/۷۲ دست‌نخورده (ماژول ۱۷).
- تست: ``tests/test_phase100_wave3.py`` (۸ تست)؛ کل مجموعه‌تست **۵۳۳ پاس / ۱ اسکیپ**.
- پیکربندی جدید (.env — اختیاری، پیش‌فرض امن): ``AI_ENABLED``، ``AI_BLOCKED_ROLES``، ``AI_DAILY_MESSAGE_LIMIT``، ``AI_MONTHLY_TOKEN_LIMIT``، ``AI_MONTHLY_COST_LIMIT_IRR``، ``AI_COST_PER_1K_TOKENS_IRR``، ``SSO_OUTBOUND_TOKEN_TTL_SECONDS`` و ۸ متغیر ``SSO_OUTBOUND_*_BASE_URL/SECRET``.
- شاخهٔ کاری: ``feat/phase100-wave3`` → ادغام در ``feat/academy-session-materials``.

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
