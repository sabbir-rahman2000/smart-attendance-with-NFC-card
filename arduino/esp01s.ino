#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>

const char* ssid = "PK_420_mobile";
const char* password = "12345678";
const char* serverName = "http://10.157.57.247:8000/api/submit-id";

String inputData = "";

void setup() {
  Serial.begin(9600);
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) { delay(500); }
}

void loop() {
  if (Serial.available()) {
    inputData = Serial.readStringUntil('\n');
    inputData.trim();
    if (inputData.length() > 0) {
      String response = sendUIDToServer(inputData);
      Serial.println(response);
    }
  }
}

String sendUIDToServer(String uid) {
  WiFiClient client;
  HTTPClient http;

  http.begin(client, serverName);
  http.addHeader("Content-Type", "application/json");

  String jsonData = "{\"card_id\":\"" + uid + "\"}";
  int httpResponseCode = http.POST(jsonData);

  if (httpResponseCode > 0) {
    String body = http.getString();
    http.end();
    return body;
  } else {
    String err = "Error: " + String(httpResponseCode);
    http.end();
    return err;
  }
}
