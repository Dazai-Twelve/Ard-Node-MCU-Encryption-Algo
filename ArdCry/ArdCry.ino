#include <DHT.h>

#define DHTPIN 2
#define DHTTYPE DHT11
#define TRIG_PIN 9
#define ECHO_PIN 10
#define MQ_PIN A0
#define PIR_PIN 3
#define IR_PIN 4

DHT dht(DHTPIN, DHTTYPE);

// --- Hop 1 Key (Arduino -> ESP) ---
uint32_t masterKey[4] = {0x03020100, 0x0B0A0908, 0x13121110, 0x1B1A1918}; 
uint32_t messageCounter = 0; 

// --- Exact 18-Byte Binary Payload ---
struct SensorData {
  int16_t temp;       uint16_t hum;       int16_t heatIndex;
  uint16_t gas;       int16_t gasDelta;   uint16_t dist;
  int16_t velocity;   uint8_t motion;     uint8_t obstacle;
  uint16_t checksum;  
} __attribute__((packed));

int lastGas = 0;
long lastDist = -1;
unsigned long lastDistTime = 0;

// --- Speck 64/128 Stream Encryptor ---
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

// --- Fletcher-16 Integrity Check ---
uint16_t calculateChecksum(uint8_t* data, int length) {
  uint16_t sum1 = 0, sum2 = 0;
  for (int i = 0; i < length; i++) {
    sum1 = (sum1 + data[i]) % 255;
    sum2 = (sum2 + sum1) % 255;
  }
  return (sum2 << 8) | sum1;
}

long getDistance() {
  long total = 0; int valid = 0;
  for (int i = 0; i < 3; i++) {
    digitalWrite(TRIG_PIN, LOW); delayMicroseconds(2);
    digitalWrite(TRIG_PIN, HIGH); delayMicroseconds(10); digitalWrite(TRIG_PIN, LOW);
    long duration = pulseIn(ECHO_PIN, HIGH, 30000);
    if (duration > 0) {
      long d = duration * 0.034 / 2;
      if (d > 2 && d < 400) { total += d; valid++; }
    }
    delay(10);
  }
  return (valid == 0) ? -1 : (total / valid);
}

void setup() {
  Serial.begin(9600); // Must stay 9600 to talk to ESP8266 SoftwareSerial
  dht.begin();
  pinMode(TRIG_PIN, OUTPUT); pinMode(ECHO_PIN, INPUT);
  pinMode(PIR_PIN, INPUT); pinMode(IR_PIN, INPUT);
}

void loop() {
  unsigned long currentTime = millis();
  SensorData data;
  
  // 1. Gather Real Data
  data.temp = (int16_t)dht.readTemperature();
  data.hum = (uint16_t)dht.readHumidity();
  data.heatIndex = (int16_t)dht.computeHeatIndex(data.temp, data.hum, false);
  
  data.gas = analogRead(MQ_PIN);
  data.gasDelta = data.gas - lastGas; lastGas = data.gas;
  
  long dist = getDistance();
  data.dist = (dist == -1) ? 0 : dist;
  data.velocity = 0;
  if (lastDist != -1 && dist != -1 && (currentTime - lastDistTime) > 0) {
    data.velocity = (lastDist - dist) / ((currentTime - lastDistTime) / 1000.0);
  }
  lastDist = dist; lastDistTime = currentTime;

  data.motion = digitalRead(PIR_PIN) ? 1 : 0;
  data.obstacle = (digitalRead(IR_PIN) == 0) ? 1 : 0;

  // 2. Lock the payload with a checksum
  data.checksum = calculateChecksum((uint8_t*)&data, 16);

  // 3. Generate the Dynamic Nonce
  uint32_t nonce[2] = {millis(), messageCounter++};

  // 4. Send "ENC:" and Nonce in Hex
  Serial.print("ENC:");
  for(int i=0; i<2; i++) {
    uint8_t* nBytes = (uint8_t*)&nonce[i];
    for(int j=0; j<4; j++) { 
      if (nBytes[j] < 16) Serial.print("0"); 
      Serial.print(nBytes[j], HEX); 
    }
  }

  // 5. Encrypt Struct Payload (CTR Mode)
  uint8_t* payloadBytes = (uint8_t*)&data;
  uint8_t keystream[24]; 

  for(uint32_t block = 0; block < 3; block++) {
    uint32_t counterBlock[2] = {nonce[0], nonce[1] + block}; 
    speck64_encrypt(counterBlock, masterKey);                
    memcpy(&keystream[block * 8], counterBlock, 8);          
  }

  // 6. Send Encrypted Payload in Hex
  for (int i = 0; i < 18; i++) {
    uint8_t cipherByte = payloadBytes[i] ^ keystream[i];
    if (cipherByte < 16) Serial.print("0");
    Serial.print(cipherByte, HEX);
  }
  
  Serial.println();
  delay(1000);
}