# First-time setup for a Windows PC that only has Git.
# Downloads a private copy of Node.js into .tools\node (no admin rights, nothing
# installed system-wide), checks its SHA-256 against nodejs.org, installs npm
# packages and prepares the map assets. Started by setup.cmd in the repo root.
# Does not touch source data, Python, or anything outside this repository.
# Related: run.cmd and kiosk.cmd (launchers), README.md "Set up on a new computer".

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'   # Invoke-WebRequest is very slow with the progress bar on
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$NodeVersion = '22.23.2'                   # version the app is tested on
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

# 3. Admin login file for the CMS
$envLocal = Join-Path $Root 'apps\web\.env.local'
if (-not (Test-Path $envLocal)) {
  Copy-Item (Join-Path $Root 'apps\web\.env.example') $envLocal
  Write-Step 'Created apps\web\.env.local (set a CMS password there before using /cms)'
}

# 4. Map assets
Write-Step 'Preparing map assets'
& npm.cmd run prepare:maps
if ($LASTEXITCODE -ne 0) { throw 'prepare:maps failed; see the messages above.' }

Write-Step 'Setup finished'
Write-Host 'Start the app:            .\run.cmd     (then open http://localhost:3000)'
Write-Host 'Start it as the kiosk:    .\kiosk.cmd   (production build, faster)'
