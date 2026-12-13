# Measurement runner for one Vitest test file (read-only investigation; does not change repo files).
# Usage: powershell -NoProfile -File measure-file.ps1 -Rel tests/unit/x.test.ts -Heap default|8192 -OutDir <evidence dir>
# Samples the working set of the whole process tree (vitest root + forked workers) every 500 ms,
# and sets BelowNormal priority on every process in that tree.
param(
  [Parameter(Mandatory = $true)][string]$Rel,
  [string]$Heap = 'default',
  [Parameter(Mandatory = $true)][string]$OutDir,
  [int]$TimeoutSec = 600
)
$ErrorActionPreference = 'Continue'
$env:TEMP = 'E:\tmp\waysvg'
$env:TMP = 'E:\tmp\waysvg'
$env:NO_COLOR = '1'
if (-not (Test-Path $env:TEMP)) { New-Item -ItemType Directory -Path $env:TEMP -Force | Out-Null }

$repo = 'E:\tmp\waysvg\sandbox'
$safe = ($Rel -replace '[\\/]', '_') + '.' + $Heap
$logDir = Join-Path $OutDir 'logs'
New-Item -ItemType Directory -Path $logDir -Force | Out-Null
$stdout = Join-Path $logDir "$safe.stdout.log"
$stderr = Join-Path $logDir "$safe.stderr.log"

if ($Heap -eq 'default') {
  Remove-Item Env:NODE_OPTIONS -ErrorAction SilentlyContinue
} else {
  $env:NODE_OPTIONS = "--max-old-space-size=$Heap"
}

$node = (Get-Command node).Source
$vitest = Join-Path $repo 'node_modules\vitest\vitest.mjs'
# Output redirection goes through cmd.exe: Start-Process with -RedirectStandardOutput returns a null ExitCode.
$cmdLine = "`"$node`" `"$vitest`" run $Rel --reporter=verbose --logHeapUsage > `"$stdout`" 2> `"$stderr`""

$sw = [System.Diagnostics.Stopwatch]::StartNew()
$p = Start-Process -FilePath 'cmd.exe' -ArgumentList @('/d', '/s', '/c', "`"$cmdLine`"") -WorkingDirectory $repo `
  -PassThru -WindowStyle Hidden
Remove-Item Env:NODE_OPTIONS -ErrorAction SilentlyContinue
try { $p.PriorityClass = 'BelowNormal' } catch {}

$peakTreeBytes = [long]0
$peakProcBytes = [long]0
$peakProcCount = 0
$timedOut = $false
$niced = @{}

while (-not $p.HasExited) {
  if ($sw.Elapsed.TotalSeconds -gt $TimeoutSec) {
    $timedOut = $true
    & taskkill /T /F /PID $p.Id 2>$null | Out-Null
    break
  }
  $cim = Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId -ErrorAction SilentlyContinue
  $ids = New-Object 'System.Collections.Generic.HashSet[int]'
  [void]$ids.Add($p.Id)
  $changed = $true
  while ($changed) {
    $changed = $false
    foreach ($c in $cim) {
      if ($ids.Contains([int]$c.ParentProcessId) -and -not $ids.Contains([int]$c.ProcessId)) {
        [void]$ids.Add([int]$c.ProcessId)
        $changed = $true
      }
    }
  }
  $sum = [long]0
  $count = 0
  foreach ($id in $ids) {
    $proc = Get-Process -Id $id -ErrorAction SilentlyContinue
    if ($null -eq $proc) { continue }
    $count++
    $sum += $proc.WorkingSet64
    if ($proc.PeakWorkingSet64 -gt $peakProcBytes) { $peakProcBytes = $proc.PeakWorkingSet64 }
    if (-not $niced.ContainsKey($id)) {
      try { $proc.PriorityClass = 'BelowNormal' } catch {}
      $niced[$id] = $true
    }
  }
  if ($sum -gt $peakTreeBytes) { $peakTreeBytes = $sum }
  if ($count -gt $peakProcCount) { $peakProcCount = $count }
  Start-Sleep -Milliseconds 500
}
$p.WaitForExit()
$exitCode = $p.ExitCode
$sw.Stop()

$outText = if (Test-Path $stdout) { Get-Content -Raw $stdout } else { '' }
$errText = if (Test-Path $stderr) { Get-Content -Raw $stderr } else { '' }
$oom = [bool]($errText + $outText -match 'heap out of memory|JavaScript heap|FATAL ERROR|Allocation failed')

$result = [ordered]@{
  file = $Rel
  heap = $Heap
  exitCode = $exitCode
  wallMs = [int]$sw.ElapsedMilliseconds
  peakTreeMB = [math]::Round($peakTreeBytes / 1MB, 1)
  peakSingleProcMB = [math]::Round($peakProcBytes / 1MB, 1)
  peakProcessCount = $peakProcCount
  timedOut = $timedOut
  oomSignature = $oom
  stdout = $stdout
  stderr = $stderr
}
$result | ConvertTo-Json -Depth 3
