# Smart Attendance System (Arduino + ESP-01S + RFID + Laravel)

RFID-based attendance: Arduino UNO reads RC522 UID, de-duplicates, sends to ESP-01S. ESP posts to Laravel API, which updates the database and returns JSON.

## Hardware
Arduino UNO, ESP-01S, RC522, RFID cards, 3.3V regulator, voltage divider.

## Quick start
- arduino/attendance.ino → upload to UNO
- esp/esp01s.ino → upload to ESP-01S
- laravel/ → place into your Laravel app (routes, controllers, models, migrations)

## API
POST /api/submit-id
Body: { "card_id": "<UID>" }
