# =====================================================================
# وارسی فاز ۱۳۸ (نسخهٔ ۷ — تشخیص منبع env سرویس حتی وقتی API پایین است)
# تاریخچه:
#   - نسخهٔ ۵: db_dialect در health + عامل env سطح Machine/User
#   - نسخهٔ ۶: سوییچ -FixDbEnv (حذف env sqlite سطح Machine + ری‌استارت)
#   - نسخهٔ ۷: گام 1ب — نمایش <env>های XML سرویس rosepsy-api با دایالکت
#     DATABASE_URL حتی وقتی API پاسخ نمی‌دهد + ارجاع به rosepsy-fix-api-db.ps1
# اجرا: powershell -ExecutionPolicy Bypass -File C:\rosepsy\scripts\rosepsy-phase138-checks.ps1
# اصلاح خودکار: ... rosepsy-phase138-checks.ps1 -FixDbEnv
#   (-FixDbEnv — نیازمند Run as Administrator: اگر DATABASE_URL سطح Machine مقدار
#    sqlite داشته باشد حذفش می‌کند و سرویس‌های rosepsy را ری‌استارت می‌کند)
# =====================================================================
param([switch]$FixDbEnv = $false)
$ErrorActionPreference = 'Continue'
$Base    = 'C:\rosepsy'
$VenvPy  = "$Base\runtime\venv\Scripts\python.exe"
$Backend = "$Base\app\backend"
$TmpDir  = Join-Path $env:TEMP 'rosepsy-checks'
New-Item -ItemType Directory -Force -Path $TmpDir | Out-Null
$script:pass = 0
$script:fail = 0
function Ok { param($t) Write-Host "  [OK] $t" -ForegroundColor Green;  $script:pass++ }
function Bad{ param($t) Write-Host "  [X]  $t" -ForegroundColor Red;    $script:fail++ }
function Inf{ param($t) Write-Host "  [i]  $t" -ForegroundColor Cyan }
# کلید تعمیر نسخهٔ ۳: بدون این، فایل موقت در %TEMP% ماژول app را نمی‌بیند
$env:PYTHONPATH = $Backend
# کلید تعمیر نسخهٔ ۴: DATABASE_URL باید قبل از هر اجرای پایتون ست شود، وگرنه
# app.db.session به پیش‌فرض sqlite می‌افتد (خطای «no such table» در نسخهٔ ۳)
$envFile = Join-Path $Backend '.env'
if (Test-Path $envFile) {
    $m = Select-String -Path $envFile -Pattern '^DATABASE_URL=(.+)$' | Select-Object -First 1
    if ($m) {
        $dbUrl = $m.Matches[0].Groups[1].Value.Trim()
        $env:DATABASE_URL = $dbUrl
        $prefix = $dbUrl.Substring(0, [Math]::Min(25, $dbUrl.Length))
        Inf "DATABASE_URL از .env ست شد (پیشوند: $prefix...)"
    } else {
        Inf "هشدار: DATABASE_URL در .env پیدا نشد — پایتون‌ها روی پیش‌فرض می‌روند"
    }
} else {
    Inf "هشدار: backend\.env پیدا نشد"
}

"=== 1) سلامت API + موتور بانک سرویس ==="
$mask = { param($u) if ($u) { $u -replace '://([^:]+):[^@]+@', '://$1:***@' } }
$healthOk = $false
try {
    $r = Invoke-WebRequest 'http://127.0.0.1:8000/api/v1/health' -UseBasicParsing -TimeoutSec 10
    if ($r.StatusCode -eq 200) { Ok "API داخلی = 200"; $healthOk = $true } else { Bad "API داخلی = $($r.StatusCode)" }
    if ($healthOk) {
        $j = $null
        try { $j = $r.Content | ConvertFrom-Json } catch {}
        $dialect = $j.db_dialect
        if (-not $dialect) {
            Inf "فیلد db_dialect در پاسخ health نیست → کد سرور هنوز کامیت فاز ۱۳۸ را ندارد؛ پس از دیپلوی دوباره اجرا کنید"
        } elseif ($dialect -eq 'postgresql') {
            Ok "موتور بانک سرویس = postgresql"
        } else {
            Bad "موتور بانک سرویس = $dialect — سرویس به PostgreSQL وصل نیست! عامل: متغیر DATABASE_URL سطح ویندوز/سرویس بر backend\.env غلبه کرده"
            Inf ("DATABASE_URL سطح Machine: " + (& $mask ([Environment]::GetEnvironmentVariable('DATABASE_URL','Machine'))))
            Inf ("DATABASE_URL سطح User:    " + (& $mask ([Environment]::GetEnvironmentVariable('DATABASE_URL','User'))))
            $xmlDirs = @("$Base\runtime", "$Base\app\deploy", "$Base") | Where-Object { Test-Path $_ }
            $xmls = Get-ChildItem $xmlDirs -Filter *.xml -ErrorAction SilentlyContinue | Select-Object -First 10
            foreach ($x in $xmls) {
                $hit = Select-String -Path $x.FullName -Pattern 'DATABASE_URL' -ErrorAction SilentlyContinue | Select-Object -First 2
                if ($hit) { $hit | ForEach-Object { Inf ("XML «{0}»: {1}" -f $x.Name, (& $mask $_.Line.Trim())) } }
            }
            Inf "اصلاح سریع (نیازمند Administrator): این فایل را با سوییچ -FixDbEnv اجرا کنید — حذف env مخرق و ری‌استارت سرویس خودکار است"
        }
    }
} catch { Bad "API داخلی: $($_.Exception.Message)" }

# نسخهٔ ۷ — منبع DATABASE_URL سرویس (XML سرویس WinSW) حتی وقتی API بالا نیست
"`n=== 1ب) منبع DATABASE_URL سرویس rosepsy-api ==="
$SvcXml = 'C:\rosepsy\services\rosepsy-api\rosepsy-api.xml'
if (Test-Path $SvcXml) {
    $sx = Get-Content $SvcXml -Raw
    $envs = [regex]::Matches($sx, '<env name="([^"]+)" value="([^"]*)"')
    if ($envs.Count -gt 0) {
        foreach ($e in $envs) {
            if ($e.Groups[1].Value -eq 'DATABASE_URL') {
                $d = ($e.Groups[2].Value -split '://')[0]
                Inf ("XML سرویس: DATABASE_URL → دایالکت {0}" -f $d)
                if ($d -match '^sqlite') {
                    Bad 'عامل قطعی: XML سرویس DATABASE_URL را sqlite کرده و بر backend\.env غلبه می‌کند — اسکریپت rosepsy-fix-api-db.ps1 را اجرا کنید'
                }
            } else { Inf ("XML سرویس env: {0} (مقدار نمایش داده نمی‌شود)" -f $e.Groups[1].Value) }
        }
    } else {
        Inf 'XML سرویس <env> ندارد — اگر سرویس روی sqlite است، rosepsy-fix-api-db.ps1 را اجرا کنید (DATABASE_URL را از backend\.env به‌صورت env قطعی در XML می‌نویسد)'
    }
} else { Inf ("XML سرویس در مسیر معمول نیست: {0}" -f $SvcXml) }

if ($FixDbEnv) {
    "`n=== 1ج) اصلاح خودکار env مخرق (-FixDbEnv) ==="
    $mach = [Environment]::GetEnvironmentVariable('DATABASE_URL', 'Machine')
    if ($mach -and $mach -match '^sqlite') {
        try {
            [Environment]::SetEnvironmentVariable('DATABASE_URL', $null, 'Machine')
            Ok "DATABASE_URL سطح Machine (sqlite) حذف شد — سرویس از backend\.env (PostgreSQL) می‌خواند"
        } catch { Bad "حذف متغیر سطح Machine: $($_.Exception.Message) (PowerShell را Run as Administrator اجرا کنید)" }
        $svcs = Get-Service | Where-Object { $_.Name -like '*rosepsy*' } | Select-Object -First 5
        foreach ($s in $svcs) {
            try { if ($s.Status -eq 'Running') { Restart-Service -Name $s.Name -Force -ErrorAction Stop; Ok "سرویس «$($s.Name)» ری‌استارت شد" } }
            catch { Bad "ری‌استارت $($s.Name): $($_.Exception.Message)" }
        }
        if (-not $svcs) { Inf "سرویسی با نام rosepsy پیدا نشد — سرویس API را دستی ری‌استارت کنید" }
    } else {
        Inf "متغیر sqlite سطح Machine یافت نشد — کاری انجام نشد"
    }
}
try { $r = Invoke-WebRequest 'https://rosedoctor.ir/api/v1/health' -UseBasicParsing -TimeoutSec 15; if ($r.StatusCode -eq 200) { Ok "API بیرونی = 200" } else { Bad "API بیرونی = $($r.StatusCode)" } }
catch { Bad "API بیرونی: $($_.Exception.Message)" }

"`n=== 2) مایگریشن 0077 (مدرس/پیش‌نیاز دوره) ==="
$pyCheck = @'
import sys
from sqlalchemy import text
try:
    from app.db.session import engine
    e = engine.connect()
    ver = e.execute(text("SELECT version_num FROM alembic_version")).scalar()
    cols = [r[0] for r in e.execute(text(
        "SELECT column_name FROM information_schema.columns "
        "WHERE table_name='courses' AND column_name IN ('instructor_name','prerequisites')"
    ))]
    print("alembic_version =", ver, "| ستون‌ها:", sorted(cols))
    ok = (ver == "0077_phase138_academy_finance" and len(cols) == 2)
    print("RESULT:", "OK" if ok else "BAD")
    sys.exit(0 if ok else 1)
except Exception as exc:
    print("خطا در اتصال/کوئری:", type(exc).__name__, "-", str(exc)[:200])
    print("RESULT: BAD")
    sys.exit(1)
'@
Set-Content -Path (Join-Path $TmpDir 'check_0077.py') -Value $pyCheck -Encoding UTF8
Push-Location $Backend
"`n  --- اجرای خودترمیم: alembic upgrade head (اگر از قبل به‌روز باشد بی‌اثر است) ---"
& $VenvPy -m alembic upgrade head 2>&1 | ForEach-Object { Write-Host "  $_" }
Inf "کد خروج alembic: $LASTEXITCODE"
& $VenvPy (Join-Path $TmpDir 'check_0077.py')
Pop-Location
if ($LASTEXITCODE -eq 0) { Ok "مایگریشن 0077 کامل است" } else { Bad "مایگریشن 0077 — خروجی بالا را بفرستید" }

"`n=== 3) گاردهای API جدید (بدون توکن → 401) ==="
foreach ($p in @('reports/revenue', 'notifications/admin/outbox', 'reports/revenue-export.xlsx')) {
    try { Invoke-WebRequest "http://127.0.0.1:8000/api/v1/$p" -UseBasicParsing -TimeoutSec 10 -ErrorAction Stop | Out-Null; Bad "$p بدون توکن پاسخ داد — امنیت نقض شده" }
    catch { $code = $null; try { $code = [int]$_.Exception.Response.StatusCode } catch {}; if ($code -in 401,403) { Ok "$p بدون توکن رد شد ($code)" } else { Bad "$p پاسخ غیرمنتظره: $code" } }
}

"`n=== 4) ویترین آکادمی (خطایاب در صورت 500) ==="
$academyOk = $false
try { $r = Invoke-WebRequest 'http://127.0.0.1:8000/api/v1/academy/courses' -UseBasicParsing -TimeoutSec 10; if ($r.StatusCode -eq 200) { Ok "academy/courses = 200"; $academyOk = $true } else { Bad "academy/courses = $($r.StatusCode)" } }
catch {
    $code = $null; try { $code = [int]$_.Exception.Response.StatusCode } catch {}
    if ($code -eq 500) {
        Bad "academy/courses = 500 — اجرای خطایاب دورهٔ خراب:"
        $pyFind = @'
from sqlalchemy import select
try:
    from app.db.session import SessionLocal
    from app.api.v1.academy import _course_public_out
    from app.models.learning import Course
except Exception as exc:
    print("خطای import:", type(exc).__name__, "-", str(exc)[:200])
    raise SystemExit(1)

db = SessionLocal()
try:
    courses = db.scalars(select(Course).where(Course.status == "published")).all()
    print("تعداد دورهٔ منتشرشده:", len(courses))
    for c in courses:
        try:
            _course_public_out(db, c)
        except Exception as exc:
            print("دورهٔ خراب:", str(c.id), "| slug:", c.slug, "| نوع خطا:", type(exc).__name__, "-", str(exc)[:300])
finally:
    db.close()
print("پیمایش کامل شد")
'@
        Set-Content -Path (Join-Path $TmpDir 'find_bad_course.py') -Value $pyFind -Encoding UTF8
        Push-Location $Backend
        & $VenvPy (Join-Path $TmpDir 'find_bad_course.py')
        Pop-Location
        Inf "جستجوی خطای academy در لاگ‌ها (خط unhandled + چند خط بعدش):"
        $logs = Get-ChildItem "$Base\logs\rosepsy-api" -File -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending
        $academyHits = $logs | ForEach-Object {
            Select-String -Path $_.FullName -Pattern 'academy' -ErrorAction SilentlyContinue
        } | Select-Object -Last 12
        if ($academyHits) {
            $academyHits | ForEach-Object {
                Write-Host ("  {0} : {1}" -f (Split-Path $_.Path -Leaf), $_.Line)
                # سه خط بعد از هر خط academy (برای دیدن نوع استثنا در همان پیام)
                $ln = $_.LineNumber
                Get-Content $_.Path | Select-Object -Skip $ln -First 3 | ForEach-Object { Write-Host "      $_" }
            }
        } else { Inf "هیچ خط academy در لاگ‌ها نیست" }
        Inf "۴۰ خط آخر newest err.log (با timestamp):"
        $err = $logs | Where-Object { $_.Name -like '*err*' } | Select-Object -First 1
        if ($err) { Get-Content $err.FullName -Tail 40 | ForEach-Object { Write-Host "  $_" } }
        else { Inf "فایل err.log پیدا نشد؛ فایل‌های موجود: $($logs.Name -join ', ')" }
        Inf "جمع‌بندی: اگر خطایاب بالا «دورهٔ خراب» چاپ نکرد و traceback با sqlite3 شروع می‌شود، مشکل از موتور بانک سرویس است (گام ۱ — db_dialect را ببینید) نه از دادهٔ دوره‌ها"
    } else {
        Bad "academy/courses: $($_.Exception.Message)"
    }
}
if ($academyOk) {
    Inf "پس از ساخت دورهٔ نمونه با مدرس، جزئیات عمومی باید instructor_name و prerequisites داشته باشد (تست خودکار فاز ۱۳۸ پوشش داده)."
}

"`n=== 5) تسک زمان‌بندی‌شده ==="
schtasks /Query /TN 'Rosepsy Appointment Jobs' 2>$null | Out-Null
if ($LASTEXITCODE -eq 0) { Ok "تسک «Rosepsy Appointment Jobs» ثبت است" } else { Bad "تسک ثبت نیست — اسکریپت وارسی فاز ۱۳۷ را اجرا کنید" }

"`n=== 6) وارسی نوبت‌دهی (DATABASE_URL از ابتدای اسکریپت ست شده است) ==="
& $VenvPy "$Backend\scripts\verify_booking_concurrency.py"
if ($LASTEXITCODE -eq 0) { Ok "اسکریپت وارسی نوبت‌دهی سبز بود" } else { Bad "اسکریپت وارسی نوبت‌دهی FAIL (کد $LASTEXITCODE)" }

"`n=== 7) تست وب ==="
try { $r = Invoke-WebRequest 'https://rosedoctor.ir/panel/' -UseBasicParsing -MaximumRedirection 5 -TimeoutSec 20; if ($r.StatusCode -eq 200) { Ok "/panel/ = 200" } else { Bad "/panel/ = $($r.StatusCode)" } }
catch { Bad "/panel/: $($_.Exception.Message)" }

"`n=== جمع‌بندی ==="
Write-Host ("  سبز: {0} | قرمز: {1}" -f $script:pass, $script:fail)
if ($script:fail -eq 0) { Write-Host "  نتیجه: وارسی فاز ۱۳۸ کامل سبز" -ForegroundColor Green } else { Write-Host "  نتیجه: موارد قرمز را با خروجی کامل برای بررسی بفرستید" -ForegroundColor Yellow }
