#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <WiFiClientSecureBearSSL.h>
#include <sys/time.h>
#include <time.h>
#include "secrets.h"

BearSSL::X509List* rootCA;
BearSSL::X509List* deviceCertificate;
BearSSL::PrivateKey* devicePrivateKey;

bool isValidUID(const String& uid) {
  if (uid.length() < 8 || uid.length() > 20) return false;
  for (size_t i = 0; i < uid.length(); i++) {
    const char character = uid.charAt(i);
    if (!((character >= '0' && character <= '9') ||
          (character >= 'A' && character <= 'F') ||
          (character >= 'a' && character <= 'f'))) {
      return false;
    }
  }
  return true;
}

String makeNonce() {
  char nonce[17];
  snprintf(nonce, sizeof(nonce), "%08lx%08lx",
           static_cast<unsigned long>(ESP.random()),
           static_cast<unsigned long>(ESP.random()));
  return String(nonce);
}

void setup() {
  Serial.begin(9600);
  const uint32_t heapBeforeCertificates = ESP.getFreeHeap();
  rootCA = new BearSSL::X509List(ROOT_CA_CERT);
  deviceCertificate = new BearSSL::X509List(DEVICE_CERT);
  devicePrivateKey = new BearSSL::PrivateKey(DEVICE_PRIVATE_KEY);
  const uint32_t heapAfterCertificates = ESP.getFreeHeap();
  Serial.printf("METRIC cert_heap_before=%u cert_heap_after=%u cert_heap_delta=%u\n",
                heapBeforeCertificates, heapAfterCertificates,
                heapBeforeCertificates - heapAfterCertificates);

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
  }

  configTime(0, 0, "pool.ntp.org", "time.nist.gov");
  const unsigned long syncStartedAt = millis();
  while (time(nullptr) < 1700000000 && millis() - syncStartedAt < 30000) {
    delay(250);
  }
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    WiFi.reconnect();
    delay(1000);
    return;
  }

  if (!Serial.available()) return;

  String uid = Serial.readStringUntil('\n');
  uid.trim();
  if (!isValidUID(uid)) {
    Serial.println("Rejected invalid card UID");
    return;
  }

  String response = sendUIDToServer(uid);
  Serial.println("RESULT: " + response);
}

String sendUIDToServer(String uid) {
  if (time(nullptr) < 1700000000) {
    return "Error: device clock is not synchronized";
  }

  BearSSL::WiFiClientSecure client;
  client.setTrustAnchors(rootCA);
  client.setClientRSACert(deviceCertificate, devicePrivateKey);
  client.setTimeout(5000);

  const unsigned long handshakeStartedAt = millis();
  if (!client.connect(API_HOST, API_PORT)) {
    Serial.printf("METRIC tls_handshake_failed_ms=%lu heap_after_failure=%u\n",
                  millis() - handshakeStartedAt, ESP.getFreeHeap());
    return "Error: TLS handshake failed";
  }
  Serial.printf("METRIC tls_handshake_ms=%lu heap_after_handshake=%u\n",
                millis() - handshakeStartedAt, ESP.getFreeHeap());

  HTTPClient http;
  if (!http.begin(client, API_URL)) {
    return "Error: could not initialize HTTPS connection";
  }

  http.setTimeout(5000);
  http.addHeader("Content-Type", "application/json");

  struct timeval currentTime;
  gettimeofday(&currentTime, nullptr);
  const uint64_t timestamp = static_cast<uint64_t>(currentTime.tv_sec) * 1000ULL +
      static_cast<uint64_t>(currentTime.tv_usec / 1000);
  char timestampBuffer[21];
  snprintf(timestampBuffer, sizeof(timestampBuffer), "%llu",
           static_cast<unsigned long long>(timestamp));
  const String jsonData = "{\"cardId\":\"" + uid +
      "\",\"timestamp\":" + String(timestampBuffer) +
      ",\"nonce\":\"" + makeNonce() + "\"}";
  const unsigned long requestStartedAt = millis();
  const int httpResponseCode = http.POST(jsonData);
  Serial.printf("METRIC post_rtt_ms=%lu heap_after_request=%u\n",
                millis() - requestStartedAt, ESP.getFreeHeap());

  if (httpResponseCode >= 200 && httpResponseCode < 300) {
    String body = http.getString();
    http.end();
    return body;
  } else {
    String err = "HTTP " + String(httpResponseCode);
    if (httpResponseCode > 0) {
      err += ": " + http.getString();
    }
    http.end();
    return err;
  }
}
