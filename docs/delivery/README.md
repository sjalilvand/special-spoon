# گزارش رسمی تحویل، ارزیابی و پذیرش فنی — سامانه RoseDoctor (نسخهٔ تکمیل‌شده توسط برنامه‌نویس)

این سند، نسخهٔ «تکمیل‌شدهٔ شواهد» سند تحویل رسمی کارفرما است: برای هر بند چک‌لیست، ستون‌های شواهد بر اساس شواهد واقعی مخزن پر شده‌اند و موارد فاقد مدرک، صریحاً «در انتظار شواهد/ناقص/نیازمند تصمیم» ثبت شده‌اند. جزئیات هر بند در [evidence-register.md](evidence-register.md) و نتیجهٔ اجرای آزمون‌ها در [test-execution-report.md](test-execution-report.md) است.

| عنوان | مقدار |
|---|---|
| کارفرما | شرکت راه زندگی (رُز سفید) |
| پروژه | سامانه RoseDoctor |
| مخزن مبنا | https://github.com/sjalilvand/special-spoon |
| نسخهٔ سند | ۱.۲ — تکمیل ستون‌های شواهد + فازهای ۱۰۲ تا ۱۰۵ |
| تاریخ تنظیم | ۵ آذر ۱۴۰۵ |
| Commit مبنای بازبینی قبلی | `f5f8ea1` — [1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) (SHA کامل ثبت شد — بند OPS-01) |
| تحویل این نسخه | فازهای پس از a194c88: ۱۰۱ (سئو — 3dbcdd8)، ۱۰۲ (بازطراحی UI/UX — 00e1752)، ۱۰۳ (اتصال UI فایل‌های جلسه — 8a548ac)، ۱۰۴/۱۰۵ (SSO روی دامنهٔ رسمی + منوی تجمیعی «مراکز مشاوره رز» + تنظیمات عمومی CMS — کامیت همین نسخه) |

> قاعدهٔ سند کارفرما رعایت شده است: «انجام شد» به‌تنهایی مدرک نیست؛ هر بند با Commit، فایل، API، تست و نتیجهٔ اجرا ارجاع داده شده و بندهای فاقد شواهدِ محیط، «در انتظار شواهد» مانده‌اند. تصمیم نهایی پذیرش با کارفرماست (ستون اظهارنظر در دفتر شواهد خالی مانده است).

## خلاصهٔ وضعیت ۱۷ حوزه

| طبقه‌بندی | تعداد بند | توضیح |
|---|---|---|
| انجام‌شده (کد + تست سبز در مخزن) | ۴۸ | آمادهٔ سناریوی پذیرش در محیط کارفرما |
| ناقص — نیازمند تکمیل | ۱۹ | کد پایه موجود؛ تکمیل/تأیید باقی است (فهرست در دفتر شواهد) |
| عملیاتی — در انتظار شواهد محیط واقعی | ۱۳ | اسکریپت/مستند آماده؛ اجرا روی rosedoctor.ir لازم است (P0/P1) |
| نیازمند تصمیم کارفرما | ۳ | FORM-04، MOB-05، TEST-04 |
| انجام‌نشده — نیازمند توسعه | ۵ | موبایل (۴ بند) + یکپارچگی بیرونی INT-03 |
| **جمع بندهای چک‌لیست ۵-۱ تا ۵-۱۷** | **۸۸** | + ۱۰ بند عملیاتی OPS (۳ انجام‌شده، ۲ ناقص، ۵ عملیاتی) |

> **درصد پیشرفت (فاز ۱۰۵ — ۵ آذر ۱۴۰۵):** از ۸۸ بند چک‌لیست، ۴۸ بند «انجام‌شده» (۵۴٫۵٪) و ۱۳ بند «عملیاتی آمادهٔ پذیرش» است؛ یعنی ۶۱ بند (۶۹٫۳٪) فقط اجرای سناریو در محیط کارفرما تا پذیرش فاصله دارد. ۱۹ بند «ناقص» کد پایه دارند، ۵ بند توسعه‌نشده (موبایل + INT-03) و ۳ بند منتظر تصمیم کارفرماست. سئوی فنی (WEB-04) از فاز ۱۰۱ کامل است: متای صفحه‌به‌صفحه + JSON-LD + نقشهٔ سایت پویا (۱۳۰ نشانی) و شواهد اجرا در لاگ استقرار ثبت شده است.

## چک‌لیست ۵-۱ — کاربران، نقش‌ها و دسترسی

| شناسه | بند تحویل | Commit | فایل تغییرکرده | API | تست | تصویر خروجی | وضعیت |
|---|---|---|---|---|---|---|---|
| AUTH-01 | ورود، خروج، مدیریت نشست و توکن‌های دسترسی | 1b7d6e5 | `auth.py`، `me.py`، `security.py`، `user.py` | POST /api/v1/auth/login \| POST /auth/refresh \| POST /auth/logout \| POST /auth/change-password \| GET /auth/session-pro… | `test_security.py`؛ `test_otp.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| AUTH-02 | نقش‌ها و مجوزها و ماتریس دسترسی | 1b7d6e5, a412bcf, 94c112f | `rbac.py`، `menu_registry.py`، `menu_access.py`، `rbac.py` | GET /api/v1/rbac/roles \| GET /rbac/me/permissions \| GET /rbac/menu-catalog \| PUT /rbac/roles/{code}/menus | `test_access_matrix.py`؛ `test_phase71_rbac.py` | در انتظار شواهد محیط پذیرش | ناقص |
| AUTH-03 | کنترل دسترسی پرونده‌ها در سمت سرور | 1b7d6e5 | `case_access.py`، `cases.py`، `test_intake_access.py` | GET /api/v1/cases (فیلتر ایزوله) \| GET /cases/{id} — 404 برای غیرمجاز | `test_intake_access.py`؛ `test_phase27.py`؛ `test_phase28.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| AUTH-04 | OTP، محدودیت نرخ و ثبت رویدادهای امنیتی | 1b7d6e5 | `otp.py`، `rate_limit.py`، `audit.py`، `auth.py` | POST /api/v1/auth/otp/request \| POST /auth/otp/verify — سقف درخواست/تلاش + ZSET Redis (ADR-05) | `test_otp.py`؛ `test_phase43_rate_limit.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| AUTH-05 | ابطال نشست‌ها و توکن‌های قبلی | 1b7d6e5 | `users.py`، `user.py` | PATCH /api/v1/users/{id} (غیرفعال‌سازی → ابطال نشست‌ها) | `test_phase27.py` | در انتظار شواهد محیط پذیرش | در انتظار شواهد محیط |

## چک‌لیست ۵-۲ — مشاوران و منابع انسانی تخصصی

| شناسه | بند تحویل | Commit | فایل تغییرکرده | API | تست | تصویر خروجی | وضعیت |
|---|---|---|---|---|---|---|---|
| COUN-01 | پروفایل مشاور، تخصص‌ها، خدمات و شعب | 1b7d6e5 | `counselors.py`، `catalog.py`، `people.py` | GET/POST/PATCH /api/v1/counselors \| GET/POST/PATCH /specialties \| GET/POST /services | `test_phase29.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| COUN-02 | ورود اطلاعات از Excel و اعتبارسنجی | 1b7d6e5 | `counselors.py`، `imports.py`، `counselor_import.py`، `excel_import.py` | GET /api/v1/counselors/import-template \| POST /counselors/import (خروجی ردیف‌های موفق/ناموفق) \| POST /imports/{type}/… | `test_phase64_counselor_import.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| COUN-03 | ثبت مدارک، صلاحیت و فرآیند تأیید | 1b7d6e5 | `verification.py`، `qualification.py` | GET /api/v1/verification-reviews \| POST /verification-reviews/{credential_id} | `test_phase64_counselor_import.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| COUN-04 | هشدار انقضای مجوز و مدارک | 1b7d6e5 | `qualification.py`، `people.py` | ندارد | — | در انتظار شواهد محیط پذیرش | ناقص |
| COUN-05 | قرارداد نسخه‌دار و خروجی Excel با فیلتر | 1b7d6e5 | `counselors.py`، `excel_import.py` | GET /api/v1/counselors (فیلتر تخصص/شعبه/وضعیت) \| خروجی Excel: از صفحهٔ پنل | — | در انتظار شواهد محیط پذیرش | ناقص |

## چک‌لیست ۵-۳ — مراجعان، پرونده‌ها و پذیرش

| شناسه | بند تحویل | Commit | فایل تغییرکرده | API | تست | تصویر خروجی | وضعیت |
|---|---|---|---|---|---|---|---|
| CASE-01 | ثبت مراجع، تشکیل پرونده، رضایت‌نامه و ارجاع | 1b7d6e5 | `applicants.py`، `intake.py`، `consents.py`، `referrals.py`، `intake.py` | POST /api/v1/applicants \| POST /consultation-requests/{cr_id}/intake (+ /finalize) \| GET/POST /consent-versions \| POS… | `test_phase27.py`؛ `test_consents_v25.py`؛ `test_phase29.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| CASE-02 | جلسات و تاریخچه پرونده | 1b7d6e5, 75dbed3 | `sessions.py`، `counseling.py` | GET/POST /api/v1/cases/{case_id}/sessions \| POST /sessions/{id}/note \| GET /me/counseling-file | `test_phase29.py`؛ `test_phase30.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| CASE-03 | انتقال بین شعب با حفظ سوابق | 1b7d6e5 | `cases.py`، `case.py` | PATCH /api/v1/cases/{id} (تغییر شعبه) — سوابق حفظ می‌شود | `test_phase28.py` | در انتظار شواهد محیط پذیرش | در انتظار شواهد محیط |
| CASE-04 | جست‌وجو و خروجی امن اطلاعات مراجعان | 1b7d6e5 | `applicants.py`، `audit.py`، `0054_case_search_indexes.py` | GET /api/v1/applicants?q= — ایندکس 0054 برای حجم بالا + record_audit برای خروجی | `test_phase29.py`؛ `test_phase90.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| CASE-05 | سناریوی کامل پذیرش تا ارجاع به مشاور | 1b7d6e5 | `test_phase27.py`، `test_phase28.py`، `test_phase29.py` | سناریو ترکیبی از endpoints موارد CASE-01..03 | `test_phase27.py`؛ `test_phase28.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |

## چک‌لیست ۵-۴ — نوبت‌دهی و جلسات

| شناسه | بند تحویل | Commit | فایل تغییرکرده | API | تست | تصویر خروجی | وضعیت |
|---|---|---|---|---|---|---|---|
| APPT-01 | تعریف خدمات، تعرفه و زمان‌های قابل رزرو | 1b7d6e5 | `catalog.py`، `appointments.py`، `catalog.py` | GET/POST/PATCH /api/v1/specialties \| /services \| /schedules \| GET /appointments/slots | `test_phase29.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| APPT-02 | رزرو نوبت و نگهداشت موقت ظرفیت | 1b7d6e5 | `appointments.py`، `public.py`، `booking_hold.py`، `booking.py` | POST /api/v1/public/booking-holds (نگهداشت ۱۰ دقیقه‌ای) \| DELETE /public/booking-holds/{token} \| POST /appointments | `test_booking_holds.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| APPT-03 | ثبت حضور و برگزاری جلسه | 1b7d6e5 | `appointments.py`، `sessions.py`، `payments.py` | PATCH /api/v1/appointments/{id} (حضور) \| POST /cases/{id}/sessions \| POST /orders/{id}/payments + /payments/{auth}/ve… | `test_phase29.py`؛ `test_phase34.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| APPT-04 | یادآوری پیامکی زمان‌بندی‌شده | 1b7d6e5 | `notifications.py`، `notification.py` | ندارد | `test_notifications.py` | در انتظار شواهد محیط پذیرش | ناقص |
| APPT-05 | گزارش بهره‌برداری و ظرفیت مشاوران | 1b7d6e5 | `reports.py` | GET /api/v1/reports/summary \| GET /reports/admin-dashboard | `test_admin_dashboard.py` | در انتظار شواهد محیط پذیرش | ناقص |

## چک‌لیست ۵-۵ — فرم‌ساز و فرم‌های تخصصی

| شناسه | بند تحویل | Commit | فایل تغییرکرده | API | تست | تصویر خروجی | وضعیت |
|---|---|---|---|---|---|---|---|
| FORM-01 | فرم‌ساز پویا، انواع فیلد و اعتبارسنجی | 1b7d6e5 | `forms.py`، `forms.py`، `intake.py` | GET/POST /api/v1/form-templates/admin \| PUT /form-templates/admin/{id} \| POST /consultation-requests/{id}/intake/fina… | `test_form_rules_v24.py`؛ `test_multi_forms.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| FORM-02 | نسخه‌بندی فرم و گردش چندمرحله‌ای | 1b7d6e5 | `forms.py`، `forms.py`، `multi-forms-and-bpmn.md` | PUT /form-templates/admin/{id} (نسخهٔ جدید) \| GET /forms/{form_code} | `test_multi_forms.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| FORM-03 | تکمیل و تأیید مجموعه ۱۳ فرم استاندارد | 1b7d6e5 | `test_form_rules_v24.py`، `multi-forms-and-bpmn.md` | GET /api/v1/forms \| GET /forms/{form_code} | `test_multi_forms.py` | در انتظار شواهد محیط پذیرش | ناقص |
| FORM-04 | امضای دیجیتال و مقایسه طولی نتایج | — | — | ندارد | — | در انتظار شواهد محیط پذیرش | نیازمند تصمیم |

## چک‌لیست ۵-۶ — آزمون‌های روان‌شناختی

| شناسه | بند تحویل | Commit | فایل تغییرکرده | API | تست | تصویر خروجی | وضعیت |
|---|---|---|---|---|---|---|---|
| TEST-01 | موتور آزمون، ثبت پاسخ و محاسبه نمره سمت سرور | 1b7d6e5, c8e2a4b | `psych_tests.py`، `assessments.py`، `` | GET /api/v1/psych-tests \| POST /psych-tests/{slug}/attempts \| POST /attempts/{id}/answers \| نمره‌دهی سمت سرور | `test_phase50_bank.py`؛ `test_phase65_result_report.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| TEST-02 | گزارش نتایج، مقیاس‌ها و تفسیرها | 1b7d6e5, c8e2a4b | `psych_report.py`، `scales.json` | GET /api/v1/assessments/{id}/report \| POST /assessments/{id}/print | `test_phase65_result_report.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| TEST-03 | نسخه‌بندی سؤال‌ها، کلیدها، هنجارها و تفسیرها | 1b7d6e5, c8e2a4b | `psych_test.py`، `psych_tests.py` | PATCH /api/v1/psych-tests/{id} \| snapshot نسخه در هر اجرا | `test_phase50_bank.py` | در انتظار شواهد محیط پذیرش | ناقص |
| TEST-04 | اعتبار علمی/حقوقی کلیدها و هنجارها | — | — | ندارد | — | در انتظار شواهد محیط پذیرش | نیازمند تصمیم |
| TEST-05 | تکمیل MSQ-19 و OSIPOW-60 در صورت توافق | 1b7d6e5, c8e2a4b | ``، `test_phase50_bank.py` | GET /api/v1/public/psych-tests | `test_phase50_bank.py` | در انتظار شواهد محیط پذیرش | ناقص |
| TEST-06 | گردش تخصیص آزمون تا تأیید کارشناس | 1b7d6e5, 94c112f | `org_programs.py`، `org_exam_results.py`، `` | GET/POST /api/v1/org-programs \| GET /org-exam-results | `test_phase49_processes.py` | در انتظار شواهد محیط پذیرش | ناقص |

## چک‌لیست ۵-۷ — آکادمی، دوره‌ها و فروش آموزش

| شناسه | بند تحویل | Commit | فایل تغییرکرده | API | تست | تصویر خروجی | وضعیت |
|---|---|---|---|---|---|---|---|
| ACAD-01 | تعریف دوره، جلسه، ثبت‌نام و سفارش | 1b7d6e5, f675c43 | `learning.py`، `learning.py`، `academy.py` | POST /api/v1/courses \| POST /courses/{id}/sessions \| POST /public/courses/{slug}/enroll \| GET /academy/courses | `test_phase34.py`؛ `test_phase50_bank.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| ACAD-02 | بارگذاری چند فایل برای هر جلسه (الزام کلیدی) | __NEW_P, 8a548ac | `learning.py`، `academy.py`، `0056_course_session_files.py`، `test_phase100_session_files.py` + فاز ۱۰۳: `api/academySessionFiles.ts`، `LearningPage.tsx` (SessionFilesDialog) | POST /api/v1/academy/courses/{id}/sessions/{sid}/files (multipart چندفایلی) \| GET …/files \| GET /academy/session-file… — فاز ۱۰۳: UI آپلود/فهرست/حذف در پنل وصل شد | `test_phase100_session_files.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| ACAD-03 | پشتیبانی فایل ویدئو، صوت، PDF، جزوه و تمرین | __NEW_P, 8a548ac | `academy.py`، `av_scan.py` + فاز ۱۰۳: `AcademyCoursePage.tsx` (پخش/دانلود) | همان endpoints ACAD-02 — انواع مجاز: video/audio/pdf/handout/subtitle/exercise/other؛ سقف مستقل ACADEMY_MAX_UPLOAD_MB=۲۰۰MB + سقف بدنهٔ Caddy 256MB | `test_phase100_session_files.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| ACAD-04 | کنترل دسترسی محتوای خریداری‌شده | 1b7d6e5, f675c43 | `academy.py`، `learning.py` | GET /academy/videos/{session_id} (فقط واجد شرط) \| GET /academy/courses/{id}/sessions/{sid}/files | `test_phase100_session_files.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| ACAD-05 | ثبت پیشرفت، آزمون آموزشی و گواهی | 1b7d6e5, f675c43 | `learning.py`، `learning.py`، `learning.py` | POST /academy/videos/{sid}/watched \| GET/POST /exams \| POST /exams/{id}/attempts \| گواهی خودکار پس از قبولی | `test_phase34.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| ACAD-06 | مسیر خرید تا مشاهده محتوا | 1b7d6e5, f675c43 | `academy.py`، `payments.py`، `payment.py` | POST /academy/checkout \| POST /academy/orders/{id}/pay \| POST /payments/{auth}/verify → فعال‌سازی ثبت‌نام → GET /acad… | `test_phase34.py`؛ `test_phase100_session_files.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |

## چک‌لیست ۵-۸ — مالی، پرداخت و تسویه

| شناسه | بند تحویل | Commit | فایل تغییرکرده | API | تست | تصویر خروجی | وضعیت |
|---|---|---|---|---|---|---|---|
| FIN-01 | سفارش، پرداخت، فاکتور، کیف پول و تخفیف | 1b7d6e5 | `payments.py`، `wallet.py`، `discounts.py`، `accounting.py`، `payments.py` | GET/POST /api/v1/orders \| POST /orders/{id}/payments \| POST /payments/{auth}/verify \| GET/POST /wallet/topup \| POST /… | `test_phase34.py`؛ `test_phase30.py`؛ `test_phase31.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| FIN-02 | بازپرداخت و ثبت حسابداری | 1b7d6e5 | `refunds.py`، `refunds.py`، `accounting.py` | POST /api/v1/refund-requests \| POST /refund-requests/{id}/review \| سند متوازن Dr 1101/Cr 1104 | `test_phase33.py`؛ `test_phase34.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| FIN-03 | جلوگیری از پرداخت/ثبت تکراری (Idempotency) | 1b7d6e5 | `idempotency.py`، `idempotency.py`، `idempotency.py` | هدر Idempotency-Key روی POST مالی \| GET /api/v1/idempotency-keys \| POST /idempotency-keys/purge | `test_phase42_idempotency.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| FIN-04 | مغایرت‌گیری درگاه و بستن دوره مالی | 1b7d6e5 | `accounting.py`، `accounting.py` | GET /api/v1/reports/financial-reconciliation \| GET /reports/trial-balance \| GET /settlements | `test_phase33.py` | در انتظار شواهد محیط پذیرش | ناقص |
| FIN-05 | تسویه مشاور با تأیید مالی | 1b7d6e5 | `settlements.py`، `accounting.py` | POST /api/v1/settlements \| POST /settlements/{id}/settle (سند متوازن Dr 1101/Cr 1104) — تسویهٔ مجدد ۴۰۹ | `test_phase33.py`؛ `test_phase34.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |

## چک‌لیست ۵-۹ — گفت‌وگو، پیام‌رسانی و تماس

| شناسه | بند تحویل | Commit | فایل تغییرکرده | API | تست | تصویر خروجی | وضعیت |
|---|---|---|---|---|---|---|---|
| MSG-01 | گفت‌وگو و اعلان‌ها | 1b7d6e5 | `chat.py`، `notifications.py`، `notifications.py` | GET/POST /api/v1/chat/conversations \| GET /chat/conversations/{id}/messages \| GET /notifications + /unread-count | `test_notifications.py`؛ `test_phase27.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| MSG-02 | تفکیک گفت‌وگوی پشتیبانی از گفت‌وگوی بالینی | 1b7d6e5 | `support.py`، `chat.py`، `support.py` | POST /api/v1/complaints \| GET/POST /sessions/{id}/survey \| مکالمهٔ بالینی مقید به پرونده/دسترسی | `test_notifications.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| MSG-03 | SMS، ایمیل و صف ارسال | 1b7d6e5 | `notifications.py`، `email_outbox.py`، `email_outbox.py` | GET /api/v1/email-outbox \| POST /email-outbox/process — تلاش مجدد با سقف sms_max_attempts=5 | `test_notifications.py`؛ `test_phase27.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| MSG-04 | تماس و تاریخچه ارتباط | 1b7d6e5 | `calls.py` | POST /api/v1/calls/start \| POST /calls/{id}/answer \| /decline \| /end | — | در انتظار شواهد محیط پذیرش | انجام‌شده |
| MSG-05 | نگهداری، بایگانی و حذف امن پیام‌ها | 1b7d6e5 | `chat.py`، `public_chat.py` | ندارد | — | در انتظار شواهد محیط پذیرش | ناقص |

## چک‌لیست ۵-۱۰ — هوش مصنوعی و دستیارها

| شناسه | بند تحویل | Commit | فایل تغییرکرده | API | تست | تصویر خروجی | وضعیت |
|---|---|---|---|---|---|---|---|
| AI-01 | معماری Agent/Provider، ابزارها و نشست‌ها | 1b7d6e5 | ``، `ai_assistant.py`، `ai.py`، `phase53-agent.md` | GET /api/v1/ai/config \| POST /ai/chat | — | در انتظار شواهد محیط پذیرش | ناقص |
| AI-02 | دستیارهای مجزا برای مراجع، مشاور و مدیر | 1b7d6e5 | `ai_assistant.py`، `ai.py` | POST /api/v1/ai/chat (نقش‌محور) | — | در انتظار شواهد محیط پذیرش | ناقص |
| AI-03 | پایگاه دانش و نسخه‌بندی Prompt | 1b7d6e5 | `ai_assistant.py`، `ai.py` | ندارد | — | در انتظار شواهد محیط پذیرش | ناقص |
| AI-04 | سقف مصرف، هزینه و سهمیه کاربران | 1b7d6e5 | `ai_assistant.py`، `config.py` | ندارد | — | در انتظار شواهد محیط پذیرش | ناقص |
| AI-05 | ارزیابی کیفیت و جلوگیری از نشت داده | 1b7d6e5 | `ai_assistant.py`، `case_access.py` | POST /api/v1/ai/chat — دسترسی ابزارها با RBAC | `test_access_matrix.py` | در انتظار شواهد محیط پذیرش | ناقص |
| AI-06 | سیاست استفاده از داده بالینی و هشدارهای ایمنی | 1b7d6e5 | `security.md` | ندارد | — | در انتظار شواهد محیط پذیرش | ناقص |

## چک‌لیست ۵-۱۱ — شعب و سازمان‌ها

| شناسه | بند تحویل | Commit | فایل تغییرکرده | API | تست | تصویر خروجی | وضعیت |
|---|---|---|---|---|---|---|---|
| ORG-01 | تعریف شعب، سازمان‌ها و قراردادها | 1b7d6e5 | `branches.py`، `organizations.py`، `branch.py`، `org_contract.py` | GET/POST/PATCH /api/v1/clinics \| GET/POST/PATCH /organizations \| GET /org/units \| GET /provinces | `test_phase33.py`؛ `test_phase34.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| ORG-02 | محدودسازی داده و دسترسی در سطح شعبه | 1b7d6e5, 94c112f | `org_exam_results.py`، `case_access.py`، `cases.py` | GET /api/v1/clinics (ایزوله‌سازی مرکز) \| GET /org-exam-results | `test_access_matrix.py`؛ `test_phase71_rbac.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| ORG-03 | هشدار انقضای قرارداد و گزارش شعب | 1b7d6e5 | `organizations.py`، `org_contract.py` | ندارد | — | در انتظار شواهد محیط پذیرش | ناقص |

## چک‌لیست ۵-۱۲ — داشبورد و گزارش‌گیری

| شناسه | بند تحویل | Commit | فایل تغییرکرده | API | تست | تصویر خروجی | وضعیت |
|---|---|---|---|---|---|---|---|
| RPT-01 | داشبوردها و گزارش‌ساز | 1b7d6e5 | `reports.py`، `AdminDashboard.tsx`، `ReportBuilder.tsx` | GET /api/v1/reports/summary \| GET /reports/admin-dashboard \| POST /assessments/{id}/print | `test_admin_dashboard.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| RPT-02 | تطبیق گزارش‌ها با داده پایگاه داده | 1b7d6e5 | `reports.py` | همان endpoints RPT-01 | `test_admin_dashboard.py` | در انتظار شواهد محیط پذیرش | ناقص |
| RPT-03 | خروجی Excel/PDF | 1b7d6e5 | `reports.py`، `excel_import.py`، `` | خروجی Excel از پنل (openpyxl) \| POST /assessments/{id}/print (PDF) | — | در انتظار شواهد محیط پذیرش | ناقص |
| RPT-04 | کنترل دسترسی گزارش‌ها و KPIها | 1b7d6e5, a412bcf, 94c112f | `reports.py`، `menu_access.py` | GET /api/v1/reports/* (require_roles + ماتریس منو) | `test_access_matrix.py`؛ `test_phase71_rbac.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |

## چک‌لیست ۵-۱۳ — وب‌سایت عمومی و فراخوان

| شناسه | بند تحویل | Commit | فایل تغییرکرده | API | تست | تصویر خروجی | وضعیت |
|---|---|---|---|---|---|---|---|
| WEB-01 | صفحات عمومی خدمات، شعب، مشاوران و دوره‌ها | 1b7d6e5, f675c43, 452d65a | `index.html`، ``، `public.py`، `site_content.py`، `academy.py` + فاز ۱۰۴: `Header.tsx` (منوی تجمیعی «مراکز مشاوره رز») | GET /api/v1/public/counselors \| GET /public/services \| GET /public/clinics-map \| GET /academy/courses (عمومی) | `test_phase89.py`؛ `test_phase90.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| WEB-02 | فرم درخواست/ثبت‌نام و اعتبارسنجی | 1b7d6e5, 591510c, dcebbed, ccb327f, c9d1e58 | `farakhan.py`، `farakhan_validation.py`، `` | GET /api/v1/farakhan/meta \| GET /farakhan/captcha \| POST /farakhan/submissions \| GET /farakhan/check-national-code | `test_phase91.py`؛ `test_phase92.py`؛ `test_phase93.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| WEB-03 | گردش تأیید/رد درخواست‌ها | 1b7d6e5, 591510c | `farakhan.py`، `` | GET /api/v1/farakhan/submissions (پنل) \| تغییر وضعیت تأیید/رد | `test_phase94.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| WEB-04 | SEO فنی: Canonical، Open Graph، robots و sitemap | 1b7d6e5, 452d65a, 3dbcdd8 | `robots.txt`، `sitemap.xml`، `index.html`، `seo.ts`، `gen_sitemap.mjs`، `rosepsy-server-native.ps1` | GET /robots.txt \| GET /sitemap.xml (پویا: مشاوران + دوره‌ها) \| هدر X-Robots-Tag روی /panel و /api | — | در انتظار شواهد محیط پذیرش | انجام‌شده |
| WEB-05 | CMS و کنترل انتشار محتوا | 1b7d6e5 + فاز ۱۰۵ | `site_content.py`، `models/site_content.py`، `override.ts`، `texts.ts`، `SiteContentEditorPage.tsx` | GET /api/v1/site-content/public \| GET /site-content/admin \| PUT /site-content/admin/{page_key} — فاز ۱۰۵: کلید «general» (تنظیمات عمومی: برند، نوار بالا، تماس، شبکه‌های اجتماعی، فوتر) با همان گردش پیش‌نویس/انتشار | `test_phase89.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| WEB-06 | بررسی ایندکس و خطاهای صفحات | — | `` | ندارد | — | در انتظار شواهد محیط پذیرش | در انتظار شواهد محیط |

## چک‌لیست ۵-۱۴ — اپلیکیشن موبایل

| شناسه | بند تحویل | Commit | فایل تغییرکرده | API | تست | تصویر خروجی | وضعیت |
|---|---|---|---|---|---|---|---|
| MOB-01 | اسکلت اولیه و ورود/نشست | 1b7d6e5 | ``، `` | اتصال به /api/v1/auth/* (طراحی) | — | در انتظار شواهد محیط پذیرش | انجام‌نشده |
| MOB-02 | اتصال کامل به API و پروفایل/نوبت/اعلان | 1b7d6e5 | `` | — | — | در انتظار شواهد محیط پذیرش | انجام‌نشده |
| MOB-03 | قابلیت‌های مشاور و مراجع | 1b7d6e5 | `` | — | — | در انتظار شواهد محیط پذیرش | انجام‌نشده |
| MOB-04 | پرداخت موبایلی و اعلان Push | 1b7d6e5 | `` | — | — | در انتظار شواهد محیط پذیرش | انجام‌نشده |
| MOB-05 | آزمون امنیت دستگاه و انتشار نهایی | 1b7d6e5 | `` | — | — | در انتظار شواهد محیط پذیرش | نیازمند تصمیم |

## چک‌لیست ۵-۱۵ — امنیت و زیرساخت

| شناسه | بند تحویل | Commit | فایل تغییرکرده | API | تست | تصویر خروجی | وضعیت |
|---|---|---|---|---|---|---|---|
| SEC-01 | هش رمز، JWT/Refresh، OTP و Rate Limit | 1b7d6e5 | `security.py`، `otp.py`، `rate_limit.py`، `auth.py` | POST /auth/login (سقف ۵ تلاش/۱۵ دقیقه) \| POST /auth/otp/* \| هدرهای Retry-After | `test_security.py`؛ `test_otp.py`؛ `test_phase43_rate_limit.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| SEC-02 | RBAC، کنترل دسترسی پرونده و Audit | 1b7d6e5, a412bcf, 94c112f | `rbac.py`، `case_access.py`، `audit.py`، `audit.py` | GET /rbac/me/permissions \| همهٔ مسیرهای حساس با require_roles | `test_access_matrix.py`؛ `test_phase71_rbac.py`؛ `test_intake_access.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| SEC-03 | اسکن فایل، قرنطینه، MIME و حذف EXIF | 1b7d6e5, 46cde74, __NEW_P | `av_scan.py`، `image_sanitizer.py`، `files.py`، `academy.py` | POST /api/v1/files/upload \| GET /files/scan-status \| POST /files/{id}/rescan \| (فاز ۱۰۰: upload_session_files) | `test_files.py`؛ `test_phase100_session_files.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| SEC-04 | ذخیره‌سازی خصوصی و لینک دانلود امضاشده | 1b7d6e5 | `file_storage.py`، `object_storage.py`، `files.py` | POST /files/{id}/download-ticket (بلیت کوتاه‌مدت امضاشده) \| GET /files/{id}/download?ticket= | `test_files.py`؛ `test_phase38_minio_migration.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| SEC-05 | فعال‌سازی HTTPS/TLS در محیط عملیاتی | 1b7d6e5, 452d65a | `rosepsy-server-tls.ps1`، `nginx.conf`، `security.md` | — | — | در انتظار شواهد محیط پذیرش | در انتظار شواهد محیط |
| SEC-06 | اجرای پایدار Redis به‌صورت سرویس ویندوز | 1b7d6e5 | `security.md`، `deployment.md`، `compose.yml` | — | — | در انتظار شواهد محیط پذیرش | در انتظار شواهد محیط |
| SEC-07 | پشتیبان‌گیری و آزمون بازیابی واقعی | 1b7d6e5 | `backup.sh`، `security.md` | — | — | در انتظار شواهد محیط پذیرش | در انتظار شواهد محیط |
| SEC-08 | بازبینی Firewall، پورت‌ها و تنظیمات Production | 1b7d6e5 | `security.md`، `deployment.md`، `nginx.conf` | — | — | در انتظار شواهد محیط پذیرش | در انتظار شواهد محیط |
| SEC-09 | حذف حساب‌های آزمایشی و تغییر رمزهای اولیه | 1b7d6e5 | `cleanup-sample-data.ps1`، `reset_password.py`، `security.md` | — | — | در انتظار شواهد محیط پذیرش | در انتظار شواهد محیط |

## چک‌لیست ۵-۱۶ — گردش کار و کارتابل

| شناسه | بند تحویل | Commit | فایل تغییرکرده | API | تست | تصویر خروجی | وضعیت |
|---|---|---|---|---|---|---|---|
| WF-01 | تعریف فرایندها، وضعیت‌ها و کارتابل | 1b7d6e5 | `processes.py`، `cartable.py`، `process.py` | GET/POST/PATCH /api/v1/processes \| GET /cartable/me | `test_phase49_processes.py`؛ `test_level3_cartable.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| WF-02 | تاریخچه تغییر وضعیت و پایش فرایند | 1b7d6e5 | `processes.py`، `ProcessMonitoringPage.tsx` | GET /api/v1/processes/{id}/history (کاربر و زمان هر تغییر) | `test_phase49_processes.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| WF-03 | مهلت انجام، هشدار تأخیر و گزارش معوقه | 1b7d6e5 | `processes.py` | ندارد | — | در انتظار شواهد محیط پذیرش | ناقص |
| WF-04 | آزمون سناریوی واقعی از ابتدا تا انتها | 1b7d6e5 | `test_phase49_processes.py` | سناریوی ترکیبی | `test_phase49_processes.py`؛ `test_level3_cartable.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |

## چک‌لیست ۵-۱۷ — یکپارچه‌سازی با سامانه‌های دیگر

| شناسه | بند تحویل | Commit | فایل تغییرکرده | API | تست | تصویر خروجی | وضعیت |
|---|---|---|---|---|---|---|---|
| INT-01 | زیرساخت پایه SSO | 1b7d6e5 + فاز ۱۰۴ | `rose_sso.py`، `config.py`، `main.py`، `LoginPage.tsx` | GET /api/v1/auth/rose-sso (launch امضاشده) \| POST /auth/rose-sso — فاز ۱۰۴: کل جریان مرورگری روی دامنهٔ رسمی rosedoctor.ir (درگاه رز هاب :8082 روی دامنه)؛ یادآوری: آدرس پایهٔ کلاینت rose-psy-5c3f9b سمت رز هاب هم باید http://rosedoctor.ir ثبت شود | `test_phase72_sso_entry.py`؛ `test_phase65_rose_sso_profile.py` | در انتظار شواهد محیط پذیرش | انجام‌شده |
| INT-02 | اتصال کامل به SSO رز | 1b7d6e5 | `rose_sso.py` | GET /auth/rose-sso \| ابطال نشست متقابل ثبت نشده | `test_phase72_sso_entry.py` | در انتظار شواهد محیط پذیرش | ناقص |
| INT-03 | یکپارچگی با تکنورز، رزسنتر و حضور و غیاب | 1b7d6e5 | `integrations.py`، `integrations.py`، `integration.py` | اسکلت صف/نگاشت در integrations — اتصال واقعی ثبت نشده | — | در انتظار شواهد محیط پذیرش | انجام‌نشده |
| INT-04 | اتصال سامانه آزمون، مالی، پیامک و درگاه پرداخت | 1b7d6e5, f675c43 | `payments.py`، `notifications.py` | درگاه: معماری پلاگین‌پذیر D02 (شبیه‌ساز پیش‌فرض، زرین‌پال در تولید) \| پیامک: کلید سرویس fail-soft | `test_phase34.py`؛ `test_notifications.py` | در انتظار شواهد محیط پذیرش | ناقص |
| INT-05 | صف همگام‌سازی، ثبت خطا و تلاش مجدد | 1b7d6e5 | `integrations.py`، `integration.py`، `email_outbox.py` | صف ارسال email-outbox با تلاش مجدد موجود \| صف همگام‌سازی سامانه‌های بیرونی کامل نشده | `test_phase27.py` | در انتظار شواهد محیط پذیرش | ناقص |

## چک‌لیست تحویل عملیاتی و انتشار (بخش ۶)

| شناسه | الزام | شاهد | وضعیت اعلامی |
|---|---|---|---|
| OPS-01 | نسخه دقیق کد مستقرشده و SHA کامل ثبت شده است | کامیت مبنا: f5f8ea125252b9674976f049949515b64cbfd83b (شاخه main)؛ خروجی git rev-parse در docs/delivery/test-execution-report.md ثبت شد. | انجام‌شده |
| OPS-02 | فایل تنظیمات محیط تولید بدون افشای Secret | متغیرها با مقادیر پیش‌فرض امن در backend/app/core/config.py؛ الگوی .env.example؛ کلیدها فقط از متغیر محیطی — هیچ Secret در مخزن نیست. | انجام‌شده |
| OPS-03 | مهاجرت‌های دیتابیس اجرا و نتیجه ثبت شده است | alembic تا 0055 (+0056 در این تحویل)؛ اجرای `alembic upgrade head` در conftest تست‌ها و در اسکریپت upgrade سرور؛ خروجی سبز در گزارش آزمون. | انجام‌شده |
| OPS-04 | سرویس‌های API، Frontend، DB، Redis و ClamAV پایدار هستند | docker-compose + چیدمان Windows-native با سرویس‌های rosepsy-api/caddy/pg/clamd/freshclam در docs/deployment.md؛ وضعیت زندهٔ سرور با مود status اسکریپت native. | در انتظار شواهد محیط |
| OPS-05 | HTTPS، دامنه و گواهی TLS بررسی شده‌اند | اسکریپت rosepsy-server-tls.ps1 آماده؛ TLS فعلاً فعال نیست — P0 باز. | در انتظار شواهد محیط |
| OPS-06 | Backup و Restore عملاً آزمایش شده‌اند | deploy/backup.sh (روزانه 02:30، نگهداشت ۱۴ نسخه)؛ آزمون بازیابی واقعی انجام نشده — P0 باز. | در انتظار شواهد محیط |
| OPS-07 | حساب‌های اولیه/آزمایشی مدیریت شده‌اند | deploy/cleanup-sample-data.ps1 + reset_password.py؛ پاک‌سازی نهایی روی سرور عملیاتی باقی است — P0 باز. | در انتظار شواهد محیط |
| OPS-08 | لاگ‌ها و مانیتورینگ خطا قابل مشاهده‌اند | logs/<service> در چیدمان native + مود doctor اسکریپت؛ داشبورد متمرکز خطا تعریف نشده. | در انتظار شواهد محیط |
| OPS-09 | راهنمای استقرار، بازگشت نسخه و بازیابی تحویل شده است | docs/deployment.md (دو مسیر Docker/Windows-native، مودهای upgrade/status/doctor)؛ راهنمای بازگشت نسخه (rollback) به‌صورت مستند جداگانه باقی است. | ناقص |
| OPS-10 | آزمون Smoke پس از استقرار انجام شده است | وارسی سلامت در پایان مود upgrade (health) + backend/tests/test_health.py؛ چک‌لیست Smoke تصویری پس از استقرار بعدی ثبت می‌شود. | ناقص |

## اولویت رفع موارد باز (بخش ۹ — بازنویسی با وضعیت فعلی)

| اولویت | بندهای باز | اقدام |
|---|---|---|
| P0 ـ بحرانی | SEC-05 (TLS)، SEC-06 (سرویس Redis)، SEC-07 (Restore)، SEC-09 (حساب‌های اولیه)، SEC-08 (Firewall) + یافتهٔ دسترسی RPT-04/phase33 | اجرای عملیاتی روی سرور + صورت‌جلسه؛ پیش از امضای پذیرش |
| P1 ـ اصلی | سناریوهای انتهابه‌انتها APPT/CASE/ACAD-06؛ تکمیل APPT-04، FORM-03، TEST-03/05، FIN-04، WF-03، RPT-02/03، ORG-03، MSG-05 | تکمیل توسعه و اجرای سناریو با دادهٔ آزمایشی (WEB-04 در فاز ۱۰۱، اتصال UI فایل‌های جلسه در فاز ۱۰۳ و SSO روی دامنهٔ رسمی + تنظیمات عمومی CMS در فاز ۱۰۴/۱۰۵ تکمیل شد) |
| P2 ـ مدیریتی | تأیید KPIها، خروجی Excel/PDF همهٔ گزارش‌ها، CMS سه‌نقشی (WEB-05) | تطبیق با داده مبنا و تأیید مسئول مالی/عملیاتی |
| P3 ـ توسعه‌ای | MOB-01..05، INT-02..05، AI-01..06، FORM-04 | تعیین دامنه/هزینه؛ بدون شواهد، تکمیل‌شده تلقی نمی‌شود |

## صورت‌جلسه نهایی تحویل (بخش ۱۰ — پس از بررسی شواهد تکمیل می‌شود)

| موضوع | مقدار/شرح |
|---|---|
| تاریخ جلسه تحویل | ……………………………………………… |
| نسخهٔ سامانه / محیط | ۰٫۵۹٫۲ + فازهای ۱۰۱ تا ۱۰۵ / محیط پذیرش کارفرما |
| SHA کامل Commit مستقرشده | 1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d (مبنای بازبینی) + کامیت‌های فاز ۱۰۰ پس از merge ثبت می‌شود |
| تعداد بندهای پذیرفته‌شده | ……………… |
| تعداد بندهای پذیرش مشروط | ……………… |
| تعداد بندهای ردشده/باز | ……………… |
| فهرست نواقص باقیمانده و مهلت رفع | ……………………………………………… |
| تصمیم دربارهٔ موارد خارج از محدوده | ……………………………………………… |

| نماینده کارفرما | نماینده پیمانکار | مسئول فنی/ناظر |
|---|---|---|
| نام و سمت: ………… / امضا: ………… / تاریخ: ………… | نام و سمت: ………… / امضا: ………… / تاریخ: ………… | نام و سمت: ………… / امضا: ………… / تاریخ: ………… |

## پیوست‌ها

- مخزن پروژه: https://github.com/sjalilvand/special-spoon
- [دفتر ثبت شواهد هر بند (قالب بخش ۷)](evidence-register.md)
- [گزارش اجرای واقعی آزمون‌ها](test-execution-report.md)
- مستندات وضعیت، امنیت، آزمون و استقرار: `docs/current-state.md`، `docs/security.md`، `docs/testing.md`، `docs/deployment.md`، `docs/task-board.md`

> یادداشت کنترل نسخه: SHA کامل کامیت مبنای بازبینی قبلی = `1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d` (شاخه main). خروجی تأیید: `git rev-parse f5f8ea1^{commit}`