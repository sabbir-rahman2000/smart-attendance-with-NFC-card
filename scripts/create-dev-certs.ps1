param(
    [Parameter(Mandatory = $true)]
    [ValidatePattern('^[a-zA-Z0-9.:-]+$')]
    [string]$ServerHost
)

$ErrorActionPreference = 'Stop'

if (-not (Get-Command openssl -ErrorAction SilentlyContinue)) {
    throw 'OpenSSL is required. Install OpenSSL or use Git for Windows, then reopen PowerShell.'
}

$certDir = Join-Path (Split-Path -Parent $PSScriptRoot) 'certs'
if (Test-Path $certDir) {
    $existingFiles = Get-ChildItem -Force -File $certDir
    if ($existingFiles.Count -gt 0) {
        throw "Certificate files already exist in $certDir. Back them up or use a different directory; this script will not replace them."
    }
}

New-Item -ItemType Directory -Force -Path $certDir | Out-Null
$caKey = Join-Path $certDir 'ca.key'
$caCert = Join-Path $certDir 'ca.crt'
$serverKey = Join-Path $certDir 'server.key'
$serverCsr = Join-Path $certDir 'server.csr'
$serverCert = Join-Path $certDir 'server.crt'
$deviceKey = Join-Path $certDir 'device.key'
$deviceCsr = Join-Path $certDir 'device.csr'
$deviceCert = Join-Path $certDir 'device.crt'
$serverExt = Join-Path $certDir 'server.ext'
$deviceExt = Join-Path $certDir 'device.ext'

$ipAddress = $null
$serverName = @"
[alt_names]
DNS.1 = localhost
DNS.2 = $ServerHost
"@
if ([System.Net.IPAddress]::TryParse($ServerHost, [ref]$ipAddress)) {
    $serverName = @"
[alt_names]
DNS.1 = localhost
IP.1 = $ServerHost
"@
}

@"
basicConstraints=critical,CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=@alt_names
$serverName
"@ | Set-Content -Encoding ascii $serverExt

@"
basicConstraints=critical,CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=clientAuth
"@ | Set-Content -Encoding ascii $deviceExt

try {
    & openssl req -x509 -newkey rsa:3072 -sha256 -days 3650 -nodes `
        -keyout $caKey -out $caCert -subj '/CN=Smart Attendance Development Root CA' `
        -addext 'basicConstraints=critical,CA:TRUE' `
        -addext 'keyUsage=critical,keyCertSign,cRLSign'
    if ($LASTEXITCODE -ne 0) { throw 'OpenSSL failed to create the development CA.' }

    & openssl req -new -newkey rsa:2048 -nodes -sha256 `
        -keyout $serverKey -out $serverCsr -subj "/CN=$ServerHost"
    if ($LASTEXITCODE -ne 0) { throw 'OpenSSL failed to create the server CSR.' }
    & openssl x509 -req -sha256 -days 825 -in $serverCsr -CA $caCert -CAkey $caKey `
        -CAcreateserial -out $serverCert -extfile $serverExt
    if ($LASTEXITCODE -ne 0) { throw 'OpenSSL failed to sign the server certificate.' }

    & openssl req -new -newkey rsa:2048 -nodes -sha256 `
        -keyout $deviceKey -out $deviceCsr -subj '/CN=attendance-device-01'
    if ($LASTEXITCODE -ne 0) { throw 'OpenSSL failed to create the device CSR.' }
    & openssl x509 -req -sha256 -days 365 -in $deviceCsr -CA $caCert -CAkey $caKey `
        -CAcreateserial -out $deviceCert -extfile $deviceExt
    if ($LASTEXITCODE -ne 0) { throw 'OpenSSL failed to sign the device certificate.' }

    & openssl x509 -in $deviceCert -noout -serial
    if ($LASTEXITCODE -ne 0) { throw 'OpenSSL could not read the device certificate serial.' }
}
finally {
    Remove-Item -ErrorAction SilentlyContinue $serverCsr, $deviceCsr, $serverExt, $deviceExt
}

Write-Host "Development certificates created in $certDir. Protect ca.key and device.key; do not commit them."
