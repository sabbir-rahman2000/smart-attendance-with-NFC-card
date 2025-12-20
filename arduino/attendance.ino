#include <SPI.h>
#include <MFRC522.h>
#include <SoftwareSerial.h>

#define SS_PIN 10
#define RST_PIN 9
MFRC522 rfid(SS_PIN, RST_PIN);

// SoftwareSerial for ESP-01S (UNO D2=RX, D3=TX)
SoftwareSerial espSerial(2, 3);

String storedUIDs[50];
int storedCount = 0;

bool isUIDStored(String uid) {
  for (int i = 0; i < storedCount; i++) {
    if (storedUIDs[i] == uid) return true;
  }
  return false;
}

void setup() {
  Serial.begin(9600);
  espSerial.begin(9600);
  SPI.begin();
  rfid.PCD_Init();
}

void loop() {
  if (!rfid.PICC_IsNewCardPresent() || !rfid.PICC_ReadCardSerial()) return;

  String uidString = "";
  for (byte i = 0; i < rfid.uid.size; i++) {
    uidString += String(rfid.uid.uidByte[i], HEX);
  }
  uidString.toUpperCase();

  if (!isUIDStored(uidString)) {
    if (storedCount < 50) {
      storedUIDs[storedCount++] = uidString;
    }

    espSerial.println(uidString);

    unsigned long startTime = millis();
    while (millis() - startTime < 1000) {
      if (espSerial.available()) {
        String response = espSerial.readStringUntil('\n');
        response.trim();
        if (response.length() > 0) {
          Serial.println(response);
          break;
        }
      }
    }
  }

  rfid.PICC_HaltA();
  rfid.PCD_StopCrypto1();
}
