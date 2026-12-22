# Packs an already built STUDIÉ into the MSIX file the Microsoft Store accepts.
# Run `npm run desktop:build:windows` first. Needs the Windows SDK.
#
# The Store signs the package itself, so the result is deliberately unsigned.
param(
  [string]$Exe = "$PSScriptRoot/../src-tauri/target/x86_64-pc-windows-msvc/release/studie.exe",
  [string]$Out = "$PSScriptRoot/../STUDIE-Store-x64.msix"
)
$ErrorActionPreference = "Stop"

if (-not (Test-Path $Exe)) { throw "Build the app first: $Exe does not exist." }
$sdk = Get-ChildItem "${env:ProgramFiles(x86)}/Windows Kits/10/bin/10.*/x64/makeappx.exe" |
  Sort-Object { [version]$_.Directory.Parent.Name } | Select-Object -Last 1
if (-not $sdk) { throw "The Windows SDK is not installed." }
$tools = $sdk.Directory.FullName

$identity = Get-Content "$PSScriptRoot/identity.json" -Raw -Encoding utf8 | ConvertFrom-Json
$version = (Get-Content "$PSScriptRoot/../package.json" -Raw | ConvertFrom-Json).version + ".0"

$stage = Join-Path ([IO.Path]::GetTempPath()) "studie-msix-$([guid]::NewGuid())"
New-Item -ItemType Directory "$stage/files" | Out-Null
try {
  Copy-Item $Exe "$stage/files/studie.exe"
  Copy-Item "$PSScriptRoot/assets" "$stage/files/assets" -Recurse

  $manifest = Get-Content "$PSScriptRoot/AppxManifest.xml" -Raw -Encoding utf8
  $values = @{
    NAME = $identity.name; PUBLISHER = $identity.publisher; VERSION = $version
    DISPLAY_NAME = $identity.displayName; PUBLISHER_DISPLAY_NAME = $identity.publisherDisplayName
  }
  foreach ($key in $values.Keys) {
    $manifest = $manifest.Replace("{{$key}}", [Security.SecurityElement]::Escape($values[$key]))
  }
  [IO.File]::WriteAllText("$stage/files/AppxManifest.xml", $manifest)

  # Indexes the icon sizes, so Windows picks a sharp one for each place.
  & "$tools/makepri.exe" createconfig /cf "$stage/priconfig.xml" /dq en-US /o | Out-Null
  if ($LASTEXITCODE) { throw "makepri createconfig failed" }
  # Keep every size in one index. By default the larger ones are split into separate
  # files, which only work as resource packages in a bundle.
  $config = [xml](Get-Content "$stage/priconfig.xml" -Raw)
  $config.SelectNodes("//packaging") | ForEach-Object { $_.ParentNode.RemoveChild($_) | Out-Null }
  $config.Save("$stage/priconfig.xml")
  & "$tools/makepri.exe" new /pr "$stage/files" /cf "$stage/priconfig.xml" /mn "$stage/files/AppxManifest.xml" /of "$stage/files/resources.pri" /o
  if ($LASTEXITCODE) { throw "makepri new failed" }

  & "$tools/makeappx.exe" pack /d "$stage/files" /p $Out /o
  if ($LASTEXITCODE) { throw "makeappx failed" }
  Write-Host "Created $Out ($($identity.name) $version)"
} finally {
  Remove-Item $stage -Recurse -Force
}
