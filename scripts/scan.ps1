# Scans files with Microsoft Defender and fails if it finds a threat. First it
# checks that Defender catches the standard, harmless EICAR test file, so that a
# scanner that isn't working can't pass for a clean result.
param([Parameter(Mandatory)][string]$Path)
$ErrorActionPreference = "Stop"

$defender = Get-ChildItem "$env:ProgramData/Microsoft/Windows Defender/Platform/*/MpCmdRun.exe" -ErrorAction SilentlyContinue |
  Sort-Object FullName | Select-Object -Last 1
$command = if ($defender) { $defender.FullName } else { "$env:ProgramFiles/Windows Defender/MpCmdRun.exe" }
if (-not (Test-Path $command)) { throw "Microsoft Defender is not available" }

& $command -SignatureUpdate | Out-Host
if ($LASTEXITCODE) { & $command -SignatureUpdate -MMPC | Out-Host }
$status = Get-MpComputerStatus

# -DisableRemediation also makes Defender ignore any folder exclusions.
function Scan([string]$target) {
  & $command -Scan -ScanType 3 -File $target -DisableRemediation | Out-Host
  $LASTEXITCODE
}

# Written in two halves so this script isn't detected as the test file itself.
$control = Join-Path ([IO.Path]::GetTempPath()) "eicar-test.txt"
[IO.File]::WriteAllText($control, 'X5O!P%@AP[4\PZX54(P^)7CC)7}$EICAR-' + 'STANDARD-ANTIVIRUS-TEST-FILE!$H+H*')
try { $controlResult = Scan $control } finally { Remove-Item $control -Force -ErrorAction SilentlyContinue }
if ($controlResult -ne 2) { throw "Defender did not detect the test file (code $controlResult), so its results can't be trusted" }

$results = foreach ($file in Get-ChildItem $Path -File -Recurse) {
  $code = Scan $file.FullName
  $hash = (Get-FileHash $file.FullName -Algorithm SHA256).Hash.ToLower()
  $verdict = switch ($code) { 0 { "clean" } 2 { "THREAT FOUND" } default { "scan failed ($code)" } }
  [pscustomobject]@{ Name = $file.Name; Verdict = $verdict; Hash = $hash }
}
if (-not $results) { throw "There was nothing to scan in $Path" }

$summary = ($results | ForEach-Object { "$($_.Name): $($_.Verdict), sha256 $($_.Hash)" }) -join ". "
Write-Host "::notice title=Microsoft Defender::Definitions $($status.AntivirusSignatureVersion) of $($status.AntivirusSignatureLastUpdated.ToString('u')), test file detected. $summary"
if ($results.Verdict -ne "clean") { throw "Defender did not pass every file. $summary" }
