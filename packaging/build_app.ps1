<#
Build the standalone Racecraft app with PyInstaller.

Run from the repo root, in the project venv. Builds the interface first, every
time (a build left from older code would otherwise ship), then freezes everything
into dist\Racecraft\Racecraft.exe, which needs
no Python. That folder is directly sideloadable on its own (zip and copy), and
is also what build_msix.ps1 wraps.

    powershell -ExecutionPolicy Bypass -File packaging\build_app.ps1
#>
param(
    [string]$Python = "$PSScriptRoot\..\.venv\Scripts\python.exe"
)

$ErrorActionPreference = "Stop"
$repo = Resolve-Path "$PSScriptRoot\.."

# The program is made of the versions that were tested, and of no others.
$want = Get-Content "$PSScriptRoot\requirements.txt" | Where-Object { $_ -and $_ -notmatch "^#" }
$have = & $Python -m pip freeze --exclude-editable
$other = Compare-Object $want $have
if ($other) { throw "Not the versions of packaging\requirements.txt: $(($other | ForEach-Object { $_.InputObject }) -join ', ')" }

Write-Host "Building the interface..."
Push-Location "$repo\web"
try {
    if (-not (Test-Path "$repo\web\node_modules")) { npm ci }
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "The interface build failed ($LASTEXITCODE)" }
} finally { Pop-Location }

& $Python -m PyInstaller "$repo\packaging\Racecraft.spec" --noconfirm `
    --distpath "$repo\dist" --workpath "$repo\build\pyi"
if ($LASTEXITCODE -ne 0) { throw "PyInstaller failed ($LASTEXITCODE)" }

# The licence and every bundled library's notice travel with the app (MIT, BSD and Apache require it).
& $Python "$repo\packaging\make_notices.py"
if ($LASTEXITCODE -ne 0) { throw "make_notices.py failed ($LASTEXITCODE)" }
Copy-Item "$repo\LICENSE", "$repo\THIRD_PARTY_NOTICES.txt" "$repo\dist\Racecraft" -Force

Write-Host ""
Write-Host "Built dist\Racecraft\Racecraft.exe"
Write-Host "Run it directly, or make an MSIX with build_msix.ps1."
