# First-time setup for a Windows PC that only has Git.
# Downloads private copies of Node.js (.tools\node, SHA-256 checked against
# nodejs.org) and Python (.tools\python, SHA-512 checked against nuget.org), makes
# the .venv the admin editor and source pipeline use, installs npm packages and
# prepares the map assets. No admin rights; nothing installed system-wide.
# Started by setup.cmd in the repo root. Does not touch source data or anything
# outside this repository, except putting back tracked data files that are missing (step 5).
# Related: run.cmd and kiosk.cmd (launchers), README.md "Set up on a new computer".

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'   # Invoke-WebRequest is very slow with the progress bar on
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$NodeVersion = '22.23.2'                   # version the app is tested on
$PythonVersion = '3.12.10'                 # version the geometry scripts are tested on
$Root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$Tools = Join-Path $Root '.tools'
$NodeDir = Join-Path $Tools 'node'
$NodeExe = Join-Path $NodeDir 'node.exe'

function Write-Step($text) { Write-Host "`n== $text" -ForegroundColor Cyan }

Set-Location $Root

# 1. Node.js
$haveNode = (Test-Path $NodeExe) -and ((& $NodeExe -v) -eq "v$NodeVersion")
if ($haveNode) {
  Write-Step "Node.js v$NodeVersion already in .tools\node"
} else {
  $arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'x64' }
  $name = "node-v$NodeVersion-win-$arch"
  $base = "https://nodejs.org/dist/v$NodeVersion"
  New-Item -ItemType Directory -Force $Tools | Out-Null
  $zip = Join-Path $Tools "$name.zip"

  Write-Step "Downloading Node.js v$NodeVersion ($arch) from nodejs.org"
  Invoke-WebRequest "$base/$name.zip" -OutFile $zip -UseBasicParsing
  $sums = (Invoke-WebRequest "$base/SHASUMS256.txt" -UseBasicParsing).Content
  $expected = ($sums -split "`n" | Where-Object { $_.Trim() -match ('\s' + [regex]::Escape("$name.zip") + '$') }) -replace '\s.*$', ''
  $actual = (Get-FileHash $zip -Algorithm SHA256).Hash.ToLower()
  if (-not $expected -or $actual -ne $expected.Trim().ToLower()) {
    Remove-Item $zip -Force
    throw "Node.js download failed its checksum. Nothing was installed; run setup.cmd again."
  }

  Write-Step 'Unpacking Node.js into .tools\node'
  if (Test-Path $NodeDir) { Remove-Item $NodeDir -Recurse -Force }
  Expand-Archive $zip -DestinationPath $Tools -Force
  Rename-Item (Join-Path $Tools $name) 'node'
  Remove-Item $zip -Force
}
$env:PATH = "$NodeDir;$env:PATH"
Write-Host "node $(& node -v), npm $(& npm.cmd -v)"

# 2. npm packages
Write-Step 'Installing npm packages (a few minutes the first time)'
& npm.cmd ci
if ($LASTEXITCODE -ne 0) {
  Write-Host 'npm ci failed with the bundled npm; retrying with npm 11.6.2' -ForegroundColor Yellow
  & npx.cmd --yes npm@11.6.2 ci
  if ($LASTEXITCODE -ne 0) { throw 'npm ci failed. Check the internet connection and run setup.cmd again.' }
}

# 3. Python for the admin navigation editor and the source pipeline
$VenvPython = Join-Path $Root '.venv\Scripts\python.exe'
$PyDir = Join-Path $Tools 'python'
$PyExe = Join-Path $PyDir 'tools\python.exe'
$havePy = (Test-Path $PyExe) -and ((& $PyExe --version) -eq "Python $PythonVersion")
if ($havePy) {
  Write-Step "Python $PythonVersion already in .tools\python"
} else {
  $pkg = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'pythonarm64' } else { 'python' }
  Write-Step "Downloading Python $PythonVersion from nuget.org (python.org's official package)"
  $entry = Invoke-RestMethod ((Invoke-RestMethod "https://api.nuget.org/v3/registration5-semver1/$pkg/$PythonVersion.json" -UseBasicParsing).catalogEntry) -UseBasicParsing
  $zip = Join-Path $Tools "$pkg.$PythonVersion.zip"
  Invoke-WebRequest "https://api.nuget.org/v3-flatcontainer/$pkg/$PythonVersion/$pkg.$PythonVersion.nupkg" -OutFile $zip -UseBasicParsing
  $sha = [Security.Cryptography.SHA512]::Create()
  $stream = [IO.File]::OpenRead($zip)
  try { $actual = [Convert]::ToBase64String($sha.ComputeHash($stream)) } finally { $stream.Dispose() }
  if ($entry.packageHashAlgorithm -ne 'SHA512' -or $actual -ne $entry.packageHash) {
    Remove-Item $zip -Force
    throw "Python download failed its checksum. Nothing was installed; run setup.cmd again."
  }
  Write-Step 'Unpacking Python into .tools\python'
  if (Test-Path $PyDir) { Remove-Item $PyDir -Recurse -Force }
  Expand-Archive $zip -DestinationPath $PyDir -Force
  Remove-Item $zip -Force
  if (Test-Path $VenvPython) { Remove-Item (Join-Path $Root '.venv') -Recurse -Force }
}
if (-not (Test-Path $VenvPython)) {
  Write-Step 'Creating .venv'
  & $PyExe -m venv (Join-Path $Root '.venv')
  if ($LASTEXITCODE -ne 0) { throw 'Could not create .venv.' }
}
Write-Step 'Installing Python packages (shapely, numpy, Pillow, PyMuPDF, CairoSVG)'
& $VenvPython -m pip install --disable-pip-version-check -q -r scripts\semantic-map\requirements.txt -r scripts\map-ingest\requirements.txt
if ($LASTEXITCODE -ne 0) { throw 'pip install failed. Check the internet connection and run setup.cmd again.' }
& $VenvPython -c "import shapely, numpy, PIL, pymupdf, cairo; print('Python packages OK')"
if ($LASTEXITCODE -ne 0) { throw 'Python packages did not import.' }

# 4. Admin login file for the CMS
$envLocal = Join-Path $Root 'apps\web\.env.local'
if (-not (Test-Path $envLocal)) {
  Copy-Item (Join-Path $Root 'apps\web\.env.example') $envLocal
  Write-Step 'Created apps\web\.env.local (set a CMS password there before using /cms)'
}

# 5. Missing data files
# A pull that stopped half way (a file open in another program, a lost connection) or a deleted
# file can leave tracked map data missing, and prepare:maps then stops on it. Put back only the
# files that git tracks and that are missing from the folder; changed files are left as they are.
if (Test-Path (Join-Path $Root '.git')) {
  $previousPreference = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  $missing = @(& git -C $Root -c core.quotepath=off diff --name-only --diff-filter=D HEAD -- data content maps | Where-Object { $_ })
  $listed = $LASTEXITCODE
  $ErrorActionPreference = $previousPreference
  if ($listed -ne 0) {
    Write-Host 'Could not ask git which data files are missing; continuing.' -ForegroundColor Yellow
  } elseif ($missing.Count -gt 0) {
    Write-Step "Restoring $($missing.Count) missing data file(s) from git"
    $missing | ForEach-Object { Write-Host "  $_" }
    & git -C $Root checkout HEAD -- $missing
    if ($LASTEXITCODE -ne 0) { throw 'Could not restore the missing data files. Run "git status" in this folder and send the output.' }
  }
}

# 6. Map assets
Write-Step 'Preparing map assets'
& npm.cmd run prepare:maps
if ($LASTEXITCODE -ne 0) { throw 'prepare:maps failed; see the messages above.' }

Write-Step 'Setup finished'
Write-Host 'Start the app:            .\run.cmd     (then open http://localhost:3001)'
Write-Host 'Start it as the kiosk:    .\kiosk.cmd   (production build, faster)'
