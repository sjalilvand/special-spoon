# دفتر ثبت شواهد تحویل (evidence register)

**پروژه:** سامانه RoseDoctor | **مخزن:** https://github.com/sjalilvand/special-spoon
**کامیت مبنای بازبینی قبلی:** `f5f8ea1` — [1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) (شاخه main)
**قواعد:** هر بند یک ردیف مستقل دارد؛ ستون «تصویر خروجی» صرفاً پس از اجرای سناریو در محیط پذیرش تکمیل می‌شود و هر بند فاقد آن، «در انتظار شواهد» ثبت شده است. قالب فیلدها طبق بخش ۷ سند تحویل است.

## ۵-۱ کاربران، نقش‌ها و دسترسی

### AUTH-01 — ورود، خروج، مدیریت نشست و توکن‌های دسترسی

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/auth.py`، `backend/app/api/v1/me.py`، `backend/app/core/security.py`، `backend/app/models/user.py`
- **API:** POST /api/v1/auth/login | POST /auth/refresh | POST /auth/logout | POST /auth/change-password | GET /auth/session-probe | GET /me/profile — Bearer JWT + کوکی refresh
- **تست خودکار:** `test_security.py` (4 آزمون: `test_password_hash_roundtrip`، `test_password_hash_is_argon2id`، `test_access_token_roundtrip`)؛ `test_otp.py` (11 آزمون: `test_otp_request_returns_dev_code_in_dev_mode`، `test_otp_verify_wrong_then_right`، `test_otp_code_consumed_cannot_be_reused`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** آزمون ورود موفق/ناموفق و refresh در test_security؛ انقضا با access_token_expire_minutes=15.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### AUTH-02 — نقش‌ها و مجوزها و ماتریس دسترسی

- **وضعیت اعلامی:** ناقص — بخش کد موجود، تکمیل باقی است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶<br>[`a412bcf`](https://github.com/sjalilvand/special-spoon/commit/a412bcf9ae9db207db6c8b24fb00e18d522d0340) — feat(phase71): ماتریس RBAC منو (view/read/edit)<br>[`94c112f`](https://github.com/sjalilvand/special-spoon/commit/94c112f3940bbe44a82f899ab99264abeb90ad00) — feat(phase74): RBAC انتهابه‌انتها + ایزوله‌سازی دادهٔ سازمان
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/rbac.py`، `backend/app/core/menu_registry.py`، `backend/app/core/menu_access.py`، `backend/app/models/rbac.py`
- **API:** GET /api/v1/rbac/roles | GET /rbac/me/permissions | GET /rbac/menu-catalog | PUT /rbac/roles/{code}/menus
- **تست خودکار:** `test_access_matrix.py` (4 آزمون: `test_unauthenticated_gets_401_on_protected`، `test_rbac_denials`، `test_rbac_allows`)؛ `test_phase71_rbac.py` (9 آزمون: `test_menu_catalog_has_all_menus`، `test_default_seed_replicates_current_menus`، `test_system_admin_menu_permissions_full`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** ۷ نقش سیستمی در ROLE_CODES + ماتریس منو (دیدن/خواندن/ویرایش) قابل ویرایش از پنل (فاز ۷۱/۷۴). ۶ نقش باقی‌ماندهٔ ماتریس ۱۳گانهٔ سند (مدرس، مددکار، کارشناس آموزش و…) باید به‌عنوان نقش سفارشی در دیتابیس ایجاد و در محیط واقعی آزمون شود.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### AUTH-03 — کنترل دسترسی پرونده‌ها در سمت سرور

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/services/case_access.py`، `backend/app/api/v1/cases.py`، `backend/tests/test_intake_access.py`
- **API:** GET /api/v1/cases (فیلتر ایزوله) | GET /cases/{id} — 404 برای غیرمجاز
- **تست خودکار:** `test_intake_access.py` (1 آزمون: `test_intake_read_write_matrix`)؛ `test_phase27.py` (13 آزمون: `test_builtin_rules_eicar_and_clean`، `test_scanner_status_shape`، `test_clamd_instream_protocol`)؛ `test_phase28.py` (15 آزمون: `test_unqualified_counselor_not_bookable`، `test_approved_credential_makes_counselor_bookable`، `test_rejected_credential_not_bookable`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** آزمون عدم دسترسی مشاور به پروندهٔ غیرخود (case_access) سبز.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### AUTH-04 — OTP، محدودیت نرخ و ثبت رویدادهای امنیتی

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/services/otp.py`، `backend/app/services/rate_limit.py`، `backend/app/services/audit.py`، `backend/app/api/v1/auth.py`
- **API:** POST /api/v1/auth/otp/request | POST /auth/otp/verify — سقف درخواست/تلاش + ZSET Redis (ADR-05)
- **تست خودکار:** `test_otp.py` (11 آزمون: `test_otp_request_returns_dev_code_in_dev_mode`، `test_otp_verify_wrong_then_right`، `test_otp_code_consumed_cannot_be_reused`)؛ `test_phase43_rate_limit.py` (18 آزمون: `test_sliding_window_counts_and_expires`، `test_retry_after_reflects_oldest_member`، `test_public_path_429_with_retry_after`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** otp_max_attempts=3، otp_request_max=3 در پنجرهٔ ۶۰۰ ثانیه؛ رویدادها در AuditEvent.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### AUTH-05 — ابطال نشست‌ها و توکن‌های قبلی

- **وضعیت اعلامی:** کد/اسکریپت آماده — شواهد عملیاتی محیط واقعی در انتظار است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/users.py`، `backend/app/models/user.py`
- **API:** PATCH /api/v1/users/{id} (غیرفعال‌سازی → ابطال نشست‌ها)
- **تست خودکار:** `test_phase27.py` (13 آزمون: `test_builtin_rules_eicar_and_clean`، `test_scanner_status_shape`، `test_clamd_instream_protocol`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** مایگریشن ۰۰۵۲ token_hours + ابطال نشست هنگام غیرفعال‌سازی؛ سناریوی عملی «خروج از همه نشست‌ها» پس از تغییر رمز نیازمند نمایش در محیط واقعی (تختهٔ وظایف AUTH-003).
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

## ۵-۲ مشاوران و منابع انسانی تخصصی

### COUN-01 — پروفایل مشاور، تخصص‌ها، خدمات و شعب

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/counselors.py`، `backend/app/api/v1/catalog.py`، `backend/app/models/people.py`
- **API:** GET/POST/PATCH /api/v1/counselors | GET/POST/PATCH /specialties | GET/POST /services
- **تست خودکار:** `test_phase29.py` (15 آزمون: `test_clinic_slug_unique`، `test_branch_coordinates_validation`، `test_unpublished_branch_not_public_and_offering_rules`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** —
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### COUN-02 — ورود اطلاعات از Excel و اعتبارسنجی

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/counselors.py`، `backend/app/api/v1/imports.py`، `backend/app/services/counselor_import.py`، `backend/app/services/excel_import.py`
- **API:** GET /api/v1/counselors/import-template | POST /counselors/import (خروجی ردیف‌های موفق/ناموفق) | POST /imports/{type}/preview | POST /imports/{job_id}/commit
- **تست خودکار:** `test_phase64_counselor_import.py` (13 آزمون: `test_provinces_seeded_31_with_official_codes`، `test_provinces_requires_auth`، `test_import_template_downloads_and_matches_reference_layout`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** گزارش سطر به سطر + جلوگیری از تکرار کد/موبایل.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### COUN-03 — ثبت مدارک، صلاحیت و فرآیند تأیید

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/verification.py`، `backend/app/services/qualification.py`
- **API:** GET /api/v1/verification-reviews | POST /verification-reviews/{credential_id}
- **تست خودکار:** `test_phase64_counselor_import.py` (13 آزمون: `test_provinces_seeded_31_with_official_codes`، `test_provinces_requires_auth`، `test_import_template_downloads_and_matches_reference_layout`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** وضعیت بررسی مدارک و نقش تأییدکننده (TECHNICAL_SUPERVISOR) در جریان اعتبارسنجی.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### COUN-04 — هشدار انقضای مجوز و مدارک

- **وضعیت اعلامی:** ناقص — بخش کد موجود، تکمیل باقی است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/services/qualification.py`، `backend/app/models/people.py`
- **API:** ندارد
- **تست خودکار:** ندارد
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** تختهٔ وظایف COUN-001 — تعریف بازه‌های هشدار و نمایش در داشبورد باقی است.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### COUN-05 — قرارداد نسخه‌دار و خروجی Excel با فیلتر

- **وضعیت اعلامی:** ناقص — بخش کد موجود، تکمیل باقی است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/counselors.py`، `backend/app/services/excel_import.py`
- **API:** GET /api/v1/counselors (فیلتر تخصص/شعبه/وضعیت) | خروجی Excel: از صفحهٔ پنل
- **تست خودکار:** ندارد
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** تختهٔ وظایف COUN-002؛ نسخه‌دارشدن قرارداد نیازمند تصمیم دامنه (بند COUN-05 سند تحویل: «در صورت توافق»).
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

## ۵-۳ مراجعان، پرونده‌ها و پذیرش

### CASE-01 — ثبت مراجع، تشکیل پرونده، رضایت‌نامه و ارجاع

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/applicants.py`، `backend/app/api/v1/intake.py`، `backend/app/api/v1/consents.py`، `backend/app/api/v1/referrals.py`، `backend/app/models/intake.py`
- **API:** POST /api/v1/applicants | POST /consultation-requests/{cr_id}/intake (+ /finalize) | GET/POST /consent-versions | POST /cases/{id}/referrals
- **تست خودکار:** `test_phase27.py` (13 آزمون: `test_builtin_rules_eicar_and_clean`، `test_scanner_status_shape`، `test_clamd_instream_protocol`)؛ `test_consents_v25.py` (6 آزمون: `test_publish_version_admin_only`، `test_version_immutability_increment`، `test_grant_with_version_link_and_invalid_version`)؛ `test_phase29.py` (15 آزمون: `test_clinic_slug_unique`، `test_branch_coordinates_validation`، `test_unpublished_branch_not_public_and_offering_rules`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** سناریوی ثبت تا تشکیل پرونده با نقش‌های مجاز در تست‌ها پوشش داده شده.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### CASE-02 — جلسات و تاریخچه پرونده

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶<br>[`75dbed3`](https://github.com/sjalilvand/special-spoon/commit/75dbed342009849bd335ca401b01ed48b93e5f68) — feat(phase70): پروندهٔ مشاورهٔ کاربر + تاریخچه
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/sessions.py`، `backend/app/api/v1/counseling.py`
- **API:** GET/POST /api/v1/cases/{case_id}/sessions | POST /sessions/{id}/note | GET /me/counseling-file
- **تست خودکار:** `test_phase29.py` (15 آزمون: `test_clinic_slug_unique`، `test_branch_coordinates_validation`، `test_unpublished_branch_not_public_and_offering_rules`)؛ `test_phase30.py` (13 آزمون: `test_discount_create_and_duplication`، `test_discount_validate_endpoint`، `test_order_with_discount_code_applies_snapshot`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** تاریخچهٔ کامل و ترتیب زمانی در پروندهٔ مشاورهٔ کاربر (فاز ۷۰).
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### CASE-03 — انتقال بین شعب با حفظ سوابق

- **وضعیت اعلامی:** کد/اسکریپت آماده — شواهد عملیاتی محیط واقعی در انتظار است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/cases.py`، `backend/app/models/case.py`
- **API:** PATCH /api/v1/cases/{id} (تغییر شعبه) — سوابق حفظ می‌شود
- **تست خودکار:** `test_phase28.py` (15 آزمون: `test_unqualified_counselor_not_bookable`، `test_approved_credential_makes_counselor_bookable`، `test_rejected_credential_not_bookable`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** تست آکادمی موجود؛ سناریوی عملی کنترل دسترسی شعبهٔ مبدأ/مقصد در محیط واقعی (تختهٔ وظایف CASE-002).
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### CASE-04 — جست‌وجو و خروجی امن اطلاعات مراجعان

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/applicants.py`، `backend/app/services/audit.py`، `backend/alembic/versions/0054_case_search_indexes.py`
- **API:** GET /api/v1/applicants?q= — ایندکس 0054 برای حجم بالا + record_audit برای خروجی
- **تست خودکار:** `test_phase29.py` (15 آزمون: `test_clinic_slug_unique`، `test_branch_coordinates_validation`، `test_unpublished_branch_not_public_and_offering_rules`)؛ `test_phase90.py` (9 آزمون: `test_admin_sees_existing_cases`، `test_admin_created_case_is_immediately_visible`، `test_counselor_list_still_scoped`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** ثبت رویداد جست‌وجو/خروجی در Audit؛ آزمون مجوز در test_intake_access.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### CASE-05 — سناریوی کامل پذیرش تا ارجاع به مشاور

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/tests/test_phase27.py`، `backend/tests/test_phase28.py`، `backend/tests/test_phase29.py`
- **API:** سناریو ترکیبی از endpoints موارد CASE-01..03
- **تست خودکار:** `test_phase27.py` (13 آزمون: `test_builtin_rules_eicar_and_clean`، `test_scanner_status_shape`، `test_clamd_instream_protocol`)؛ `test_phase28.py` (15 آزمون: `test_unqualified_counselor_not_bookable`، `test_approved_credential_makes_counselor_bookable`، `test_rejected_credential_not_bookable`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** سناریو در سطح API با داده آزمایشی پوشش داده شده؛ اجرای نمایشی با دادهٔ واقعی در جلسهٔ تحویل.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

## ۵-۴ نوبت‌دهی و جلسات

### APPT-01 — تعریف خدمات، تعرفه و زمان‌های قابل رزرو

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/catalog.py`، `backend/app/api/v1/appointments.py`، `backend/app/models/catalog.py`
- **API:** GET/POST/PATCH /api/v1/specialties | /services | /schedules | GET /appointments/slots
- **تست خودکار:** `test_phase29.py` (15 آزمون: `test_clinic_slug_unique`، `test_branch_coordinates_validation`، `test_unpublished_branch_not_public_and_offering_rules`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** —
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### APPT-02 — رزرو نوبت و نگهداشت موقت ظرفیت

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/appointments.py`، `backend/app/api/v1/public.py`، `backend/app/services/booking_hold.py`، `backend/app/models/booking.py`
- **API:** POST /api/v1/public/booking-holds (نگهداشت ۱۰ دقیقه‌ای) | DELETE /public/booking-holds/{token} | POST /appointments
- **تست خودکار:** `test_booking_holds.py` (8 آزمون: `test_hold_created_and_slot_hidden`، `test_second_hold_same_slot_conflict_409`، `test_hold_expires_and_slot_freed`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** سقف ۵ نگهداشت هم‌زمان per-IP؛ جلوگیری از رزرو تکراری با hold؛ آزمون هم‌زمانی در تست‌ها.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### APPT-03 — ثبت حضور و برگزاری جلسه

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/appointments.py`، `backend/app/api/v1/sessions.py`، `backend/app/api/v1/payments.py`
- **API:** PATCH /api/v1/appointments/{id} (حضور) | POST /cases/{id}/sessions | POST /orders/{id}/payments + /payments/{auth}/verify
- **تست خودکار:** `test_phase29.py` (15 آزمون: `test_clinic_slug_unique`، `test_branch_coordinates_validation`، `test_unpublished_branch_not_public_and_offering_rules`)؛ `test_phase34.py` (19 آزمون: `test_b33_content_draft_hidden_public`، `test_b33_content_published_visible_and_topic_gate`، `test_b33_content_slug_dup_409`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** —
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### APPT-04 — یادآوری پیامکی زمان‌بندی‌شده

- **وضعیت اعلامی:** ناقص — بخش کد موجود، تکمیل باقی است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/services/notifications.py`، `backend/app/models/notification.py`
- **API:** ندارد
- **تست خودکار:** `test_notifications.py` (6 آزمون: `test_no_token_unauthorized`، `test_finalize_notifies_supervisors`، `test_level3_notifies_critical`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** تختهٔ وظایف BOOK-002 — زمان‌بند روزانه و کنترل خطای ارسال پیامک باقی است.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### APPT-05 — گزارش بهره‌برداری و ظرفیت مشاوران

- **وضعیت اعلامی:** ناقص — بخش کد موجود، تکمیل باقی است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/reports.py`
- **API:** GET /api/v1/reports/summary | GET /reports/admin-dashboard
- **تست خودکار:** `test_admin_dashboard.py` (5 آزمون: `test_admin_dashboard_access_matrix`، `test_admin_dashboard_shape`، `test_admin_dashboard_days_param`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** گزارش موجود؛ تطبیق با دادهٔ مبنا و تعریف KPI بهره‌وری نیازمند تأیید کارفرما (BOOK-003).
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

## ۵-۵ فرم‌ساز و فرم‌های تخصصی

### FORM-01 — فرم‌ساز پویا، انواع فیلد و اعتبارسنجی

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/forms.py`، `backend/app/models/forms.py`، `backend/app/api/v1/intake.py`
- **API:** GET/POST /api/v1/form-templates/admin | PUT /form-templates/admin/{id} | POST /consultation-requests/{id}/intake/finalize
- **تست خودکار:** `test_form_rules_v24.py` (8 آزمون: `test_persian_digits_are_normalized_on_create_and_patch`، `test_invalid_phone_rejected_at_finalize`، `test_invalid_national_id_check_digit_rejected`)؛ `test_multi_forms.py` (6 آزمون: `test_forms_list_contains_three_registered_forms`، `test_form_definition_by_code_and_unknown_404`، `test_telephone_intake_form_full_cycle`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** اعتبارسنجی: رقم فارسی، کد ملی checksum، بازهٔ سن، گزینه‌های select، سقف طول.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### FORM-02 — نسخه‌بندی فرم و گردش چندمرحله‌ای

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/models/forms.py`، `backend/app/api/v1/forms.py`، `docs/multi-forms-and-bpmn.md`
- **API:** PUT /form-templates/admin/{id} (نسخهٔ جدید) | GET /forms/{form_code}
- **تست خودکار:** `test_multi_forms.py` (6 آزمون: `test_forms_list_contains_three_registered_forms`، `test_form_definition_by_code_and_unknown_404`، `test_telephone_intake_form_full_cycle`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** حفظ پاسخ‌های نسخهٔ قدیم + رفتار نسخهٔ جدید؛ مستند BPMN در docs.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### FORM-03 — تکمیل و تأیید مجموعه ۱۳ فرم استاندارد

- **وضعیت اعلامی:** ناقص — بخش کد موجود، تکمیل باقی است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/tests/test_form_rules_v24.py`، `docs/multi-forms-and-bpmn.md`
- **API:** GET /api/v1/forms | GET /forms/{form_code}
- **تست خودکار:** `test_multi_forms.py` (6 آزمون: `test_forms_list_contains_three_registered_forms`، `test_form_definition_by_code_and_unknown_404`، `test_telephone_intake_form_full_cycle`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** کتابخانهٔ فرم‌های استاندارد رز (تختهٔ وظایف FORM-002 «آماده شروع») — فهرست نهایی ۱۳ فرم نیازمند تأیید متخصص/کارفرما.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### FORM-04 — امضای دیجیتال و مقایسه طولی نتایج

- **وضعیت اعلامی:** نیازمند تصمیم کارفرما (دامنه/هزینه)
- **Commit:** ندارد
- **فایل‌های تغییرکرده:** —
- **API:** ندارد
- **تست خودکار:** ندارد
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** طبق سند وضعیت فعلی «نیازمند توسعه»؛ نیازمند تصمیم دامنه/هزینه کارفرما (تختهٔ وظایف FORM-003).
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

## ۵-۶ آزمون‌های روان‌شناختی

### TEST-01 — موتور آزمون، ثبت پاسخ و محاسبه نمره سمت سرور

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶<br>[`c8e2a4b`](https://github.com/sjalilvand/special-spoon/commit/c8e2a4b46893de156c44579f25d58cefd91fc131) — feat(phase98): بازسازی بانک آزمون با کلیدهای امید مهر
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/psych_tests.py`، `backend/app/api/v1/assessments.py`، `backend/psych_seed/`
- **API:** GET /api/v1/psych-tests | POST /psych-tests/{slug}/attempts | POST /attempts/{id}/answers | نمره‌دهی سمت سرور
- **تست خودکار:** `test_phase50_bank.py` (9 آزمون: `test_reference_22_codes_present_with_exact_counts`، `test_seed_options_and_bands_consistent`، `test_raven_images_exist_for_all_items`)؛ `test_phase65_result_report.py` (5 آزمون: `test_phase65_synthesized_report_without_scales`، `test_phase65_dominant_with_three_scales`، `test_phase65_seeded_scales_still_win`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** پاسخ صحیح هرگز به کلاینت نمی‌رود؛ ۴۱ آزمون در کاتالوگ پس از فاز ۹۸.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### TEST-02 — گزارش نتایج، مقیاس‌ها و تفسیرها

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶<br>[`c8e2a4b`](https://github.com/sjalilvand/special-spoon/commit/c8e2a4b46893de156c44579f25d58cefd91fc131) — feat(phase98): بازسازی بانک آزمون با کلیدهای امید مهر
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/services/psych_report.py`، `backend/psych_seed/scales.json`
- **API:** GET /api/v1/assessments/{id}/report | POST /assessments/{id}/print
- **تست خودکار:** `test_phase65_result_report.py` (5 آزمون: `test_phase65_synthesized_report_without_scales`، `test_phase65_dominant_with_three_scales`، `test_phase65_seeded_scales_still_win`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** scales.json سلسله‌مراتبی عامل→وجه با تفسیر فارسی (+۴٬۸۸۹ خط فاز ۹۸).
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### TEST-03 — نسخه‌بندی سؤال‌ها، کلیدها، هنجارها و تفسیرها

- **وضعیت اعلامی:** ناقص — بخش کد موجود، تکمیل باقی است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶<br>[`c8e2a4b`](https://github.com/sjalilvand/special-spoon/commit/c8e2a4b46893de156c44579f25d58cefd91fc131) — feat(phase98): بازسازی بانک آزمون با کلیدهای امید مهر
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/models/psych_test.py`، `backend/app/api/v1/psych_tests.py`
- **API:** PATCH /api/v1/psych-tests/{id} | snapshot نسخه در هر اجرا
- **تست خودکار:** `test_phase50_bank.py` (9 آزمون: `test_reference_22_codes_present_with_exact_counts`، `test_seed_options_and_bands_consistent`، `test_raven_images_exist_for_all_items`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** snapshot نسخهٔ ابزار در نتیجه موجود؛ نسخه‌بندی رسمی هنجارها نیازمند تکمیل (تختهٔ وظایف TEST-002).
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### TEST-04 — اعتبار علمی/حقوقی کلیدها و هنجارها

- **وضعیت اعلامی:** نیازمند تصمیم کارفرما (دامنه/هزینه)
- **Commit:** ندارد
- **فایل‌های تغییرکرده:** —
- **API:** ندارد
- **تست خودکار:** ندارد
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** شرط تحویل سند: تأیید متخصص صاحب‌صلاحیت (کلیدهای «امید مهر»)؛ کار برنامه‌نویسی نیست — در انتظار اقدام کارفرما (تختهٔ وظایف TEST-001 «متوقف‌شده — منتظر کارفرما»).
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### TEST-05 — تکمیل MSQ-19 و OSIPOW-60 در صورت توافق

- **وضعیت اعلامی:** ناقص — بخش کد موجود، تکمیل باقی است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶<br>[`c8e2a4b`](https://github.com/sjalilvand/special-spoon/commit/c8e2a4b46893de156c44579f25d58cefd91fc131) — feat(phase98): بازسازی بانک آزمون با کلیدهای امید مهر
- **فایل‌های تغییرکرده/مربوطه:** `backend/psych_seed/`، `backend/tests/test_phase50_bank.py`
- **API:** GET /api/v1/public/psych-tests
- **تست خودکار:** `test_phase50_bank.py` (9 آزمون: `test_reference_22_codes_present_with_exact_counts`، `test_seed_options_and_bands_consistent`، `test_raven_images_exist_for_all_items`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** طبق وضعیت فعلی: دو آزمون برنامهٔ سازمانی نفت پارس در بانک موجود اما انتشار/فعال‌سازی و آزمون انتهابه‌انتها باقی است (تختهٔ وظایف TEST-004).
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### TEST-06 — گردش تخصیص آزمون تا تأیید کارشناس

- **وضعیت اعلامی:** ناقص — بخش کد موجود، تکمیل باقی است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶<br>[`94c112f`](https://github.com/sjalilvand/special-spoon/commit/94c112f3940bbe44a82f899ab99264abeb90ad00) — feat(phase74): RBAC انتهابه‌انتها + ایزوله‌سازی دادهٔ سازمان
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/org_programs.py`، `backend/app/api/v1/org_exam_results.py`، `backend/app/services/`
- **API:** GET/POST /api/v1/org-programs | GET /org-exam-results
- **تست خودکار:** `test_phase49_processes.py` (8 آزمون: `test_create_process_rejects_bad_xml`، `test_create_process_and_version_one`، `test_new_version_archives_previous_published`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** تخصیص و نتیجه در برنامه‌های سازمانی موجود؛ گردش تأیید کارشناس نیازمند نمایش سناریو در محیط واقعی.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

## ۵-۷ آکادمی، دوره‌ها و فروش آموزش

### ACAD-01 — تعریف دوره، جلسه، ثبت‌نام و سفارش

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶<br>[`f675c43`](https://github.com/sjalilvand/special-spoon/commit/f675c43b193ccdef4fe70892adedf6bfa0fe7be2) — feat(phase86): ویترین آکادمی رز + سبد + درگاه + ویدیو
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/learning.py`، `backend/app/models/learning.py`، `backend/app/api/v1/academy.py`
- **API:** POST /api/v1/courses | POST /courses/{id}/sessions | POST /public/courses/{slug}/enroll | GET /academy/courses
- **تست خودکار:** `test_phase34.py` (19 آزمون: `test_b33_content_draft_hidden_public`، `test_b33_content_published_visible_and_topic_gate`، `test_b33_content_slug_dup_409`)؛ `test_phase50_bank.py` (9 آزمون: `test_reference_22_codes_present_with_exact_counts`، `test_seed_options_and_bands_consistent`، `test_raven_images_exist_for_all_items`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** —
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### ACAD-02 — بارگذاری چند فایل برای هر جلسه (الزام کلیدی)

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** فاز ۱۰۰ — کامیت این تحویل (feat: ACAD-02)
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/models/learning.py`، `backend/app/api/v1/academy.py`، `backend/alembic/versions/0056_course_session_files.py`، `backend/tests/test_phase100_session_files.py`
- **API:** POST /api/v1/academy/courses/{id}/sessions/{sid}/files (multipart چندفایلی) | GET …/files | GET /academy/session-files/{fid}/download | PATCH/DELETE /academy/session-files/{fid}
- **تست خودکار:** `test_phase100_session_files.py` (11 آزمون: `test_upload_multiple_files_at_once`، `test_kind_guessed_from_mime_when_not_given`، `test_purchased_user_lists_and_downloads_all_files`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** فاز ۱۰۰ — در همین تحویل پیاده‌سازی شد: چند فایل مستقل (ویدئو/صوت/PDF/جزوه/زیرنویس/تمرین) با خط لولهٔ امن B39، کنترل دسترسی هر بار (رایگان/ثبت‌نام فعال/انتشار پلکانی)، قرنطینه، Audit و ۱۱ آزمون سبز.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### ACAD-03 — پشتیبانی فایل ویدئو، صوت، PDF، جزوه و تمرین

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** فاز ۱۰۰ — کامیت این تحویل (feat: ACAD-02)
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/academy.py`، `backend/app/services/av_scan.py`
- **API:** همان endpoints ACAD-02 — انواع مجاز: video/audio/pdf/handout/subtitle/exercise/other
- **تست خودکار:** `test_phase100_session_files.py` (11 آزمون: `test_upload_multiple_files_at_once`، `test_kind_guessed_from_mime_when_not_given`، `test_purchased_user_lists_and_downloads_all_files`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** در همین تحویل: whitelist وایدِ جلسه برای mime ویدئو/صوت/زیرنویس (فهرست اسناد پرونده دست‌نخورده ماند)؛ نمونهٔ هر نوع در تست‌ها.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### ACAD-04 — کنترل دسترسی محتوای خریداری‌شده

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶<br>[`f675c43`](https://github.com/sjalilvand/special-spoon/commit/f675c43b193ccdef4fe70892adedf6bfa0fe7be2) — feat(phase86): ویترین آکادمی رز + سبد + درگاه + ویدیو
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/academy.py`، `backend/app/services/learning.py`
- **API:** GET /academy/videos/{session_id} (فقط واجد شرط) | GET /academy/courses/{id}/sessions/{sid}/files
- **تست خودکار:** `test_phase100_session_files.py` (11 آزمون: `test_upload_multiple_files_at_once`، `test_kind_guessed_from_mime_when_not_given`، `test_purchased_user_lists_and_downloads_all_files`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** مسیر منفی: بدون خرید ۴۰۳ (تست سبز)؛ ویدیوی فاز ۸۶ با همان قاعده.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### ACAD-05 — ثبت پیشرفت، آزمون آموزشی و گواهی

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶<br>[`f675c43`](https://github.com/sjalilvand/special-spoon/commit/f675c43b193ccdef4fe70892adedf6bfa0fe7be2) — feat(phase86): ویترین آکادمی رز + سبد + درگاه + ویدیو
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/models/learning.py`، `backend/app/api/v1/learning.py`، `backend/app/services/learning.py`
- **API:** POST /academy/videos/{sid}/watched | GET/POST /exams | POST /exams/{id}/attempts | گواهی خودکار پس از قبولی
- **تست خودکار:** `test_phase34.py` (19 آزمون: `test_b33_content_draft_hidden_public`، `test_b33_content_published_visible_and_topic_gate`، `test_b33_content_slug_dup_409`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** صدور گواهی idempotent با شمارهٔ جلالی یکتا (B36).
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### ACAD-06 — مسیر خرید تا مشاهده محتوا

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶<br>[`f675c43`](https://github.com/sjalilvand/special-spoon/commit/f675c43b193ccdef4fe70892adedf6bfa0fe7be2) — feat(phase86): ویترین آکادمی رز + سبد + درگاه + ویدیو
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/academy.py`، `backend/app/services/payments.py`، `backend/app/models/payment.py`
- **API:** POST /academy/checkout | POST /academy/orders/{id}/pay | POST /payments/{auth}/verify → فعال‌سازی ثبت‌نام → GET /academy/videos/{sid}
- **تست خودکار:** `test_phase34.py` (19 آزمون: `test_b33_content_draft_hidden_public`، `test_b33_content_published_visible_and_topic_gate`، `test_b33_content_slug_dup_409`)؛ `test_phase100_session_files.py` (11 آزمون: `test_upload_multiple_files_at_once`، `test_kind_guessed_from_mime_when_not_given`، `test_purchased_user_lists_and_downloads_all_files`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** سبد = یک سفارش/یک پرداخت؛ دورهٔ رایگان فعال‌سازی فوری؛ snapshot قیمت (B07). نمایش ویدئویی سناریو در محیط واقعی در انتظار.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

## ۵-۸ مالی، پرداخت و تسویه

### FIN-01 — سفارش، پرداخت، فاکتور، کیف پول و تخفیف

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/payments.py`، `backend/app/api/v1/wallet.py`، `backend/app/api/v1/discounts.py`، `backend/app/api/v1/accounting.py`، `backend/app/services/payments.py`
- **API:** GET/POST /api/v1/orders | POST /orders/{id}/payments | POST /payments/{auth}/verify | GET/POST /wallet/topup | POST /discounts
- **تست خودکار:** `test_phase34.py` (19 آزمون: `test_b33_content_draft_hidden_public`، `test_b33_content_published_visible_and_topic_gate`، `test_b33_content_slug_dup_409`)؛ `test_phase30.py` (13 آزمون: `test_discount_create_and_duplication`، `test_discount_validate_endpoint`، `test_order_with_discount_code_applies_snapshot`)؛ `test_phase31.py` (18 آزمون: `test_chart_of_accounts_seeded`، `test_create_custom_account_and_duplicate`، `test_manual_entry_balanced_ok`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** —
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### FIN-02 — بازپرداخت و ثبت حسابداری

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/refunds.py`، `backend/app/services/refunds.py`، `backend/app/services/accounting.py`
- **API:** POST /api/v1/refund-requests | POST /refund-requests/{id}/review | سند متوازن Dr 1101/Cr 1104
- **تست خودکار:** `test_phase33.py` (14 آزمون: `test_topic_create_slug_unique_and_validation`، `test_topic_hierarchy_parent_and_cycle`، `test_topic_delete_rules`)؛ `test_phase34.py` (19 آزمون: `test_b33_content_draft_hidden_public`، `test_b33_content_published_visible_and_topic_gate`، `test_b33_content_slug_dup_409`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** —
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### FIN-03 — جلوگیری از پرداخت/ثبت تکراری (Idempotency)

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/idempotency.py`، `backend/app/services/idempotency.py`، `backend/app/models/idempotency.py`
- **API:** هدر Idempotency-Key روی POST مالی | GET /api/v1/idempotency-keys | POST /idempotency-keys/purge
- **تست خودکار:** `test_phase42_idempotency.py` (17 آزمون: `test_order_replay_same_key_same_body`، `test_order_key_conflict_with_different_body`، `test_key_conflict_across_endpoints`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** آزمون درخواست تکراری و اثبات عدم ثبت دوباره سبز؛ TTL pending=600s.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### FIN-04 — مغایرت‌گیری درگاه و بستن دوره مالی

- **وضعیت اعلامی:** ناقص — بخش کد موجود، تکمیل باقی است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/accounting.py`، `backend/app/services/accounting.py`
- **API:** GET /api/v1/reports/financial-reconciliation | GET /reports/trial-balance | GET /settlements
- **تست خودکار:** `test_phase33.py` (14 آزمون: `test_topic_create_slug_unique_and_validation`، `test_topic_hierarchy_parent_and_cycle`، `test_topic_delete_rules`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** گزارش مغایرت‌گیری مالی و تراز آزمایشی و صورت‌حساب دوره‌ای (B21-plus) موجود؛ تطبیق با دادهٔ واقعی درگاه بانکی و بستن دورهٔ مالی رسمی باقی است (تختهٔ وظایف FIN-002).
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### FIN-05 — تسویه مشاور با تأیید مالی

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/services/settlements.py`، `backend/app/api/v1/accounting.py`
- **API:** POST /api/v1/settlements | POST /settlements/{id}/settle (سند متوازن Dr 1101/Cr 1104) — تسویهٔ مجدد ۴۰۹
- **تست خودکار:** `test_phase33.py` (14 آزمون: `test_topic_create_slug_unique_and_validation`، `test_topic_hierarchy_parent_and_cycle`، `test_topic_delete_rules`)؛ `test_phase34.py` (19 آزمون: `test_b33_content_draft_hidden_public`، `test_b33_content_published_visible_and_topic_gate`، `test_b33_content_slug_dup_409`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** محاسبه، گردش تأیید و خروجی در تست‌ها؛ اجرای واقعی با تأیید مسئول مالی در جلسهٔ پذیرش.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

## ۵-۹ گفت‌وگو، پیام‌رسانی و تماس

### MSG-01 — گفت‌وگو و اعلان‌ها

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/chat.py`، `backend/app/api/v1/notifications.py`، `backend/app/services/notifications.py`
- **API:** GET/POST /api/v1/chat/conversations | GET /chat/conversations/{id}/messages | GET /notifications + /unread-count
- **تست خودکار:** `test_notifications.py` (6 آزمون: `test_no_token_unauthorized`، `test_finalize_notifies_supervisors`، `test_level3_notifies_critical`)؛ `test_phase27.py` (13 آزمون: `test_builtin_rules_eicar_and_clean`، `test_scanner_status_shape`، `test_clamd_instream_protocol`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** —
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### MSG-02 — تفکیک گفت‌وگوی پشتیبانی از گفت‌وگوی بالینی

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/support.py`، `backend/app/api/v1/chat.py`، `backend/app/models/support.py`
- **API:** POST /api/v1/complaints | GET/POST /sessions/{id}/survey | مکالمهٔ بالینی مقید به پرونده/دسترسی
- **تست خودکار:** `test_notifications.py` (6 آزمون: `test_no_token_unauthorized`، `test_finalize_notifies_supervisors`، `test_level3_notifies_critical`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** مالک مکالمه و مجوز دسترسی در مدل chat کنترل می‌شود.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### MSG-03 — SMS، ایمیل و صف ارسال

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/services/notifications.py`، `backend/app/services/email_outbox.py`، `backend/app/api/v1/email_outbox.py`
- **API:** GET /api/v1/email-outbox | POST /email-outbox/process — تلاش مجدد با سقف sms_max_attempts=5
- **تست خودکار:** `test_notifications.py` (6 آزمون: `test_no_token_unauthorized`، `test_finalize_notifies_supervisors`، `test_level3_notifies_critical`)؛ `test_phase27.py` (13 آزمون: `test_builtin_rules_eicar_and_clean`، `test_scanner_status_shape`، `test_clamd_instream_protocol`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** ⚠ ناسازگاری شناخته‌شده: تست phase27 امضای قدیمی «Rosepsy» را انتظار دارد و امضای فعلی پس از برندینگ «رز دکتر» است — ردیف باز (نیازمند اصلاح تست/برند).
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### MSG-04 — تماس و تاریخچه ارتباط

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/calls.py`
- **API:** POST /api/v1/calls/start | POST /calls/{id}/answer | /decline | /end
- **تست خودکار:** ندارد
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** ثبت رویداد تماس در دیتابیس؛ سناریوی نمایشی در محیط واقعی در انتظار.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### MSG-05 — نگهداری، بایگانی و حذف امن پیام‌ها

- **وضعیت اعلامی:** ناقص — بخش کد موجود، تکمیل باقی است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/models/chat.py`، `backend/app/services/public_chat.py`
- **API:** ندارد
- **تست خودکار:** ندارد
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** سیاست نگهداری/حذف پیام نیازمند مصوبه و پیاده‌سازی (تختهٔ وظایف CHAT-002).
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

## ۵-۱۰ هوش مصنوعی و دستیارها

### AI-01 — معماری Agent/Provider، ابزارها و نشست‌ها

- **وضعیت اعلامی:** ناقص — بخش کد موجود، تکمیل باقی است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/services/agent/`، `backend/app/services/ai_assistant.py`، `backend/app/api/v1/ai.py`، `docs/phase53-agent.md`
- **API:** GET /api/v1/ai/config | POST /ai/chat
- **تست خودکار:** ندارد
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** معماری Provider/Agent/ابزار مستند در docs/phase53-agent.md؛ نمودار رسمی و سناریوی اجرای امن در محیط پذیرش در انتظار.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### AI-02 — دستیارهای مجزا برای مراجع، مشاور و مدیر

- **وضعیت اعلامی:** ناقص — بخش کد موجود، تکمیل باقی است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/services/ai_assistant.py`، `backend/app/models/ai.py`
- **API:** POST /api/v1/ai/chat (نقش‌محور)
- **تست خودکار:** ندارد
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** جداسازی نقش/داده هر دستیار نیازمند آزمون منفی نمایشی.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### AI-03 — پایگاه دانش و نسخه‌بندی Prompt

- **وضعیت اعلامی:** ناقص — بخش کد موجود، تکمیل باقی است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/services/ai_assistant.py`، `backend/app/models/ai.py`
- **API:** ندارد
- **تست خودکار:** ندارد
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** تختهٔ وظایف AI-002 — مدیریت مصرف/نسخه‌بندی آماده شروع.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### AI-04 — سقف مصرف، هزینه و سهمیه کاربران

- **وضعیت اعلامی:** ناقص — بخش کد موجود، تکمیل باقی است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/services/ai_assistant.py`، `backend/app/core/config.py`
- **API:** ندارد
- **تست خودکار:** ندارد
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** —
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### AI-05 — ارزیابی کیفیت و جلوگیری از نشت داده

- **وضعیت اعلامی:** ناقص — بخش کد موجود، تکمیل باقی است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/services/ai_assistant.py`، `backend/app/services/case_access.py`
- **API:** POST /api/v1/ai/chat — دسترسی ابزارها با RBAC
- **تست خودکار:** `test_access_matrix.py` (4 آزمون: `test_unauthenticated_gets_401_on_protected`، `test_rbac_denials`، `test_rbac_allows`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** مجموعه سناریوهای ارزیابی پاسخ و تست نشت داده بین کاربران باید ارائه شود.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### AI-06 — سیاست استفاده از داده بالینی و هشدارهای ایمنی

- **وضعیت اعلامی:** ناقص — بخش کد موجود، تکمیل باقی است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `docs/security.md`
- **API:** ندارد
- **تست خودکار:** ندارد
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** سیاست مصوب کارفرما لازم است؛ «عدم استفاده از خروجی AI به‌عنوان تشخیص قطعی» باید در UI/سیاست درج شود.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

## ۵-۱۱ شعب و سازمان‌ها

### ORG-01 — تعریف شعب، سازمان‌ها و قراردادها

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/branches.py`، `backend/app/api/v1/organizations.py`، `backend/app/models/branch.py`، `backend/app/models/org_contract.py`
- **API:** GET/POST/PATCH /api/v1/clinics | GET/POST/PATCH /organizations | GET /org/units | GET /provinces
- **تست خودکار:** `test_phase33.py` (14 آزمون: `test_topic_create_slug_unique_and_validation`، `test_topic_hierarchy_parent_and_cycle`، `test_topic_delete_rules`)؛ `test_phase34.py` (19 آزمون: `test_b33_content_draft_hidden_public`، `test_b33_content_published_visible_and_topic_gate`، `test_b33_content_slug_dup_409`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** —
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### ORG-02 — محدودسازی داده و دسترسی در سطح شعبه

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶<br>[`94c112f`](https://github.com/sjalilvand/special-spoon/commit/94c112f3940bbe44a82f899ab99264abeb90ad00) — feat(phase74): RBAC انتهابه‌انتها + ایزوله‌سازی دادهٔ سازمان
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/org_exam_results.py`، `backend/app/services/case_access.py`، `backend/app/api/v1/cases.py`
- **API:** GET /api/v1/clinics (ایزوله‌سازی مرکز) | GET /org-exam-results
- **تست خودکار:** `test_access_matrix.py` (4 آزمون: `test_unauthenticated_gets_401_on_protected`، `test_rbac_denials`، `test_rbac_allows`)؛ `test_phase71_rbac.py` (9 آزمون: `test_menu_catalog_has_all_menus`، `test_default_seed_replicates_current_menus`، `test_system_admin_menu_permissions_full`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** ایزوله‌سازی دادهٔ سازمان در فاز ۷۴؛ آزمون مشاهده‌نشدن شعبهٔ دیگر در تست‌های دسترسی.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### ORG-03 — هشدار انقضای قرارداد و گزارش شعب

- **وضعیت اعلامی:** ناقص — بخش کد موجود، تکمیل باقی است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/organizations.py`، `backend/app/models/org_contract.py`
- **API:** ندارد
- **تست خودکار:** ندارد
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** تختهٔ وظایف BRANCH-001.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

## ۵-۱۲ داشبورد و گزارش‌گیری

### RPT-01 — داشبوردها و گزارش‌ساز

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/reports.py`، `frontend/src/pages/AdminDashboard.tsx`، `frontend/src/pages/ReportBuilder.tsx`
- **API:** GET /api/v1/reports/summary | GET /reports/admin-dashboard | POST /assessments/{id}/print
- **تست خودکار:** `test_admin_dashboard.py` (5 آزمون: `test_admin_dashboard_access_matrix`، `test_admin_dashboard_shape`، `test_admin_dashboard_days_param`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** نمونهٔ گزارش با فیلتر در تست‌ها؛ تأیید بصری کارفرما در انتظار.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### RPT-02 — تطبیق گزارش‌ها با داده پایگاه داده

- **وضعیت اعلامی:** ناقص — بخش کد موجود، تکمیل باقی است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/reports.py`
- **API:** همان endpoints RPT-01
- **تست خودکار:** `test_admin_dashboard.py` (5 آزمون: `test_admin_dashboard_access_matrix`، `test_admin_dashboard_shape`، `test_admin_dashboard_days_param`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** کوئری مبنای محاسبه در کد؛ نمونهٔ تطبیق عدد با دادهٔ واقعی در جلسهٔ پذیرش (تختهٔ وظایف REP-001).
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### RPT-03 — خروجی Excel/PDF

- **وضعیت اعلامی:** ناقص — بخش کد موجود، تکمیل باقی است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/reports.py`، `backend/app/services/excel_import.py`، `docs/excel-templates/`
- **API:** خروجی Excel از پنل (openpyxl) | POST /assessments/{id}/print (PDF)
- **تست خودکار:** ندارد
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** آزمون صحت ستون‌ها/جمع‌ها برای همهٔ گزارش‌ها باقی است.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### RPT-04 — کنترل دسترسی گزارش‌ها و KPIها

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶<br>[`a412bcf`](https://github.com/sjalilvand/special-spoon/commit/a412bcf9ae9db207db6c8b24fb00e18d522d0340) — feat(phase71): ماتریس RBAC منو (view/read/edit)<br>[`94c112f`](https://github.com/sjalilvand/special-spoon/commit/94c112f3940bbe44a82f899ab99264abeb90ad00) — feat(phase74): RBAC انتهابه‌انتها + ایزوله‌سازی دادهٔ سازمان
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/reports.py`، `backend/app/core/menu_access.py`
- **API:** GET /api/v1/reports/* (require_roles + ماتریس منو)
- **تست خودکار:** `test_access_matrix.py` (4 آزمون: `test_unauthenticated_gets_401_on_protected`، `test_rbac_denials`، `test_rbac_allows`)؛ `test_phase71_rbac.py` (9 آزمون: `test_menu_catalog_has_all_menus`، `test_default_seed_replicates_current_menus`، `test_system_admin_menu_permissions_full`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** ⚠ یافتهٔ باز: تست phase33 انتظار ۴۰۳ برای پذیرش/مشاور در گزارش مطالبات سازمان دارد و ۲۰۰ می‌گیرد — مغایرت رفتار ماتریس فاز ۷۴ با تست قدیمی؛ نیازمند تعیین تکلیف (بند شواهد امنیتی).
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

## ۵-۱۳ وب‌سایت عمومی و فراخوان

### WEB-01 — صفحات عمومی خدمات، شعب، مشاوران و دوره‌ها

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶<br>[`f675c43`](https://github.com/sjalilvand/special-spoon/commit/f675c43b193ccdef4fe70892adedf6bfa0fe7be2) — feat(phase86): ویترین آکادمی رز + سبد + درگاه + ویدیو<br>[`452d65a`](https://github.com/sjalilvand/special-spoon/commit/452d65a559233ba6cabf70d8253b94f238be6403) — feat(phase94): جدول ثبت‌نام‌شدگان + هم‌راستایی rosedoctor.ir
- **فایل‌های تغییرکرده/مربوطه:** `site/index.html`، `site/`، `backend/app/api/v1/public.py`، `backend/app/api/v1/site_content.py`، `backend/app/api/v1/academy.py`
- **API:** GET /api/v1/public/counselors | GET /public/services | GET /public/clinics-map | GET /academy/courses (عمومی)
- **تست خودکار:** `test_phase89.py` (8 آزمون: `test_farakhan_meta_issues_one_hour_session`، `test_farakhan_submit_without_session_rejected`، `test_farakhan_submit_with_stale_session_rejected`)؛ `test_phase90.py` (9 آزمون: `test_admin_sees_existing_cases`، `test_admin_created_case_is_immediately_visible`، `test_counselor_list_still_scoped`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** دسکتاپ/موبایل (ریسپانسیو)؛ نسخهٔ ساخت در فاز ۹۸ مستقر شده است.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### WEB-02 — فرم درخواست/ثبت‌نام و اعتبارسنجی

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶<br>[`591510c`](https://github.com/sjalilvand/special-spoon/commit/591510cbb1e40a4bc15e339c62d04ad890c44425) — feat(phase88): فراخوان همکاری + کپچا<br>[`dcebbed`](https://github.com/sjalilvand/special-spoon/commit/dcebbed4b041a03621faa9de5e5e1279cdbab926) — feat(phase89): نشست یک‌ساعتهٔ فراخوان + اصلاح ثبت پرونده<br>[`ccb327f`](https://github.com/sjalilvand/special-spoon/commit/ccb327f97879de2834930faeca685b5bdf18d51d) — feat(phase91): خطاهای ساختاریافتهٔ فارسی + تقویم جلالی<br>[`c9d1e58`](https://github.com/sjalilvand/special-spoon/commit/c9d1e5885b77abceacf653305bd5be1f77271eba) — feat(phase93): کنترل کد ملی + منع تکراری
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/farakhan.py`، `backend/app/services/farakhan_validation.py`، `site/`
- **API:** GET /api/v1/farakhan/meta | GET /farakhan/captcha | POST /farakhan/submissions | GET /farakhan/check-national-code
- **تست خودکار:** `test_phase91.py` (9 آزمون: `test_happy_path_with_three_files`، `test_persian_filenames_ok`، `test_same_national_code_second_submit_blocked`)؛ `test_phase92.py` (8 آزمون: `test_422_rejection_is_logged_with_field_map`، `test_successful_submit_is_logged_with_tracking_code`، `test_session_expired_422_is_logged`)؛ `test_phase93.py` (11 آزمون: `test_national_code_checksum_enforced`، `test_national_code_repdigit_rejected`، `test_national_code_persian_digits_normalized`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** کپچای ریاضی، checksum کد ملی، سن ۱۸–۸۰، منع تکراری (ایندکس یکتا 0055).
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### WEB-03 — گردش تأیید/رد درخواست‌ها

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶<br>[`591510c`](https://github.com/sjalilvand/special-spoon/commit/591510cbb1e40a4bc15e339c62d04ad890c44425) — feat(phase88): فراخوان همکاری + کپچا
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/farakhan.py`، `frontend/src/pages/`
- **API:** GET /api/v1/farakhan/submissions (پنل) | تغییر وضعیت تأیید/رد
- **تست خودکار:** `test_phase94.py` (6 آزمون: `test_public_list_requires_no_auth`، `test_submission_appears_in_public_table_without_sensitive_fields`، `test_public_list_newest_first`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** جدول ثبت‌نام‌شدگان و وضعیت‌ها در پنل (فاز ۹۴).
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### WEB-04 — SEO فنی: Canonical، Open Graph، robots و sitemap

- **وضعیت اعلامی:** انجام‌شده (کد فاز ۱۰۱) — پذیرش نهایی پس از سناریوی محیط پذیرش و فعال‌سازی TLS
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶<br>[`452d65a`](https://github.com/sjalilvand/special-spoon/commit/452d65a559233ba6cabf70d8253b94f238be6403) — feat(phase94): جدول ثبت‌نام‌شدگان + هم‌راستایی rosedoctor.ir<br>[`3dbcdd8`](https://github.com/sjalilvand/special-spoon/commit/3dbcdd8) — feat(seo): متای صفحه‌به‌صفحه + JSON-LD + sitemap پویا + مبنای https
- **فایل‌های تغییرکرده/مربوطه:** `site/src/seo.ts` (جدید)، `site/index.html`، `site/public/robots.txt`، `site/public/sitemap.xml`، `site/package.json`، `deploy/gen_sitemap.mjs` (جدید)، `deploy/rosepsy-server-native.ps1` (هدر X-Robots-Tag)، `frontend/index.html`، متای ۹ صفحهٔ عمومی + noindex روی ۴ صفحهٔ خصوصی
- **API:** GET /robots.txt | GET /sitemap.xml (پویا: /specialist/{id} از GET /api/v1/public/counselors + /academy/c/{slug} از GET /api/v1/academy/courses)
- **تست خودکار:** ندارد — وارسی بیلد: `tsc --noEmit` سبز + `vite build` + اجرای `gen_sitemap.mjs` (مسیر fail-soft تأیید شد: ۷ نشانی ثابت در نبود API)
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از فعال‌سازی TLS و ثبت در Search Console (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** canonical/OG/Twitter روی همهٔ صفحات عمومی تعمیم یافت؛ JSON-LD ثابت (MedicalBusiness/WebSite) در index + پویا (Course/Person) در صفحات داده‌ای؛ sitemap پس از هر build از API تغذیه می‌شود؛ مبنای نشانی‌ها https است — تا فعال‌سازی TLS (SEC-05) ثبت در موتور جست‌وجو آغاز نشود. گزارش ابزار (Search Console/PageSpeed) پس از استقرار این نسخه در WEB-06 ثبت می‌شود.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### WEB-05 — CMS و کنترل انتشار محتوا

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/site_content.py`، `backend/app/models/site_content.py`
- **API:** GET /api/v1/site-content/public | GET /site-content/admin | PUT /site-content/admin/{page_key}
- **تست خودکار:** `test_phase89.py` (8 آزمون: `test_farakhan_meta_issues_one_hour_session`، `test_farakhan_submit_without_session_rejected`، `test_farakhan_submit_with_stale_session_rejected`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** نقش نویسنده/ناشر در گیت منو (SYSTEM_ADMIN/ORG_MANAGER)؛ گردش سه‌نقشی اختصاصی نیازمند تصمیم دامنه.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### WEB-06 — بررسی ایندکس و خطاهای صفحات

- **وضعیت اعلامی:** کد/اسکریپت آماده — شواهد عملیاتی محیط واقعی در انتظار است
- **Commit:** ندارد
- **فایل‌های تغییرکرده/مربوطه:** `docs/`
- **API:** ندارد
- **تست خودکار:** ندارد
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** گزارش crawl خارج از دامنهٔ مخزن — نیازمند اجرا روی rosedoctor.ir و ثبت گزارش.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

## ۵-۱۴ اپلیکیشن موبایل

### MOB-01 — اسکلت اولیه و ورود/نشست

- **وضعیت اعلامی:** انجام‌نشده — نیازمند توسعه (طبق فازبندی سند)
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `mobile/`، `android/`
- **API:** اتصال به /api/v1/auth/* (طراحی)
- **تست خودکار:** ندارد
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** طبق سند وضعیت فعلی: نیازمند توسعه (فاز ۷ سند) — تختهٔ وظایف MOB-001.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### MOB-02 — اتصال کامل به API و پروفایل/نوبت/اعلان

- **وضعیت اعلامی:** انجام‌نشده — نیازمند توسعه (طبق فازبندی سند)
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `mobile/`
- **API:** —
- **تست خودکار:** ندارد
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** —
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### MOB-03 — قابلیت‌های مشاور و مراجع

- **وضعیت اعلامی:** انجام‌نشده — نیازمند توسعه (طبق فازبندی سند)
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `mobile/`
- **API:** —
- **تست خودکار:** ندارد
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** —
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### MOB-04 — پرداخت موبایلی و اعلان Push

- **وضعیت اعلامی:** انجام‌نشده — نیازمند توسعه (طبق فازبندی سند)
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `mobile/`
- **API:** —
- **تست خودکار:** ندارد
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** —
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### MOB-05 — آزمون امنیت دستگاه و انتشار نهایی

- **وضعیت اعلامی:** نیازمند تصمیم کارفرما (دامنه/هزینه)
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `mobile/`
- **API:** —
- **تست خودکار:** ندارد
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** خارج از دامنهٔ فعلی تا تعیین تکلیف کارفرما.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

## ۵-۱۵ امنیت و زیرساخت

### SEC-01 — هش رمز، JWT/Refresh، OTP و Rate Limit

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/core/security.py`، `backend/app/services/otp.py`، `backend/app/services/rate_limit.py`، `backend/app/api/v1/auth.py`
- **API:** POST /auth/login (سقف ۵ تلاش/۱۵ دقیقه) | POST /auth/otp/* | هدرهای Retry-After
- **تست خودکار:** `test_security.py` (4 آزمون: `test_password_hash_roundtrip`، `test_password_hash_is_argon2id`، `test_access_token_roundtrip`)؛ `test_otp.py` (11 آزمون: `test_otp_request_returns_dev_code_in_dev_mode`، `test_otp_verify_wrong_then_right`، `test_otp_code_consumed_cannot_be_reused`)؛ `test_phase43_rate_limit.py` (18 آزمون: `test_sliding_window_counts_and_expires`، `test_retry_after_reflects_oldest_member`، `test_public_path_429_with_retry_after`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** argon2 برای هش رمز؛ سناریوهای منفی در تست‌ها.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### SEC-02 — RBAC، کنترل دسترسی پرونده و Audit

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶<br>[`a412bcf`](https://github.com/sjalilvand/special-spoon/commit/a412bcf9ae9db207db6c8b24fb00e18d522d0340) — feat(phase71): ماتریس RBAC منو (view/read/edit)<br>[`94c112f`](https://github.com/sjalilvand/special-spoon/commit/94c112f3940bbe44a82f899ab99264abeb90ad00) — feat(phase74): RBAC انتهابه‌انتها + ایزوله‌سازی دادهٔ سازمان
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/rbac.py`، `backend/app/services/case_access.py`، `backend/app/services/audit.py`، `backend/app/models/audit.py`
- **API:** GET /rbac/me/permissions | همهٔ مسیرهای حساس با require_roles
- **تست خودکار:** `test_access_matrix.py` (4 آزمون: `test_unauthenticated_gets_401_on_protected`، `test_rbac_denials`، `test_rbac_allows`)؛ `test_phase71_rbac.py` (9 آزمون: `test_menu_catalog_has_all_menus`، `test_default_seed_replicates_current_menus`، `test_system_admin_menu_permissions_full`)؛ `test_intake_access.py` (1 آزمون: `test_intake_read_write_matrix`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** رویدادها بدون متن بالینی/رمز (بند ۱۴ سند) ثبت می‌شوند.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### SEC-03 — اسکن فایل، قرنطینه، MIME و حذف EXIF

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶<br>[`46cde74`](https://github.com/sjalilvand/special-spoon/commit/46cde7461c582e30080c593fd88d2f6098089db4) — feat(phase97): رفع NUL اسکنر + برندینگ کلینیک فراخوان<br>فاز ۱۰۰ — کامیت این تحویل (feat: ACAD-02)
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/services/av_scan.py`، `backend/app/services/image_sanitizer.py`، `backend/app/api/v1/files.py`، `backend/app/api/v1/academy.py`
- **API:** POST /api/v1/files/upload | GET /files/scan-status | POST /files/{id}/rescan | (فاز ۱۰۰: upload_session_files)
- **تست خودکار:** `test_files.py` (7 آزمون: `test_upload_clean_with_checksum`، `test_upload_rejects_oversize_and_empty`، `test_executable_goes_to_quarantine`)؛ `test_phase100_session_files.py` (11 آزمون: `test_upload_multiple_files_at_once`، `test_kind_guessed_from_mime_when_not_given`، `test_purchased_user_lists_and_downloads_all_files`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** EICAR، پسوند اجرایی، MIME غیرمجاز → قرنطینه؛ فایل قرنطینه دانلود نمی‌شود؛ حذف EXIF/GPS تصاویر.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### SEC-04 — ذخیره‌سازی خصوصی و لینک دانلود امضاشده

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/services/file_storage.py`، `backend/app/services/object_storage.py`، `backend/app/api/v1/files.py`
- **API:** POST /files/{id}/download-ticket (بلیت کوتاه‌مدت امضاشده) | GET /files/{id}/download?ticket=
- **تست خودکار:** `test_files.py` (7 آزمون: `test_upload_clean_with_checksum`، `test_upload_rejects_oversize_and_empty`، `test_executable_goes_to_quarantine`)؛ `test_phase38_minio_migration.py` (10 آزمون: `test_migrate_batch_moves_files_to_s3`، `test_migrate_batch_is_idempotent`، `test_migrate_batch_skips_missing_local`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** URL مستقیم S3 داده نمی‌شود؛ انقضای بلیت آزمون سبز؛ آداپتور پلاگین‌پذیر local/S3 (ADR-04).
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### SEC-05 — فعال‌سازی HTTPS/TLS در محیط عملیاتی

- **وضعیت اعلامی:** کد/اسکریپت آماده — شواهد عملیاتی محیط واقعی در انتظار است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶<br>[`452d65a`](https://github.com/sjalilvand/special-spoon/commit/452d65a559233ba6cabf70d8253b94f238be6403) — feat(phase94): جدول ثبت‌نام‌شدگان + هم‌راستایی rosedoctor.ir
- **فایل‌های تغییرکرده/مربوطه:** `deploy/windows/rosepsy-server-tls.ps1`، `deploy/nginx.conf`، `docs/security.md`
- **API:** —
- **تست خودکار:** ندارد
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** اسکریپت TLS آماده (بند بحرانی)؛ طبق وضعیت فعلی TLS روی rosedoctor.ir فعال نشده — عملیات P0 در انتظار اجرا (SEC-002 تختهٔ وظایف).
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### SEC-06 — اجرای پایدار Redis به‌صورت سرویس ویندوز

- **وضعیت اعلامی:** کد/اسکریپت آماده — شواهد عملیاتی محیط واقعی در انتظار است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `docs/security.md`، `docs/deployment.md`، `compose.yml`
- **API:** —
- **تست خودکار:** ندارد
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** فرایند یتیم redis-server پس از ریبوت از بین می‌رود؛ ثبت مجدد سرویس ویندوزی — عملیات P0 (SEC-003 تختهٔ وظایف).
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### SEC-07 — پشتیبان‌گیری و آزمون بازیابی واقعی

- **وضعیت اعلامی:** کد/اسکریپت آماده — شواهد عملیاتی محیط واقعی در انتظار است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `deploy/backup.sh`، `docs/security.md`
- **API:** —
- **تست خودکار:** ندارد
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** پشتیبان روزانه 02:30 (۱۴ نسخه فعال طبق وضعیت فعلی)؛ صورت‌جلسهٔ Restore روی محیط آزمایشی باقی است (P0).
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### SEC-08 — بازبینی Firewall، پورت‌ها و تنظیمات Production

- **وضعیت اعلامی:** کد/اسکریپت آماده — شواهد عملیاتی محیط واقعی در انتظار است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `docs/security.md`، `docs/deployment.md`، `deploy/nginx.conf`
- **API:** —
- **تست خودکار:** ندارد
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** فهرست پورت‌های موردانتظار مستند؛ بررسی فایروال هاستینگ (باز شدن ۴۴۳/۸۰) عملیاتی است.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### SEC-09 — حذف حساب‌های آزمایشی و تغییر رمزهای اولیه

- **وضعیت اعلامی:** کد/اسکریپت آماده — شواهد عملیاتی محیط واقعی در انتظار است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `deploy/cleanup-sample-data.ps1`، `backend/reset_password.py`، `docs/security.md`
- **API:** —
- **تست خودکار:** ندارد
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** اسکریپت پاک‌سازی دادهٔ نمونه + reset_password موجود؛ ۳ مشاور بدون موبایل با رمز اولیه = کد ملی (حاجی‌محمدی، عسگری، حیدری، وردی) — عملیات P0 (SEC-004 تختهٔ وظایف).
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

## ۵-۱۶ گردش کار و کارتابل

### WF-01 — تعریف فرایندها، وضعیت‌ها و کارتابل

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/processes.py`، `backend/app/api/v1/cartable.py`، `backend/app/models/process.py`
- **API:** GET/POST/PATCH /api/v1/processes | GET /cartable/me
- **تست خودکار:** `test_phase49_processes.py` (8 آزمون: `test_create_process_rejects_bad_xml`، `test_create_process_and_version_one`، `test_new_version_archives_previous_published`)؛ `test_level3_cartable.py` (5 آزمون: `test_level3_cartable_requires_technical_supervisor`، `test_level3_pending_appears_with_acute_details`، `test_lower_severity_and_draft_are_not_listed`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** —
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### WF-02 — تاریخچه تغییر وضعیت و پایش فرایند

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/processes.py`، `frontend/src/pages/ProcessMonitoringPage.tsx`
- **API:** GET /api/v1/processes/{id}/history (کاربر و زمان هر تغییر)
- **تست خودکار:** `test_phase49_processes.py` (8 آزمون: `test_create_process_rejects_bad_xml`، `test_create_process_and_version_one`، `test_new_version_archives_previous_published`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** —
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### WF-03 — مهلت انجام، هشدار تأخیر و گزارش معوقه

- **وضعیت اعلامی:** ناقص — بخش کد موجود، تکمیل باقی است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/processes.py`
- **API:** ندارد
- **تست خودکار:** ندارد
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** تختهٔ وظایف PROC-001 — تعیین مهلت و هشدار تأخیر هر مرحله باقی است.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### WF-04 — آزمون سناریوی واقعی از ابتدا تا انتها

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/tests/test_phase49_processes.py`
- **API:** سناریوی ترکیبی
- **تست خودکار:** `test_phase49_processes.py` (8 آزمون: `test_create_process_rejects_bad_xml`، `test_create_process_and_version_one`، `test_new_version_archives_previous_published`)؛ `test_level3_cartable.py` (5 آزمون: `test_level3_cartable_requires_technical_supervisor`، `test_level3_pending_appears_with_acute_details`، `test_lower_severity_and_draft_are_not_listed`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** سناریو در سطح API؛ نمایش شواهد هر مرحله با دادهٔ واقعی در جلسهٔ تحویل.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

## ۵-۱۷ یکپارچه‌سازی با سامانه‌های دیگر

### INT-01 — زیرساخت پایه SSO

- **وضعیت اعلامی:** انجام‌شده (کد + تست سبز) — پذیرش نهایی پس از سناریوی محیط پذیرش
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/rose_sso.py`، `backend/app/core/config.py`
- **API:** GET /api/v1/auth/rose-sso (launch امضاشده) | POST /auth/rose-sso — client_id/secret، مسیر خطا
- **تست خودکار:** `test_phase72_sso_entry.py` (6 آزمون: `test_session_probe_anonymous_is_200_not_401`، `test_rose_hub_launch_url_targets_portal_login_not_localhost`، `test_sso_full_chain_cookie_probe_refresh_me`)؛ `test_phase65_rose_sso_profile.py` (3 آزمون: `test_rose_sso_creates_user_and_counselor_profile`، `test_rose_sso_updates_profile_without_duplicate`، `test_rose_sso_links_existing_excel_counselor`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** جریان ورود و سناریوی خطا در تست‌ها؛ روبروی hub رز: rose_hub_client_id/secret.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### INT-02 — اتصال کامل به SSO رز

- **وضعیت اعلامی:** ناقص — بخش کد موجود، تکمیل باقی است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/rose_sso.py`
- **API:** GET /auth/rose-sso | ابطال نشست متقابل ثبت نشده
- **تست خودکار:** `test_phase72_sso_entry.py` (6 آزمون: `test_session_probe_anonymous_is_200_not_401`، `test_rose_hub_launch_url_targets_portal_login_not_localhost`، `test_sso_full_chain_cookie_probe_refresh_me`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** ورود یکپارچه پایه‌گذاری شده؛ خروج/ابطال نشست متقابل و آزمون کامل در محیط واقعی باقی است (تختهٔ وظایف INT-001).
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### INT-03 — یکپارچگی با تکنورز، رزسنتر و حضور و غیاب

- **وضعیت اعلامی:** انجام‌نشده — نیازمند توسعه (طبق فازبندی سند)
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/api/v1/integrations.py`، `backend/app/services/integrations.py`، `backend/app/models/integration.py`
- **API:** اسکلت صف/نگاشت در integrations — اتصال واقعی ثبت نشده
- **تست خودکار:** ندارد
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** نیازمند توسعه (فاز ۶ سند)؛ تعیین دامنه/هزینه با کارفرما.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### INT-04 — اتصال سامانه آزمون، مالی، پیامک و درگاه پرداخت

- **وضعیت اعلامی:** ناقص — بخش کد موجود، تکمیل باقی است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶<br>[`f675c43`](https://github.com/sjalilvand/special-spoon/commit/f675c43b193ccdef4fe70892adedf6bfa0fe7be2) — feat(phase86): ویترین آکادمی رز + سبد + درگاه + ویدیو
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/services/payments.py`، `backend/app/services/notifications.py`
- **API:** درگاه: معماری پلاگین‌پذیر D02 (شبیه‌ساز پیش‌فرض، زرین‌پال در تولید) | پیامک: کلید سرویس fail-soft
- **تست خودکار:** `test_phase34.py` (19 آزمون: `test_b33_content_draft_hidden_public`، `test_b33_content_published_visible_and_topic_gate`، `test_b33_content_slug_dup_409`)؛ `test_notifications.py` (6 آزمون: `test_no_token_unauthorized`، `test_finalize_notifies_supervisors`، `test_level3_notifies_critical`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** تبادل واقعی درگاه/پیامک در محیط عملیاتی نیازمند نمایش (درگاه تولیدی زرین‌پال).
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی

### INT-05 — صف همگام‌سازی، ثبت خطا و تلاش مجدد

- **وضعیت اعلامی:** ناقص — بخش کد موجود، تکمیل باقی است
- **Commit:** [`1b7d6e5`](https://github.com/sjalilvand/special-spoon/commit/1b7d6e5bf174cbe77295242e80fb3a9c2ce75d8d) — کامیت پایهٔ مخزن — اسکواش تاریخچهٔ فازهای ۱ تا ۶۶
- **فایل‌های تغییرکرده/مربوطه:** `backend/app/services/integrations.py`، `backend/app/models/integration.py`، `backend/app/services/email_outbox.py`
- **API:** صف ارسال email-outbox با تلاش مجدد موجود | صف همگام‌سازی سامانه‌های بیرونی کامل نشده
- **تست خودکار:** `test_phase27.py` (13 آزمون: `test_builtin_rules_eicar_and_clean`، `test_scanner_status_shape`، `test_clamd_instream_protocol`)
- **دستور اجرا:** `pytest backend/tests/<file>.py` — نتیجه: در `docs/delivery/test-execution-report.md`
- **تصویر/ویدئوی خروجی:** در انتظار شواهد — پس از اجرای سناریو در محیط پذیرش (تصویر کد به‌عنوان مدرک پذیرفته نیست)
- **ملاحظات/محدودیت:** آزمون قطع سرویس مقصد/بازیابی بدون تکرار برای یکپارچگی‌های بیرونی پس از INT-03.
- **اظهارنظر کارفرما:** ☐ پذیرفته ☐ پذیرش مشروط ☐ رد ☐ نیازمند بررسی
