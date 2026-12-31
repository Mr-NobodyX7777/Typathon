# Downloads a private copy of Node.js for Typathon. No administrator rights needed.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'x64' }
$base = 'https://nodejs.org/dist/latest-v24.x'
$dest = Join-Path $env:LOCALAPPDATA 'Typathon\node'
$tmp = Join-Path $env:TEMP ('typathon-node-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $tmp | Out-Null
try {
  Write-Host 'Downloading Node.js (only needed once)...'
  Invoke-WebRequest "$base/SHASUMS256.txt" -OutFile "$tmp\sums" -UseBasicParsing
  $line = Get-Content "$tmp\sums" | Where-Object { $_ -match "node-v[\d.]+-win-$arch\.zip$" } | Select-Object -First 1
  if (-not $line) { throw "No Node.js download found for win-$arch." }
  $hash, $name = $line -split '\s+'
  Invoke-WebRequest "$base/$name" -OutFile "$tmp\$name" -UseBasicParsing
  if ((Get-FileHash "$tmp\$name" -Algorithm SHA256).Hash -ne $hash) { throw 'Checksum mismatch.' }
  Expand-Archive "$tmp\$name" -DestinationPath $tmp
  New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
  if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
  Move-Item (Join-Path $tmp ($name -replace '\.zip$', '')) $dest
} finally {
  Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
}
