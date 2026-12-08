#pragma once

#define WIFI_SSID "YOUR_2_4_GHZ_WIFI_SSID"
#define WIFI_PASSWORD "YOUR_WIFI_PASSWORD"
#define API_HOST "YOUR_COMPUTER_LAN_IP"
#define API_PORT 8443
#define API_URL "https://YOUR_COMPUTER_LAN_IP:8443/api/attendance/submit"

static const char ROOT_CA_CERT[] PROGMEM = R"PEM(
-----BEGIN CERTIFICATE-----
PASTE_THE_CONTENTS_OF_certs_ca.crt_HERE
-----END CERTIFICATE-----
)PEM";

static const char DEVICE_CERT[] PROGMEM = R"PEM(
-----BEGIN CERTIFICATE-----
PASTE_THE_CONTENTS_OF_certs_device.crt_HERE
-----END CERTIFICATE-----
)PEM";

static const char DEVICE_PRIVATE_KEY[] PROGMEM = R"PEM(
-----BEGIN PRIVATE KEY-----
PASTE_THE_CONTENTS_OF_certs_device.key_HERE
-----END PRIVATE KEY-----
)PEM";
