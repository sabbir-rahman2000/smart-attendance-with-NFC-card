#include <SPI.h>
#include <MFRC522.h>
#include <SoftwareSerial.h>

#define SS_PIN 10
#define RST_PIN 9
MFRC522 rfid(SS_PIN, RST_PIN);

// SoftwareSerial for ESP-01S (UNO D2=RX, D3=TX)
SoftwareSerial espSerial(2, 3);

const unsigned long DUPLICATE_WINDOW_MS = 1500;
String lastUID = "";
unsigned long lastSentAt = 0;
bool hasSentUID = false;

void setup() {
  Serial.begin(9600);
  espSerial.begin(9600);
  SPI.begin();
  rfid.PCD_Init();
}

void loop() {
  if (!rfid.PICC_IsNewCardPresent() || !rfid.PICC_ReadCardSerial()) return;

  if (rfid.uid.size == 0 || rfid.uid.size > 10) {
    rfid.PICC_HaltA();
    rfid.PCD_StopCrypto1();
    return;
  }

  char uidBuffer[21] = {0};
  for (byte i = 0; i < rfid.uid.size; i++) {
    snprintf(uidBuffer + (i * 2), sizeof(uidBuffer) - (i * 2), "%02X", rfid.uid.uidByte[i]);
  }
  String uidString(uidBuffer);

  if (!hasSentUID || uidString != lastUID || millis() - lastSentAt >= DUPLICATE_WINDOW_MS) {
    espSerial.println(uidString);
    lastUID = uidString;
    lastSentAt = millis();
    hasSentUID = true;

    unsigned long startTime = millis();
    while (millis() - startTime < 5000) {
      if (espSerial.available()) {
        String response = espSerial.readStringUntil('\n');
        response.trim();
        if (response.length() > 0) {
          Serial.println(response);
          if (response.startsWith("RESULT:")) break;
        }
      }
    }
  }

  rfid.PICC_HaltA();
  rfid.PCD_StopCrypto1();
}
