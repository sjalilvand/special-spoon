# فاز ۱۱۹ — P1-04 سند توسعه v2: تمرین بازیابی پشتیبان (AC-15)
# اجرا روی سرور: powershell -ExecutionPolicy Bypass -File C:\rosepsy\app\deploy\windows\rosepsy-restore-drill.ps1 -BackupPath C:\rosepsy\backups\<file>.dump
# خروجی: گزارش JSON + متن در C:\rosepsy\logs\restore-drill\ (RTO واقعی، شمارش رکوردها، نتیجهٔ وارسی اسکیما)
param(
    [Parameter(Mandatory = $true)][string]$BackupPath,
    [int]$DbPort = 5432,
    [string]$TestDb = "rosepsy_restore_test"
)
$ErrorActionPreference = 'Stop'
$sw = [System.Diagnostics.Stopwatch]::StartNew()
$pgBin = 'C:\rosepsy\runtime\pgsql\bin'
$reportDir = 'C:\rosepsy\logs\restore-drill'
New-Item -ItemType Directory -Force -Path $reportDir | Out-Null
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$report = [ordered]@{
    drill_started = (Get-Date -Format 'yyyy-MM-dd HH:mm:ss')
    backup_path   = $BackupPath
    test_db       = $TestDb
    checksum_sha256 = (Get-FileHash -Path $BackupPath -Algorithm SHA256).Hash
    backup_size_mb  = [math]::Round((Get-Item $BackupPath).Length / 1MB, 2)
    steps = [ordered]@{}
}
function Log($m) { Write-Host "  [$m]" }
try {
    $map = @{}
    foreach ($ln in Get-Content 'C:\rosepsy\app\backend\.env' -Encoding UTF8) {
        if ($ln -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$') { $map[$Matches[1]] = $Matches[2].Trim() }
    }
    $env:PGPASSWORD = $map['POSTGRES_PASSWORD']

    # ۱) پاک‌سازی و ساخت DB موقت
    $sw1 = [System.Diagnostics.Stopwatch]::StartNew()
    & "$pgBin\psql.exe" -U rosepsy -h 127.0.0.1 -p $DbPort -d postgres -c "DROP DATABASE IF EXISTS $TestDb WITH (FORCE);" 2>$null | Out-Null
    & "$pgBin\psql.exe" -U rosepsy -h 127.0.0.1 -p $DbPort -d postgres -c "CREATE DATABASE $TestDb;" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'ساخت پایگاه دادهٔ آزمون ناموفق بود' }
    Log "DB آماده شد"
    $report.steps.create_db_seconds = [math]::Round($sw1.Elapsed.TotalSeconds, 1)

    # ۲) بازیابی
    $sw2 = [System.Diagnostics.Stopwatch]::StartNew()
    & "$pgBin\pg_restore.exe" -U rosepsy -h 127.0.0.1 -p $DbPort -d $TestDb --no-owner --role=rosepsy $BackupPath 2>&1 | ForEach-Object { Log "restore: $_" }
    if ($LASTEXITCODE -ne 0) { throw 'pg_restore ناموفق بود' }
    $sw2.Stop()
    $report.steps.restore_seconds = [math]::Round($sw2.Elapsed.TotalSeconds, 1)
    Log "بازیابی کامل شد ($($report.steps.restore_seconds) ثانیه)"

    # ۳) وارسی اسکیما و داده
    $sw3 = [System.Diagnostics.Stopwatch]::StartNew()
    $alembic = & "$pgBin\psql.exe" -U rosepsy -h 127.0.0.1 -p $DbPort -d $TestDb -Atc "SELECT version_num FROM alembic_version;"
    $report.alembic_version = $alembic
    $counts = [ordered]@{}
    foreach ($t in @('users', 'applicants', 'cases', 'appointments', 'consultation_requests', 'services', 'counselors')) {
        $c = & "$pgBin\psql.exe" -U rosepsy -h 127.0.0.1 -p $DbPort -d $TestDb -Atc "SELECT count(*) FROM $t;" 2>$null
        $counts[$t] = if ($c) { [int]$c } else { 'N/A' }
    }
    $report.row_counts = $counts
    $fk = & "$pgBin\psql.exe" -U rosepsy -h 127.0.0.1 -p $DbPort -d $TestDb -Atc "SELECT count(*) FROM pg_constraint WHERE contype = 'f' AND convalidated;"
    $report.fk_validated = [int]$fk
    $sw3.Stop()
    $report.steps.verify_seconds = [math]::Round($sw3.Elapsed.TotalSeconds, 1)
    Log "alembic_version=$alembic | users=$($counts['users']) | cases=$($counts['cases']) | appointments=$($counts['appointments'])"

    # ۴) smoke: اتصال backend به DB بازیابی‌شده (اختیاری — فقط وارسی سرویس‌پذیری پورت)
    $report.steps.backend_smoke = 'runbook - بخش ۴ را روی محیط staging اجرا کنید (اتصال rosepsy-api موقت به DB بازیابی‌شده + ورود/رزرو آزمایشی)'
}
catch {
    $report.error = $_.Exception.Message
    $sw.Stop()
    $report.drill_seconds_total = [math]::Round($sw.Elapsed.TotalSeconds, 1)
    $report.status = 'FAILED'
    $out = "$reportDir\drill-$stamp.json"
    $report | ConvertTo-Json -Depth 4 | Out-File $out -Encoding UTF8
    Write-Host "  [خطا] $($_.Exception.Message) — گزارش: $out" -ForegroundColor Red
    exit 1
}
finally {
    # DB موقت پاک می‌شود تا فضای سرور مصرف نشود
    try {
        & "$pgBin\psql.exe" -U rosepsy -h 127.0.0.1 -p $DbPort -d postgres -c "DROP DATABASE IF EXISTS $TestDb WITH (FORCE);" 2>$null | Out-Null
    } catch { }
}
$sw.Stop()
$report.drill_seconds_total = [math]::Round($sw.Elapsed.TotalSeconds, 1)
$report.rto_observed_seconds = $report.drill_seconds_total
$report.rpo_note = 'RPO = فاصلهٔ آخرین پشتیبان 02:30 تا لحظهٔ حادثه — حداکثر ۲۴ ساعت؛ برای عدد دقیق، زمان آخرین dump را گزارش کنید'
$report.status = 'OK'
$report.drill_finished = (Get-Date -Format 'yyyy-MM-dd HH:mm:ss')
$out = "$reportDir\drill-$stamp.json"
$report | ConvertTo-Json -Depth 4 | Out-File $out -Encoding UTF8
Write-Host ""
Write-Host "=== تمرین بازیابی موفق ===" -ForegroundColor Green
Write-Host "  RTO مشاهده‌شده: $($report.rto_observed_seconds) ثانیه (شامل ساخت DB، بازیابی و وارسی)"
Write-Host "  Checksum: $($report.checksum_sha256)"
Write-Host "  گزارش: $out"
