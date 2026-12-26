# =====================================================================
# rosepsy-apply-phase138.ps1 — اعمال فایل‌های فاز ۱۳۸ روی سرور
# ---------------------------------------------------------------------
# این اسکریپت باید کنار پوشه‌های site/ و backend/ استخراج‌شده از
# rosepsy-phase138-server-files.zip قرار داشته باشد (همان‌جا که هست اجرا شود).
# چه می‌کند:
#   ۱) از هر فایل مقصد نسخهٔ پشتیبان *.bak-138 می‌سازد
#   ۲) فایل‌های هدر سایت + فیکس‌های بک‌اند (main/health/chat) را کپی می‌کند
#   ۳) سایت را npm install + build می‌کند
#   ۴) می‌سنجد assetهای هدر (menu-pill-bg / logo-in) در dist ساخته شده‌اند
# اجرا (نیازمند Run as Administrator):
#   powershell -ExecutionPolicy Bypass -File C:\rosepsy\phase138\rosepsy-apply-phase138.ps1
# =====================================================================
param([string]$AppDir = 'C:\rosepsy\app')
$ErrorActionPreference = 'Continue'

function Ok($t) { Write-Host "  [OK] $t" -ForegroundColor Green }
function Bad($t) { Write-Host "  [X]  $t" -ForegroundColor Red }
function Inf($t) { Write-Host "  [i]  $t" -ForegroundColor Cyan }

Write-Host '=== اعمال فایل‌های فاز ۱۳۸ (هدر سایت + فیکس بک‌اند) ===' -ForegroundColor Yellow
$Src = Split-Path -Parent $MyInvocation.MyCommand.Path
Inf ("محل فایل‌ها: {0}" -f $Src)

$wi = [Security.Principal.WindowsIdentity]::GetCurrent()
if (-not ([Security.Principal.WindowsPrincipal]$wi).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Bad 'این اسکریپت باید در PowerShell به‌صورت Run as Administrator اجرا شود'; exit 1
}
if (-not (Test-Path (Join-Path $AppDir 'site'))) { Bad "پوشهٔ site در $AppDir نیست — AppDir را با پارامتر -AppDir درست بدهید"; exit 1 }

$files = @(
    'site\src\components\Header.tsx',
    'site\src\content\assets.ts',
    'site\src\styles\rose-header-modern.css',
    'site\public\assets\menu-pill-bg.png',
    'site\public\assets\logo-in.png',
    'backend\app\api\v1\chat.py',
    'backend\app\api\v1\health.py',
    'backend\app\main.py'
)
foreach ($f in $files) {
    $s = Join-Path $Src $f
    $d = Join-Path $AppDir $f
    if (-not (Test-Path $s)) { Bad "در zip نیست: $f"; continue }
    if (Test-Path $d) { Copy-Item $d "$d.bak-138" -Force }
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $d) | Out-Null
    Copy-Item $s $d -Force
    Ok "اعمال شد (پشتیبان: .bak-138): $f"
}

# بیلد سایت
Inf 'npm install + npm run build برای سایت ...'
Push-Location (Join-Path $AppDir 'site')
try {
    cmd /c "npm install --no-audit --no-fund 2>&1" | Select-Object -Last 2 | Write-Host
    cmd /c "npm run build 2>&1" | Select-Object -Last 4 | Write-Host
} finally { Pop-Location }

# وارسی خروجی بیلد
$okA = Test-Path (Join-Path $AppDir 'site\dist\assets\menu-pill-bg.png')
$okL = Test-Path (Join-Path $AppDir 'site\dist\assets\logo-in.png')
if ($okA -and $okL) { Ok 'assetهای هدر (menu-pill-bg / logo-in) در dist ساخته شدند' }
else { Bad 'assetها در dist نیستند — build ناقص است؛ خروجی npm run build را ببینید' }
$cssHit = Select-String -Path (Join-Path $AppDir 'site\dist\assets\*.css') -Pattern 'menu-pill-bg' -List -ErrorAction SilentlyContinue | Select-Object -First 1
if ($cssHit) { Ok 'CSS بیلدشده به پس‌زمینهٔ تصویری منو ارجاع می‌دهد' }
else { Bad 'ارجاع menu-pill-bg در CSS بیلد نیست — احتمالاً سورس قدیمی بیلد شده' }

Write-Host ''
Ok 'گام بعدی: rosepsy-fix-api-db.ps1 را اجرا کنید (اصلاح بانک سرویس + ری‌استارت API)، سپس rosepsy-phase138-checks.ps1'
