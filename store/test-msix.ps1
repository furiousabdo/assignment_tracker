# Installs the Store package on this computer with a throwaway certificate, opens
# it, and checks that it keeps running and creates its database. Meant for CI:
# run it as administrator, on a machine you don't mind changing.
#
# -Certify also runs the Windows App Certification Kit, which covers part of what
# the Store checks. Its findings are reported, but don't fail the test.
param([Parameter(Mandatory)][string]$Package, [string]$Screenshot, [switch]$Certify)
$ErrorActionPreference = "Stop"

$identity = Get-Content "$PSScriptRoot/identity.json" -Raw -Encoding utf8 | ConvertFrom-Json
$tools = (Get-ChildItem "${env:ProgramFiles(x86)}/Windows Kits/10/bin/10.*/x64/signtool.exe" |
  Sort-Object { [version]$_.Directory.Parent.Name } | Select-Object -Last 1).FullName

$signed = Join-Path ([IO.Path]::GetTempPath()) "studie-test.msix"
$cer = Join-Path ([IO.Path]::GetTempPath()) "studie-test.cer"
Copy-Item $Package $signed -Force
$cert = New-SelfSignedCertificate -Type Custom -Subject $identity.publisher -KeyUsage DigitalSignature `
  -CertStoreLocation Cert:\CurrentUser\My -TextExtension @("2.5.29.37={text}1.3.6.1.5.5.7.3.3", "2.5.29.19={text}")
Export-Certificate -Cert $cert -FilePath $cer | Out-Null
$trusted = Import-Certificate -FilePath $cer -CertStoreLocation Cert:\LocalMachine\TrustedPeople

try {
  & $tools sign /fd SHA256 /sha1 $cert.Thumbprint $signed
  if ($LASTEXITCODE) { throw "signtool failed" }

  Add-AppxPackage $signed
  $app = Get-AppxPackage $identity.name
  if (-not $app) { throw "The package was not installed" }

  Start-Process "shell:AppsFolder\$($app.PackageFamilyName)!STUDIE"
  $db = "$env:LOCALAPPDATA/Packages/$($app.PackageFamilyName)/LocalCache/Roaming/app.studie.desktop/studie.db"
  foreach ($i in 1..40) { if (Test-Path $db) { break }; Start-Sleep 1 }
  Start-Sleep 5

  if ($Screenshot) {
    Add-Type -AssemblyName System.Windows.Forms, System.Drawing
    $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
    $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
    [System.Drawing.Graphics]::FromImage($bmp).CopyFromScreen(0, 0, 0, 0, $bmp.Size)
    $bmp.Save($Screenshot)
  }

  $process = Get-Process studie -ErrorAction SilentlyContinue |
    Where-Object { $_.Path -like "$($app.InstallLocation)*" }
  if (-not $process) { throw "STUDIÉ is not running from the installed package" }
  if (-not (Test-Path $db)) { throw "The database was not created at $db" }
  Write-Host "Installed $($app.PackageFullName), running, database at $db"

  $process | Stop-Process -Force
  Remove-AppxPackage $app.PackageFullName

  if ($Certify) {
    $kit = "${env:ProgramFiles(x86)}/Windows Kits/10/App Certification Kit/appcert.exe"
    $report = Join-Path ([IO.Path]::GetTempPath()) "studie-certification.xml"
    Remove-Item $report -ErrorAction SilentlyContinue
    if (Test-Path $kit) {
      & $kit reset | Out-Null
      & $kit test -appxpackagepath $signed -reportoutputpath $report | Out-Host
    }
    if (Test-Path $report) {
      $xml = [xml](Get-Content $report -Raw)
      $tests = $xml.SelectNodes("//TEST")
      $open = $tests | Where-Object { $_.RESULT.InnerText.Trim() -ne "PASS" } | ForEach-Object {
        $why = ($_.SelectNodes(".//MESSAGE") | ForEach-Object { $_.TEXT }) -join "; "
        "$($_.NAME) (optional: $($_.OPTIONAL)): $($_.RESULT.InnerText.Trim()). $why"
      }
      Write-Host "::notice title=Certification kit::Overall $($xml.REPORT.OVERALL_RESULT), $($tests.Count) tests. $($open -join ' | ')"
    } else {
      Write-Host "::warning title=Certification kit::It did not produce a report on this machine."
    }
  }
} finally {
  $trusted, $cert | ForEach-Object { Remove-Item $_.PSPath -ErrorAction SilentlyContinue }
}
