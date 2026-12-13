# Runs measure-file.ps1 for every Vitest-included test file, one at a time.
# Usage: powershell -NoProfile -File sweep.ps1 -Heap default|8192 [-Skip <pattern>]
param(
  [string]$Heap = 'default',
  [string]$Skip = ''
)
$ev = 'F:\projects\WaySvgOpt\artifacts\perf\vitest-oom-2026-12-13'
$repo = 'E:\tmp\waysvg\sandbox'
$files = @()
foreach ($d in @('tests\unit', 'tests\integration')) {
  $files += Get-ChildItem (Join-Path $repo $d) -Filter '*.test.*' -File | ForEach-Object { ($d -replace '\\', '/') + '/' + $_.Name }
}
$files = $files | Sort-Object
if ($Skip) { $files = $files | Where-Object { $_ -notmatch $Skip } }
$outDir = Join-Path $ev "raw-$Heap"
New-Item -ItemType Directory -Path $outDir -Force | Out-Null
$results = @()
foreach ($f in $files) {
  $json = & (Join-Path $ev 'measure-file.ps1') -Rel $f -Heap $Heap -OutDir $ev | Out-String
  $obj = $json | ConvertFrom-Json
  $results += $obj
  $line = "{0} | {1} | exit={2} | wall={3}ms | peakTree={4}MB | oom={5} | timeout={6}" -f $obj.file, $obj.heap, $obj.exitCode, $obj.wallMs, $obj.peakTreeMB, $obj.oomSignature, $obj.timedOut
  Write-Output $line
}
$results | ConvertTo-Json -Depth 4 | Set-Content -Path (Join-Path $ev "measure-$Heap.json") -Encoding utf8
Write-Output "DONE $Heap $($results.Count) files"
