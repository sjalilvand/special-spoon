# =====================================================================
# rosepsy-fix-api-db.ps1 — فاز ۱۳۸ (اصلاح قطعی «سرویس روی sqlite»)
# ---------------------------------------------------------------------
# عارضه: حتی پس از حذف DATABASE_URL سطح Machine، سرویس rosepsy-api هنوز
# روی sqlite بالاست. منبع باقی‌مانده می‌تواند <env> داخل XML سرویس WinSW
# یا نبودِ env_file معتبر برای سرویس باشد. این اسکریپت:
#   ۱) DATABASE_URL را از backend\.env می‌خواند (باید postgres باشد)
#   ۲) آن را به‌صورت <env name="DATABASE_URL" .../> در XML سرویس
#      rosepsy-api می‌نویسد (به‌روزرسانی یا درج) — env واقعی سرویس بر
#      هر منبع دیگری غلبه دارد؛ منبع دیگر تک‌واحدی و قطعی می‌شود
#   ۳) سرویس را ری‌استارت و سلامت API + وضعیت بانک را وارسی می‌کند
# اجرا (نیازمند Run as Administrator):
#   powershell -ExecutionPolicy Bypass -File C:\rosepsy\scripts\rosepsy-fix-api-db.ps1
# نسخهٔ پشتیبان XML قبل از تغییر: rosepsy-api.xml.bak-138
# =====================================================================
param()
$ErrorActionPreference = 'Stop'
$Base    = 'C:\rosepsy'
$EnvFile = "$Base\app\backend\.env"
$XmlPath = "$Base\services\rosepsy-api\rosepsy-api.xml"

function Ok($t) { Write-Host "  [OK] $t" -ForegroundColor Green }
function Bad($t) { Write-Host "  [X]  $t" -ForegroundColor Red }
function Inf($t) { Write-Host "  [i]  $t" -ForegroundColor Cyan }

Write-Host '=== اصلاح بانک سرویس rosepsy-api (فاز ۱۳۸) ===' -ForegroundColor Yellow

$wi = [Security.Principal.WindowsIdentity]::GetCurrent()
$isAdmin = ([Security.Principal.WindowsPrincipal]$wi).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) { Bad 'این اسکریپت باید در PowerShell به‌صورت Run as Administrator اجرا شود'; exit 1 }

# ۱) خواندن DATABASE_URL از backend\.env
if (-not (Test-Path $EnvFile)) { Bad "backend\.env یافت نشد: $EnvFile"; exit 1 }
$raw = Get-Content $EnvFile | Where-Object { $_ -match '^\s*DATABASE_URL\s*=' } | Select-Object -First 1
if (-not $raw) { Bad 'DATABASE_URL در backend\.env پیدا نشد'; exit 1 }
$url = ($raw -replace '^\s*DATABASE_URL\s*=\s*', '').Trim().Trim('"').Trim("'")
$dialect = ($url -split '://')[0]
if ($dialect -notmatch '^postgres') { Bad ("مقدار .env دایالکت postgres ندارد: {0} — اصلاح دستی لازم است" -f $dialect); exit 1 }
Ok ("DATABASE_URL از backend\.env خوانده شد — دایالکت: {0} (اعتبارنامه نمایش داده نمی‌شود)" -f $dialect)

# ۲) یافتن XML سرویس rosepsy-api
if (-not (Test-Path $XmlPath)) {
    $alt = Get-ChildItem "$Base\services" -Recurse -Filter 'rosepsy-api.xml' -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($alt) { $XmlPath = $alt.FullName; Inf ("XML سرویس: {0}" -f $XmlPath) }
    else { Bad 'XML سرویس rosepsy-api پیدا نشد (C:\rosepsy\services\rosepsy-api\)'; exit 1 }
}
$xml = Get-Content $XmlPath -Raw

# نمایش envهای فعلی — مقدار DATABASE_URL فقط به‌صورت دایالکت
$m0 = [regex]::Matches($xml, '<env name="([^"]+)" value="([^"]*)"')
foreach ($e in $m0) {
    if ($e.Groups[1].Value -eq 'DATABASE_URL') {
        Inf ("env فعلی XML: DATABASE_URL → دایالکت {0}" -f (($e.Groups[2].Value -split '://')[0]))
    } else { Inf ("env فعلی XML: {0}" -f $e.Groups[1].Value) }
}
if ($m0.Count -eq 0) { Inf 'XML سرویس در حال حاضر هیچ <env> ندارد (منبع sqlite: env سیستم یا env_file) — env قطعی اضافه می‌شود' }

# ۳) درج/به‌روزرسانی env در XML (نسخهٔ پشتیبان قبل از تغییر)
$envLine = '<env name="DATABASE_URL" value="' + [System.Security.SecurityElement]::Escape($url) + '" />'
Copy-Item $XmlPath "$XmlPath.bak-138" -Force
$m = [regex]::Match($xml, '<env name="DATABASE_URL"[^>]*/>')
if ($m.Success) {
    $xml = $xml.Replace($m.Value, $envLine)
    Ok 'env DATABASE_URL در XML سرویس به‌روزرسانی شد (پشتیبان: .bak-138)'
} else {
    $xml = $xml.Replace('</service>', "  $envLine`r`n</service>")
    Ok 'env DATABASE_URL به XML سرویس افزوده شد (پشتیبان: .bak-138)'
}
[System.IO.File]::WriteAllText($XmlPath, $xml, (New-Object System.Text.UTF8Encoding($false)))

# ۴) پورت API از آرگومان‌های سرویس
$pm = [regex]::Match($xml, '--port (\d+)')
$port = if ($pm.Success) { $pm.Groups[1].Value } else { '8000' }

# ۵) ری‌استارت سرویس و وارسی سلامت
Inf 'ری‌استارت rosepsy-api ...'
Restart-Service -Name 'rosepsy-api' -Force
$up = $false
for ($i = 0; $i -lt 20; $i++) {
    Start-Sleep -Seconds 2
    try { $h = Invoke-WebRequest "http://127.0.0.1:$port/api/v1/health" -UseBasicParsing -TimeoutSec 4; if ($h.StatusCode -eq 200) { $up = $true; break } } catch {}
}
if ($up) { Ok ("API داخلی = 200 روی پورت {0}" -f $port) } else {
    Bad 'API بعد از ۴۰ ثانیه بالا نیامد — آخرین خطاهای لاگ:'
    Get-Content "$Base\logs\rosepsy-api\rosepsy-api.0.err.log" -Tail 10 -ErrorAction SilentlyContinue | ForEach-Object { Write-Host "    $_" }
    exit 1
}
try {
    $c = Invoke-WebRequest "http://127.0.0.1:$port/api/v1/academy/courses" -UseBasicParsing -TimeoutSec 8
    Ok 'academy/courses = 200 — سرویس روی PostgreSQL بالاست'
} catch {
    $code = $null
    try { $code = [int]$_.Exception.Response.StatusCode } catch {}
    Bad ("academy/courses = {0} — اگر 500 بود، یک‌بار دیگر Restart-Service rosepsy-api بزنید و لاگ را ببینید" -f $code)
}
try {
    $hj = (Invoke-WebRequest "http://127.0.0.1:$port/api/v1/health" -UseBasicParsing -TimeoutSec 6).Content
    if ($hj -match '"db_dialect"\s*:\s*"([^"]+)"') { Inf ("db_dialect در health: {0}" -f $Matches[1]) }
    else { Inf 'db_dialect هنوز در health نیست — یعنی فایل‌های جدید بک‌اند (main.py/health.py از zip فاز ۱۳۸) هنوز اعمال نشده‌اند' }
} catch {}
Inf 'گام بعد: اسکریپت وارسی را دوباره اجرا کنید — powershell -ExecutionPolicy Bypass -File C:\rosepsy\scripts\rosepsy-phase138-checks.ps1'
