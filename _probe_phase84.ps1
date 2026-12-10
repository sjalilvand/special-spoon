 $ErrorActionPreference = "Continue"
Set-Location C:\rosepsy\app
 $root = (Get-Location).Path
 $out = New-Object System.Collections.Generic.List[string]
function Hdr([string]$t){ $out.Add(""); $out.Add("########## $t ##########") }

Hdr "SITE TREE"
Get-ChildItem site\src -Recurse -File | ForEach-Object { $out.Add($_.FullName.Substring($root.Length+1) + "  (" + $_.Length + "b)") }

Hdr "ROUTES / APP / MAIN"
Get-ChildItem site\src -Recurse -File -Include *Routes*.tsx,App.tsx,main.tsx | ForEach-Object {
  $out.Add("----- " + $_.FullName.Substring($root.Length+1))
  $out.Add((Get-Content $_.FullName -Raw -Encoding UTF8))
}

Hdr "HOME PAGE (first 220 lines)"
 $home = Get-ChildItem site\src\pages -Recurse -File | Where-Object { $_.Name -match "Home|Landing|Index" } | Select-Object -First 1
if($home){ $out.Add("----- " + $home.FullName.Substring($root.Length+1)); (Get-Content $home.FullName -Encoding UTF8 | Select-Object -First 220) | ForEach-Object { $out.Add($_) } } else { $out.Add("NOT FOUND") }

Hdr "SITE HTTP/API USAGE"
Get-ChildItem site\src -Recurse -Include *.ts,*.tsx -File | Select-String -Pattern "axios|fetch\(|VITE_|apiBase" | Select-Object -First 25 | ForEach-Object { $out.Add($_.Path.Substring($root.Length+1) + ":" + $_.LineNumber + ": " + $_.Line.Trim()) }

Hdr "BACKEND include_router"
Get-ChildItem backend\app -Recurse -Filter *.py | Select-String -Pattern "include_router" | Select-Object -First 60 | ForEach-Object { $out.Add($_.Path.Substring($root.Length+1) + ":" + $_.LineNumber + ": " + $_.Line.Trim()) }

Hdr "MODELS __init__ + psych_test head"
 $out.Add((Get-Content backend\app\models\__init__.py -Raw -Encoding UTF8))
 $out.Add(((Get-Content backend\app\models\psych_test.py -Encoding UTF8 -TotalCount 45) -join "`n"))

Hdr "API psych_tests.py head (imports/deps)"
(Get-Content backend\app\api\v1\psych_tests.py -Encoding UTF8 -TotalCount 70) | ForEach-Object { $out.Add($_) }

Hdr "AUTH DEPS USAGE in psych_tests.py"
Select-String -Path backend\app\api\v1\psych_tests.py -Pattern "Depends\(" | Select-Object -First 15 | ForEach-Object { $out.Add($_.LineNumber.ToString() + ": " + $_.Line.Trim()) }

Hdr "MENU REGISTRY anchors"
Select-String -Path backend\app\core\menu_registry.py -Pattern "psych-form-builder|MENU_GROUPS|def resolve_menu|def menu_title" -Context 2,6 | ForEach-Object { $out.Add("### line " + $_.LineNumber); $out.Add($_.Context.PreContext -join "`n"); $out.Add($_.Line); $out.Add($_.Context.PostContext -join "`n") }

Hdr "FRONTEND TREE"
Get-ChildItem frontend\src -File | ForEach-Object { $out.Add($_.Name) }
Get-ChildItem frontend\src\pages -File | ForEach-Object { $out.Add("pages/" + $_.Name) }
Get-ChildItem frontend\src\components -File -ErrorAction SilentlyContinue | ForEach-Object { $out.Add("components/" + $_.Name) }

Hdr "PsychTestCenterPage head"
(Get-Content frontend\src\pages\PsychTestCenterPage.tsx -Encoding UTF8 -TotalCount 45) | ForEach-Object { $out.Add($_) }

Hdr "PACKAGE.JSON (site + frontend)"
 $out.Add((Get-Content site\package.json -Raw -Encoding UTF8))
 $out.Add((Get-Content frontend\package.json -Raw -Encoding UTF8))

Hdr "ALEMBIC HEADS"
Push-Location backend
& C:\rosepsy\runtime\venv\Scripts\python.exe -m alembic heads 2>&1 | ForEach-Object { $out.Add([string]$_) }
Pop-Location

 $out | Out-File C:\rosepsy\app\_phase84_probe.txt -Encoding utf8
Write-Host "PROBE WRITTEN: C:\rosepsy\app\_phase84_probe.txt  lines=" $out.Count
Get-Content C:\rosepsy\app\_phase84_probe.txt -Raw -Encoding UTF8 | Set-Clipboard
Write-Host "COPIED TO CLIPBOARD - paste here (Ctrl+V)"
