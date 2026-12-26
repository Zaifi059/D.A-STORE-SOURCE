# Run once before first docker compose up (creates self-signed cert for dev/VPS trial).
# Production: replace with Let's Encrypt (certbot) and mount real certs into docker/ssl/.
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$key = Join-Path $dir 'selfsigned.key'
$crt = Join-Path $dir 'selfsigned.crt'
if ((Test-Path $crt) -and (Test-Path $key)) { Write-Host 'SSL files already exist.'; exit 0 }
$openssl = Get-Command openssl -ErrorAction SilentlyContinue
if (-not $openssl) {
  $gitOpenssl = "${env:ProgramFiles}\Git\usr\bin\openssl.exe"
  if (Test-Path $gitOpenssl) { $openssl = Get-Command $gitOpenssl }
}
if (-not $openssl) { throw 'openssl not found. Install OpenSSL or Git for Windows, then retry.' }
& $openssl.Source req -x509 -nodes -days 365 -newkey rsa:2048 `
  -keyout $key -out $crt `
  -subj "/CN=dastore.local/O=D.A STORE"
Write-Host "Wrote $crt and $key"