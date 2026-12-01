param(
    [string]$BaseDir = 'C:\rosepsy',
    [string]$Domain = 'rosedoctor.ir',
    [ValidatePattern('^[a-zA-Z0-9][a-zA-Z0-9._/-]*$')]
    [string]$RepoBranch = 'feat/academy-learning'
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
$principal = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw 'Run PowerShell as Administrator.'
}

$app = Join-Path $BaseDir 'app'
$branch = $RepoBranch
$remote = "refs/remotes/origin/$branch"
$artifacts = @('frontend/dist', 'frontend/package-lock.json', 'site/package-lock.json')
if (-not (Test-Path (Join-Path $app '.git'))) {
    throw "Git repository not found: $app"
}

$exclude = @($artifacts | ForEach-Object { ":(exclude)$_" })
$other = git -C $app status --short --untracked-files=no -- . @exclude
if ($LASTEXITCODE -ne 0) { throw 'Git status failed.' }
if ($other) {
    $other | Out-Host
    throw 'Local tracked changes outside the generated build files. Review before upgrading.'
}

git -C $app fetch origin "refs/heads/${branch}:${remote}"
if ($LASTEXITCODE -ne 0) { throw 'GitHub fetch failed.' }

git -C $app merge-base --is-ancestor HEAD $remote
if ($LASTEXITCODE -ne 0) { throw 'Current server commits need review before upgrading.' }

git -C $app show-ref --verify --quiet "refs/heads/$branch"
$exists = $LASTEXITCODE -eq 0
if ($exists) {
    git -C $app merge-base --is-ancestor "refs/heads/$branch" $remote
    if ($LASTEXITCODE -ne 0) { throw 'The server academy branch has commits that need review.' }
}

$localBuild = git -C $app status --short --untracked-files=no -- @artifacts
if ($LASTEXITCODE -ne 0) { throw 'Build status check failed.' }
if ($localBuild) {
    git -C $app stash push -m "Server build files before academy update $(Get-Date -Format yyyyMMdd-HHmmss)" -- @artifacts
    if ($LASTEXITCODE -ne 0) { throw 'Could not save the local build files.' }
}

if ($exists) {
    git -C $app switch $branch
} else {
    git -C $app switch --no-track -c $branch $remote
}
if ($LASTEXITCODE -ne 0) { throw 'Could not switch to the academy branch.' }

git -C $app merge --ff-only $remote
if ($LASTEXITCODE -ne 0) { throw 'Could not fast-forward the academy branch.' }

$native = Join-Path $app 'deploy\rosepsy-server-native.ps1'
powershell.exe -NoProfile -ExecutionPolicy Bypass -File $native -Mode upgrade -BaseDir $BaseDir -RepoBranch $branch -Domain $Domain
if ($LASTEXITCODE -ne 0) { throw 'Rosepsy upgrade failed. See the log above.' }
