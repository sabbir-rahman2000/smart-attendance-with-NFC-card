# Secure Smart Attendance

An NFC/RFID attendance system with an Arduino UNO, RC522 reader, ESP-01S Wi-Fi client, Nginx mutual TLS (mTLS) gateway, and a Next.js dashboard. Device requests are encrypted and authenticated; the API rejects unapproved certificates, stale timestamps, and reused nonces.

## Architecture

```text
RC522 -> Arduino UNO -> UART -> ESP-01S
                                 |
                                 | HTTPS + client certificate (port 8443)
                                 v
                         Nginx mTLS gateway
                                 |
                                 v
                    Next.js API -> Prisma -> SQLite
                                 |
                    Next.js dashboard + SSE
                                 ^
                   HTTPS (localhost:3010)
```

The app container is not published directly. Nginx serves the dashboard on host port `3010`, bound only to localhost; open `https://localhost:3010` with no login prompt. The device endpoint uses port `8443` and requires a trusted client certificate. Containers do not restart automatically; start them when needed and stop them with `docker compose down`.

## Features

- mTLS on the device-ingest listener, with server certificate verification on the ESP-01S.
- Per-device certificate-serial allowlisting in the database; a trusted CA certificate alone is not sufficient.
- Five-second timestamp window, one-time nonce storage, and one attendance record per card per UTC day.
- Private Next.js app network, request size limits, TLS 1.2/1.3, localhost-only dashboard, and persistent SQLite volume.
- Live dashboard updates via Server-Sent Events (SSE).
- ESP-01S serial telemetry for certificate heap use, TLS handshake time, HTTPS request round-trip time, and remaining heap.
- Firmware card UID normalization and short-window duplicate suppression.

## Requirements

- Docker Desktop with Docker Compose
- OpenSSL available in PowerShell (`openssl version`)
- Arduino IDE 2 with the ESP8266 board package
- The `MFRC522` Arduino library
- A 2.4 GHz Wi-Fi network and a stable 3.3 V supply for the ESP-01S

## Run the application

Run these commands from the repository root in PowerShell.

1. Create `.env` if needed and confirm the settings match `.env.example`:

   ```powershell
   if (-not (Test-Path .env)) { Copy-Item .env.example .env }
   notepad .env
   ```

2. Generate **development-only** certificates. Pass the server's LAN IPv4 address (from `ipconfig`) so the ESP-01S can validate the server name:

   ```powershell
   .\scripts\create-dev-certs.ps1 -ServerHost 192.168.1.25
   ```

   This creates a private development CA and server/device certificates under `certs/`. The script refuses to replace an existing CA. Keep `ca.key`, `server.key`, and `device.key` private; `certs/` is excluded from Git and Docker build contexts.

3. Build and start Next.js, SQLite, and Nginx when you want to use the system:

   ```powershell
   docker compose up --build -d
   docker compose ps
   docker compose logs -f app nginx
   ```

   On later runs, use `docker compose up -d`. The app runs Prisma migrations at startup. The database is kept in the `attendance_data` Docker volume. Stop the containers without deleting attendance data with `docker compose down`; they will not start automatically after Docker Desktop restarts. **`docker compose down -v` deletes the database volume.**

4. Register the device certificate with the application. This allowlist is checked after Nginx verifies the certificate chain:

   ```powershell
   $serial = (openssl x509 -in .\certs\device.crt -noout -serial).Trim() -replace '^serial=', ''
   docker compose exec -e "DEVICE_NAME=ESP-01S-01" -e "DEVICE_CERT_SERIAL=$serial" app npm run device:add
   ```

5. Open `https://localhost:3010`; the dashboard does not require a login and is reachable only from this computer. The development CA is not trusted by browsers automatically. To trust it for the current Windows user, import `certs\ca.crt` into **Trusted Root Certification Authorities**; only do this for a CA you generated and control. The certificate includes `localhost` and the `ServerHost` supplied in step 2.

Check the app health endpoint with:

```powershell
curl.exe --ssl-no-revoke --cacert .\certs\ca.crt https://localhost:3010/api/health
```

## Configure and upload the firmware

### Wiring

- RC522 SDA/SS → UNO D10; SCK → D13; MOSI → D11; MISO → D12; RST → D9.
- Power the RC522 from 3.3 V.
- UNO D3 (TX) → ESP-01S RX through a 5 V-to-3.3 V level shifter.
- ESP-01S TX → UNO D2 (RX); connect grounds.
- Power the ESP-01S from a stable 3.3 V supply capable of handling Wi-Fi current peaks. Do not power it directly from the UNO 3.3 V pin.

### Provision the ESP-01S

Create a private firmware settings header:

```powershell
Copy-Item .\arduino\esp01s\secrets.example.h .\arduino\esp01s\secrets.h
```

Edit `arduino\esp01s\secrets.h`:

- Set the Wi-Fi SSID/password and the same LAN address/port in `API_HOST`, `API_PORT`, and `API_URL`. Do not use `localhost` for the ESP-01S.
- Replace the certificate placeholders with the complete PEM contents of `certs\ca.crt`, `certs\device.crt`, and `certs\device.key`. Keep the PEM begin/end lines and the raw-string delimiters.
- Never commit `secrets.h` or distribute the device private key. A key stored in ESP flash is not tamper-proof; revoke a lost/compromised device by disabling its database record and issuing a new certificate.

Upload `arduino\esp01s\esp01s.ino` to the ESP-01S using the ESP8266 board package, then upload `arduino\uno\uno.ino` to the UNO. Install `MFRC522` in the Arduino IDE for the UNO sketch. Open the UNO serial monitor at 9600 baud; it displays device metrics and API responses received over UART.

The ESP-01S synchronizes its clock with NTP before submitting. If it cannot reach NTP, Wi-Fi, or the server, no attendance request is accepted until the connection/time is healthy.

## API behavior

### `POST /api/attendance/submit`

Reachable through Nginx on port `8443` only with a valid client certificate. The request payload is:

```json
{
  "cardId": "04A1B2C3",
  "timestamp": 1800000000000,
  "nonce": "0123456789abcdef"
}
```

`timestamp` is Unix time in milliseconds. `nonce` is a fresh hexadecimal value for every request. Nginx supplies the verified certificate serial to Next.js; client-supplied identity headers on the dashboard listener are cleared. The app rejects unknown/disabled devices, invalid payloads, timestamps more than five seconds from server time, and reused nonces. The first sighting of a card creates an `Unknown` student entry; the same card creates at most one attendance row per UTC day.

Unauthenticated TLS clients are rejected by Nginx on port `8443` before the request reaches Next.js. The dashboard has no login prompt and is bound to the local computer only; `/api/health` is intentionally public and returns only service status.

## Security and deployment notes

- The included certificate script is for local development and demonstrations only. For production, keep the root CA offline, issue certificates through a controlled PKI, provision unique device keys securely, and configure a publicly trusted server certificate or an explicitly managed private CA.
- The database allowlist supports device disablement; certificate renewal requires registering the new serial and removing/disabling the old one.
- The proxy trusts only the internal Docker network. Do not publish the Next.js container port or expose an alternate route directly to the app.
- The dashboard intentionally has no login because its port is bound to localhost. Do not change that binding to `0.0.0.0` or expose port `3010` publicly; add authentication before enabling remote dashboard access.
- Attendance is based on card UIDs, which can be cloned. mTLS proves the device identity and protects data in transit; it does **not** prove that a card UID belongs to the person presenting it. Use stronger cards/credentials and an enrollment/identity workflow if that assurance is required.
- The in-memory dashboard stream is designed for the single Next.js instance used by this Compose setup. Multi-instance deployments need shared event delivery.

## Security and performance evaluation

Use only a test network and certificates you control. The Nginx device listener must fail the TLS handshake when no trusted client certificate is presented. A trusted but unregistered certificate must be denied by the API; an accepted request's timestamp must be within five seconds; and resending its nonce must return a conflict without adding another attendance row. Capture traffic on the Wi-Fi interface and confirm card UIDs appear only inside TLS application data.

The UNO serial monitor reports:

- `cert_heap_before`, `cert_heap_after`, and `cert_heap_delta` during certificate loading
- `tls_handshake_ms` and heap remaining after the mTLS handshake
- `post_rtt_ms` and heap remaining after the HTTP request

Record multiple samples under the same Wi-Fi/server conditions and report median and range. These are measurements from the connected ESP-01S, not simulated performance claims.

## Project layout

```text
app/                         Next.js App Router UI and API routes
components/                  Live attendance dashboard
lib/                         Prisma client and attendance validation
prisma/                      SQLite schema and migration
nginx/nginx.conf             HTTPS and mTLS reverse-proxy listeners
scripts/                     Development PKI and device registration
arduino/uno/                 RC522 reader and UART forwarding
arduino/esp01s/               BearSSL mTLS client and private settings template
Dockerfile
docker-compose.yml
```
