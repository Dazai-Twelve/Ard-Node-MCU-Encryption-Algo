#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <SoftwareSerial.h>

SoftwareSerial mySerial(D5, D6); 

const char* ssid = "LAPTOP";
const char* password = "123456789";
const char* server = "http://192.168.137.1:8000/data";

// --- Keys ---
uint32_t masterKey[4] = {0x03020100, 0x0B0A0908, 0x13121110, 0x1B1A1918}; // Layer 1 (Arduino Key for peeking)
uint32_t serverKey = 0xA56BABCD;                                          // Layer 2 (ESP Server Key)

// --- Sensor Struct (Needed to parse the peeked data) ---
struct SensorData {
  int16_t temp; uint16_t hum; int16_t heatIndex;
  uint16_t gas; int16_t gasDelta; uint16_t dist;
  int16_t velocity; uint8_t motion; uint8_t obstacle;
  uint16_t checksum; 
} __attribute__((packed));

// --- Layer 1 Decryptor (Speck-64/128) ---
void speck64_encrypt(uint32_t pt[2], uint32_t k[4]) {
  uint32_t y = pt[0], x = pt[1], b = k[0];
  uint32_t a[3] = {k[1], k[2], k[3]};
  for (int i = 0; i < 27; i++) {
    x = (x >> 8 | x << 24); x += y; x ^= b;
    y = (y << 3 | y >> 29); y ^= x;
    uint32_t t = b;
    a[i % 3] = (a[i % 3] >> 8 | a[i % 3] << 24); a[i % 3] += b; a[i % 3] ^= i;
    b = (b << 3 | b >> 29); b ^= a[i % 3];
  }
  pt[0] = y; pt[1] = x;
}

// --- Layer 2 Encryptor (Custom Bitwise) ---
uint32_t encryptForServer(uint32_t data) {
  for (int i = 0; i < 8; i++) {
    data = (data << 3) | (data >> (32 - 3));
    data ^= serverKey;
    data += (serverKey >> i);
  }
  return data;
}

void setup() {
  Serial.begin(115200);
  mySerial.begin(9600);
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) { delay(500); Serial.print("."); }
  Serial.println("\nWiFi Connected.");
}

void loop() {
  if (mySerial.available()) {
    String incoming = mySerial.readStringUntil('\n');
    incoming.trim();

    if (incoming.startsWith("ENC:")) {
      String hexStr = incoming.substring(4); // 52 chars (26 bytes)
      
      // 1. Convert incoming Hex to bytes
      uint8_t rawBytes[28] = {0}; 
      for (int i = 0; i < 26; i++) {
        rawBytes[i] = (uint8_t) strtol(hexStr.substring(i*2, (i*2)+2).c_str(), NULL, 16);
      }

      // ==========================================
      // 🔍 PEEK AT THE REAL DATA (FOR MONITORING)
      // ==========================================
      uint32_t nonce[2];
      memcpy(nonce, rawBytes, 8); // First 8 bytes are the nonce

      // Generate the keystream to unlock the payload
      uint8_t keystream[24];
      for(uint32_t block = 0; block < 3; block++) {
        uint32_t counterBlock[2] = {nonce[0], nonce[1] + block};
        speck64_encrypt(counterBlock, masterKey);
        memcpy(&keystream[block * 8], counterBlock, 8);
      }

      // XOR the ciphertext with the keystream to get the plaintext
      SensorData data;
      uint8_t* payloadBytes = (uint8_t*)&data;
      for (int i = 0; i < 18; i++) {
        payloadBytes[i] = rawBytes[8 + i] ^ keystream[i];
      }

      // Print the actual values to the Serial Monitor!
      Serial.println("\n--- 🔍 REAL SENSOR DATA ---");
      Serial.printf("Temp: %d °C  | Hum: %d %%\n", data.temp, data.hum);
      Serial.printf("Gas:  %d     | Dist: %d cm\n", data.gas, data.dist);
      Serial.printf("Mot:  %d     | Obs:  %d\n", data.motion, data.obstacle);
      Serial.println("---------------------------");
      // ==========================================

      // 2. Proceed with Layer 2 Encryption (Wrap it for the server)
      // Note: We use the original rawBytes, so the FastAPI server flow remains perfectly unbroken.
      uint32_t* blocks = (uint32_t*)rawBytes;
      for (int i = 0; i < 7; i++) {
        blocks[i] = encryptForServer(blocks[i]);
      }

      // 3. Convert the double-encrypted blocks back to a Hex string
      // 3. Convert the double-encrypted blocks back to a Hex string (FIXED)
      String finalPayload = "";
      char hexBuffer[3]; // Buffer to hold "XX\0"
      for (int i = 0; i < 28; i++) {
        sprintf(hexBuffer, "%02x", rawBytes[i]); // Force exactly 2 lowercase hex digits
        finalPayload += String(hexBuffer);
      }
      // 4. Send single payload object to FastAPI
      if (WiFi.status() == WL_CONNECTED) {
        WiFiClient client; HTTPClient http;
        http.begin(client, server);
        http.addHeader("Content-Type", "application/json");

        String json = "{\"device_id\":\"node1\", \"payload\":\"" + finalPayload + "\"}";

        int code = http.POST(json);
        Serial.println("📤 Sent E2E Payload. Server Code: " + String(code));
        http.end();
      }
    }
  }
}