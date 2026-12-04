#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""تست دود صحنهٔ واقعی — فاز ۱۰۰ (اجرای مستقیم روی سرور، فقط stdlib)

هر ردیف تختهٔ کار که با API قابل وارسی است را روی سامانهٔ زندهٔ rosedoctor.ir
می‌سنجد: سلامت، OTP، خروجی‌های Excel/PDF، مقایسهٔ فرم، SSO، گزارش‌ها و ...

مثال:
  python scripts/smoke_test_phase100.py --base http://127.0.0.1:8000 \
      --username admin --password '******'

خروجی: جدول [OK]/[FAIL]/[SKIP] به تفکیک شناسهٔ تختهٔ کار + جمع‌بندی.
کد خروج: 0 = بدون FAIL (SKIP مجاز)، 1 = حداقل یک FAIL، 2 = API در دسترس نیست.
"""
import argparse
import json
import sys
import urllib.error
import urllib.request

TIMEOUT = 45


class Api:
    def __init__(self, base, token=None):
        self.base = base.rstrip('/')
        self.token = token

    def call(self, method, path, body=None):
        url = self.base + '/api/v1' + path
        data = None
        headers = {'Accept': 'application/json', 'User-Agent': 'rosepsy-smoke/1.0'}
        if body is not None:
            data = json.dumps(body).encode('utf-8')
            headers['Content-Type'] = 'application/json'
        if self.token:
            headers['Authorization'] = 'Bearer ' + self.token
        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
                return r.status, dict(r.headers), r.read()
        except urllib.error.HTTPError as e:
            return e.code, dict(e.headers or {}), e.read()


def err_of(body):
    try:
        d = json.loads(body.decode('utf-8'))
        return str(d.get('detail', d))[:120]
    except Exception:
        return body[:80].decode('utf-8', 'replace')


def find_first_id(obj):
    """اولین مقدار id در هر ساختار JSON (لیست یا items صفحه‌بندی‌شده)."""
    if isinstance(obj, dict):
        v = obj.get('id')
        if isinstance(v, (str, int)) and str(v).strip():
            return str(v)
        for sub in obj.values():
            got = find_first_id(sub)
            if got:
                return got
    elif isinstance(obj, list):
        for sub in obj:
            got = find_first_id(sub)
            if got:
                return got
    return None


RESULTS = []


def record(cid, title, status, note=''):
    RESULTS.append(status)
    tag = {'OK': '[OK]  ', 'FAIL': '[FAIL]', 'SKIP': '[SKIP]'}[status]
    line = f"{tag} {cid:<10} {title}"
    if note:
        line += f"  — {note}"
    print(line)


def main():
    ap = argparse.ArgumentParser(description='rosepsy phase-100 live smoke test')
    ap.add_argument('--base', default='http://127.0.0.1:8000')
    ap.add_argument('--username', default=None)
    ap.add_argument('--password', default=None)
    ap.add_argument('--token', default=None, help='access token آماده (بدون ورود)')
    ap.add_argument('--skip-otp', action='store_true')
    args = ap.parse_args()

    api = Api(args.base)

    # ۱) اتصال و سلامت
    try:
        st, hd, body = api.call('GET', '/health')
    except Exception as e:
        print(f"[FAIL] API در دسترس نیست: {e}")
        sys.exit(2)
    record('SEC-001', 'سلامت API (/health)', 'OK' if st == 200 else 'FAIL', f'status={st}')

    st, hd, body = api.call('GET', '/health/db')
    record('SEC-001', 'سلامت اتصال بانک (/health/db)', 'OK' if st == 200 else 'FAIL', f'status={st}')

    # ۲) عمومی سایت (بدون احراز هویت)
    st, hd, body = api.call('GET', '/public/sitemap.xml')
    ok = st == 200 and (b'<urlset' in body or b'<loc>' in body)
    record('SITE-001', 'sitemap.xml پویا', 'OK' if ok else 'FAIL', f'status={st} bytes={len(body)}')

    st, hd, body = api.call('GET', '/site-content/public/seo')
    record('SITE-001', 'SEO عمومی صفحه‌ها', 'OK' if st == 200 else 'FAIL', f'status={st}')

    # ۳) چرخهٔ OTP (موبایل)
    if not args.skip_otp:
        mobile = '09120000001'
        st, hd, body = api.call('POST', '/auth/otp/request', {'mobile': mobile, 'purpose': 'booking'})
        if st == 429:
            record('MOB-001', 'OTP درخواست', 'SKIP', 'rate limit؛ چند دقیقه بعد دوباره اجرا کنید')
        elif st != 200:
            record('MOB-001', 'OTP درخواست', 'FAIL', f'status={st} {err_of(body)}')
        else:
            data = json.loads(body.decode('utf-8') or '{}')
            dev = data.get('dev_code')
            if dev:
                record('MOB-001', 'OTP درخواست (dev_code)', 'OK', 'کد توسعه صادر شد')
                st, hd, body = api.call('POST', '/auth/otp/verify',
                                        {'mobile': mobile, 'code': str(dev), 'purpose': 'booking'})
                record('MOB-001', 'OTP تأیید کد درست', 'OK' if st == 200 else 'FAIL', f'status={st}')
                st, hd, body = api.call('POST', '/auth/otp/verify',
                                        {'mobile': mobile, 'code': '9999', 'purpose': 'booking'})
                record('MOB-001', 'OTP رد کد نامعتبر', 'OK' if st in (400, 401, 404, 410, 422) else 'FAIL', f'status={st}')
            else:
                record('MOB-001', 'OTP تأیید', 'SKIP', 'dev_code نیست — پیامک واقعی فعال است؛ تأیید دستی')
    else:
        record('MOB-001', 'چرخهٔ OTP', 'SKIP', 'با --skip-otp کنار گذاشته شد')

    # ۴) ورود ادمین
    token = args.token
    if not token and args.username and args.password:
        st, hd, body = api.call('POST', '/auth/login',
                                {'username': args.username, 'password': args.password})
        if st == 200:
            token = json.loads(body.decode('utf-8') or '{}').get('access_token')
            record('AUTH-001', 'ورود ادمین', 'OK' if token else 'FAIL',
                   'توکن دریافت شد' if token else 'access_token در پاسخ نبود')
        else:
            record('AUTH-001', 'ورود ادمین', 'FAIL', f'status={st} {err_of(body)}')
    if not token:
        record('AUTH-001', 'احراز هویت', 'SKIP',
               'بدون --username/--password یا --token؛ بررسی‌های نیازمند توکن کنار گذاشته شد')

    if token:
        api.token = token

        authed = [
            ('AUTH-001', 'پروفایل کاربر جاری', '/me/profile', None),
            ('COUN-001', 'اعتبارنامه‌های در حال انقضا', '/counselors/expiring-credentials', None),
            ('COUN-002', 'خروجی Excel مشاوران', '/counselors/export.xlsx', 'xlsx'),
            ('CASE-001', 'فهرست پرونده‌ها', '/cases', None),
            ('BOOK-002', 'یادآوری‌های نوبت', '/appointments/reminders', None),
            ('BOOK-003', 'گزارش بهره‌وری مشاوران', '/appointments/reports/counselor-utilization', None),
            ('CHAT-001', 'صف گفتگو/پشتیبانی', '/tickets/queue', None),
            ('TEST-003', 'نتایج در انتظار تأیید متخصص', '/psych-attempts/pending-review', None),
            ('BRANCH-001', 'قراردادهای در حال انقضا', '/contracts/expiring', None),
            ('INT-001', 'وضعیت SSO خروجی', '/integrations/sso/status', None),
            ('PROC-001', 'گردش‌کارهای دارای تأخیر', '/processes/overdue', None),
            ('AI-001', 'سیاست دسترسی AI', '/ai/admin/policy', None),
            ('AI-002', 'مصرف و سقف AI', '/ai/admin/usage', None),
            ('AI-003', 'نسخه‌های Prompt', '/ai/admin/prompts', None),
            ('AI-003', 'بازخورد پاسخ دستیار', '/ai/admin/feedback', None),
            ('REP-001', 'سازگاری‌سنجی گزارش‌ها', '/reports/consistency', None),
            ('REP-001', 'سنجه‌های تیکت', '/reports/ticket-metrics', None),
            ('REP-002', 'Excel خلاصهٔ گزارش‌ها', '/reports/summary/export.xlsx', 'xlsx'),
            ('REP-002', 'PDF خلاصهٔ گزارش‌ها', '/reports/summary/export.pdf', 'pdf'),
            ('REP-002', 'Excel گزارش‌ساز (query)', '/reports/query/export.xlsx', 'xlsx'),
            ('REP-002', 'Excel داشبورد مدیریتی', '/reports/admin-dashboard/export.xlsx', 'xlsx'),
        ]
        for cid, title, path, bincheck in authed:
            try:
                st, hd, body = api.call('GET', path)
            except Exception as e:
                record(cid, title, 'FAIL', f'connection: {e}')
                continue
            if st == 200:
                if bincheck == 'xlsx':
                    ok = body[:4] == b'PK\x03\x04' and len(body) > 500
                    record(cid, title, 'OK' if ok else 'FAIL', f'xlsx magic={body[:2]!r} bytes={len(body)}')
                elif bincheck == 'pdf':
                    ok = body[:4] == b'%PDF' and len(body) > 500
                    record(cid, title, 'OK' if ok else 'FAIL', f'pdf magic={body[:4]!r} bytes={len(body)}')
                else:
                    record(cid, title, 'OK', f'status=200 bytes={len(body)}')
            else:
                record(cid, title, 'FAIL', f'status={st} {err_of(body)}')

        # ۵) بررسی‌های نیازمند شناسهٔ واقعی
        case_id = branch_id = test_id = None
        try:
            st, hd, body = api.call('GET', '/cases')
            if st == 200:
                case_id = find_first_id(json.loads(body.decode('utf-8')))
        except Exception:
            pass
        if not case_id:
            try:
                st, hd, body = api.call('GET', '/me/cases')
                if st == 200:
                    case_id = find_first_id(json.loads(body.decode('utf-8')))
            except Exception:
                pass
        if case_id:
            st, hd, body = api.call('GET', f'/cases/{case_id}/assessments/compare')
            record('FORM-004', 'مقایسهٔ نتایج فرم در طول زمان', 'OK' if st == 200 else 'FAIL',
                   f'case={case_id[:8]}… status={st}')
        else:
            record('FORM-004', 'مقایسهٔ نتایج فرم در طول زمان', 'SKIP', 'پرونده‌ای برای تست نیست')

        try:
            st, hd, body = api.call('GET', '/branches')
            if st == 200:
                branch_id = find_first_id(json.loads(body.decode('utf-8')))
        except Exception:
            pass
        if branch_id:
            st, hd, body = api.call('GET', f'/branches/{branch_id}/performance')
            record('BRANCH-001', 'گزارش عملکرد شعبه', 'OK' if st == 200 else 'FAIL',
                   f'branch={branch_id[:8]}… status={st}')
        else:
            record('BRANCH-001', 'گزارش عملکرد شعبه', 'SKIP', 'شعبه‌ای برای تست نیست')

        try:
            st, hd, body = api.call('GET', '/psych-tests')
            if st == 200:
                test_id = find_first_id(json.loads(body.decode('utf-8')))
        except Exception:
            pass
        if test_id:
            st, hd, body = api.call('GET', f'/psych-tests/{test_id}/versions')
            record('TEST-002', 'نسخه‌بندی ابزار آزمون', 'OK' if st == 200 else 'FAIL',
                   f'test={test_id[:8]}… status={st}')
        else:
            record('TEST-002', 'نسخه‌بندی ابزار آزمون', 'SKIP', 'ابزاری برای تست نیست')

    # جمع‌بندی
    ok = RESULTS.count('OK')
    fail = RESULTS.count('FAIL')
    skip = RESULTS.count('SKIP')
    print('')
    print(f"جمع‌بندی: {ok} OK | {fail} FAIL | {skip} SKIP  (کل: {len(RESULTS)})")
    if fail:
        print('نتیجه: ناقص — ردیف‌های FAIL را بررسی کنید.')
        sys.exit(1)
    print('نتیجه: سبز — همهٔ وارسی‌های قابل‌اتومات پاس شد (SKIP یعنی نیاز به داده/دسترسی واقعی).')
    sys.exit(0)


if __name__ == '__main__':
    main()
