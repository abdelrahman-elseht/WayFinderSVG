# Full `vitest run` (all included files, config pool) in the sandbox copy with an 8192 MB heap, sampling the process tree.
# Not run at default heap (that is the failing condition and is not repeated here).
param([int]$TimeoutSec = 900)
$ErrorActionPreference = 'Continue'
$env:TEMP = 'E:\tmp\waysvg'
$env:TMP = 'E:\tmp\waysvg'
$env:NO_COLOR = '1'
$env:NODE_OPTIONS = '--max-old-space-size=8192'
$repo = 'E:\tmp\waysvg\sandbox'
$ev = 'F:\projects\WaySvgOpt\artifacts\perf\vitest-oom-2026-12-13'
$stdout = Join-Path $ev 'logs\FULL.8192.w4.stdout.log'
$stderr = Join-Path $ev 'logs\FULL.8192.w4.stderr.log'
$node = (Get-Command node).Source
$vitest = Join-Path $repo 'node_modules\vitest\vitest.mjs'
$cmdLine = "`"$node`" `"$vitest`" run --maxWorkers=4 --reporter=verbose --logHeapUsage > `"$stdout`" 2> `"$stderr`""
Remove-Item Env:NODE_OPTIONS -ErrorAction SilentlyContinue
$env:NODE_OPTIONS = '--max-old-space-size=8192'
$sw = [System.Diagnostics.Stopwatch]::StartNew()
$p = Start-Process -FilePath 'cmd.exe' -ArgumentList @('/d', '/s', '/c', "`"$cmdLine`"") -WorkingDirectory $repo -PassThru -WindowStyle Hidden
Remove-Item Env:NODE_OPTIONS -ErrorAction SilentlyContinue
$peakTree = [long]0; $peakProc = [long]0; $peakCount = 0; $timedOut = $false; $niced = @{}
$samples = New-Object System.Collections.Generic.List[string]
while (-not $p.HasExited) {
  if ($sw.Elapsed.TotalSeconds -gt $TimeoutSec) { $timedOut = $true; & taskkill /T /F /PID $p.Id 2>$null | Out-Null; break }
  $cim = Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId -ErrorAction SilentlyContinue
  $ids = New-Object 'System.Collections.Generic.HashSet[int]'
  [void]$ids.Add($p.Id)
  $changed = $true
  while ($changed) { $changed = $false; foreach ($c in $cim) { if ($ids.Contains([int]$c.ParentProcessId) -and -not $ids.Contains([int]$c.ProcessId)) { [void]$ids.Add([int]$c.ProcessId); $changed = $true } } }
  $sum = [long]0; $count = 0
  foreach ($id in $ids) {
    $proc = Get-Process -Id $id -ErrorAction SilentlyContinue
    if ($null -eq $proc) { continue }
    $count++; $sum += $proc.WorkingSet64
    if ($proc.PeakWorkingSet64 -gt $peakProc) { $peakProc = $proc.PeakWorkingSet64 }
    if (-not $niced.ContainsKey($id)) { try { $proc.PriorityClass = 'BelowNormal' } catch {}; $niced[$id] = $true }
  }
  if ($sum -gt $peakTree) { $peakTree = $sum }
  if ($count -gt $peakCount) { $peakCount = $count }
  $samples.Add(("{0},{1},{2}" -f [int]$sw.Elapsed.TotalSeconds, $count, [math]::Round($sum / 1MB, 1)))
  Start-Sleep -Milliseconds 500
}
$p.WaitForExit()
$sw.Stop()
$samples | Set-Content -Path (Join-Path $ev 'logs\FULL.8192.w4.samples.csv') -Encoding utf8
$result = [ordered]@{
  file = 'FULL (all config includes) --maxWorkers=4'; heap = '8192'; exitCode = $p.ExitCode; wallMs = [int]$sw.ElapsedMilliseconds
  peakTreeMB = [math]::Round($peakTree / 1MB, 1); peakSingleProcMB = [math]::Round($peakProc / 1MB, 1)
  peakProcessCount = $peakCount; timedOut = $timedOut
}
$result | ConvertTo-Json -Depth 3 | Set-Content -Path (Join-Path $ev 'full-run-8192-w4.json') -Encoding utf8
Get-Content (Join-Path $ev 'full-run-8192-w4.json')
