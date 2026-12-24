# ================================================================================
#  apply-mobile.ps1 - Deploy the new mobile-first site build to C:\rosepsy\app\site\dist
# ================================================================================
#  ASCII-only ON PURPOSE (PowerShell 5.1 + non-ASCII = parser errors, known lesson).
#
#  v2.2: STRICT SYNC - deletes the whole dist folder first (old leftover files like
#  rosedoctor-1.0.0.apk / rosecenter.html stay behind if we only copy over them).
#
#  Run (PowerShell as Administrator, inside the extracted zip folder):
#    powershell -ExecutionPolicy Bypass -File .\apply-mobile.ps1
# ================================================================================

$ErrorActionPreference = 'Stop'
$AppDist = 'C:\rosepsy\app\site\dist'
$here    = Split-Path -Parent $MyInvocation.MyCommand.Path

# 1) admin check
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
    Write-Host 'Run PowerShell as Administrator (right-click -> Run as administrator), then run this script again.' -ForegroundColor Red
    exit 1
}

# 2) the new build must sit next to this script
if (-not (Test-Path (Join-Path $here 'dist\index.html'))) {
    Write-Host 'Missing dist folder next to this script - extract the whole zip first.' -ForegroundColor Red
    exit 1
}

# 3) backup the current dist
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$bak   = "C:\rosepsy\backups\site-dist-$stamp"
if (Test-Path $AppDist) {
    New-Item -ItemType Directory -Force -Path $bak | Out-Null
    Copy-Item $AppDist $bak -Recurse -Force
    Write-Host "  [OK] backup of old build: $bak" -ForegroundColor Green
}

# 4) STRICT replace: remove the whole dist dir, recreate, copy fresh (v2.2)
$failedRemove = $false
if (Test-Path $AppDist) {
    Remove-Item $AppDist -Recurse -Force -ErrorAction SilentlyContinue
    if (Test-Path $AppDist) {
        # a file may be locked (AV / indexer) - one retry after a short pause
        Start-Sleep -Seconds 2
        Remove-Item $AppDist -Recurse -Force -ErrorAction SilentlyContinue
        if (Test-Path $AppDist) { $failedRemove = $true }
    }
}
if ($failedRemove) {
    Write-Host '  [!] some old files are locked and could not be deleted - stale files may remain (check $AppDist\app).' -ForegroundColor Yellow
}
New-Item -ItemType Directory -Force -Path $AppDist | Out-Null
Copy-Item (Join-Path $here 'dist\*') $AppDist -Recurse -Force

# 5) sanity checks
foreach ($f in 'index.html', 'sw.js', 'manifest.webmanifest') {
    if (-not (Test-Path (Join-Path $AppDist $f))) {
        Write-Host "  [X] missing after copy: $f" -ForegroundColor Red
        exit 1
    }
}
Write-Host "  [OK] new mobile build deployed to $AppDist" -ForegroundColor Green

# 6) stale-file report (v2.2) - anything that should NOT exist anymore
foreach ($stale in 'app\rosedoctor-1.0.0.apk', 'rosecenter.html', 'ravankar.html') {
    if (Test-Path (Join-Path $AppDist $stale)) {
        Write-Host "  [!] stale file still present after deploy: $stale" -ForegroundColor Yellow
    }
}
Write-Host '  [i]  static files only - no service restart needed. Site version: service worker v97.' -ForegroundColor Yellow
