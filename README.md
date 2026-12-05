<h1 align="center">🔐 ArdCry: Two-Layer Encrypted IoT Telemetry</h1>

<p align="center">
  <b>Sensor data that is encrypted on the Arduino, encrypted again on the NodeMCU, and only read in plain text by the server.</b><br/>
  Arduino Uno → ESP8266 → FastAPI → live React dashboard
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Arduino-C++-00979D?style=flat-square&logo=arduino&logoColor=white" alt="Arduino" />
  <img src="https://img.shields.io/badge/ESP8266-NodeMCU-E7352C?style=flat-square&logo=espressif&logoColor=white" alt="ESP8266" />
  <img src="https://img.shields.io/badge/Cipher-Speck--64%2F128_CTR-6E40C9?style=flat-square" alt="Speck" />
  <img src="https://img.shields.io/badge/Integrity-Fletcher--16-8957E5?style=flat-square" alt="Fletcher-16" />
  <img src="https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/React_19-Vite-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React" />
</p>

---

## 🛰️ Architecture

```mermaid
flowchart LR
    subgraph Arduino["Arduino Uno · ArdCry.ino"]
        S[DHT11 · MQ gas · HC-SR04<br/>PIR · IR] --> P[Pack 18-byte struct<br/>+ Fletcher-16 checksum]
        P --> L1[Layer 1<br/>Speck-64/128 CTR<br/>nonce = millis, counter]
    end
    subgraph ESP["NodeMCU ESP8266 · nodemcu.ino"]
        L1 -- "UART 9600<br/>ENC:hex" --> R[Receive 26 bytes]
        R --> L2[Layer 2<br/>rotate · XOR · add<br/>8 rounds per 32-bit block]
    end
    subgraph Server["FastAPI · main.py"]
        L2 -- "Wi-Fi HTTP POST /data<br/>{device_id, payload}" --> D2[Undo layer 2]
        D2 --> D1[Rebuild keystream<br/>undo layer 1]
        D1 --> C{Checksum OK?}
        C -- yes --> ST[(latest_sensor)]
        C -- no --> X[reject]
    end
    ST -- "GET /latest-data<br/>every 2 s" --> UI[React dashboard]
```

### Why two layers?

| Hop | Protects against | How |
|---|---|---|
| **Arduino → ESP** (UART) | Someone tapping the serial wires | **Speck-64/128** in counter mode. A fresh nonce `(millis(), messageCounter)` per packet means the same reading never encrypts the same way twice |
| **ESP → Server** (Wi-Fi) | Sniffing on the network | A second, lightweight ARX cipher wraps all 7 × 32-bit blocks |
| **End to end** | Corruption or wrong keys | **Fletcher-16** checksum on the plaintext, checked by the server after decrypting |

> ⚠️ This is a learning project. The keys are hard-coded and the layer-2 cipher is custom, so treat it as a demonstration of the pipeline, not production security.

---

## 📦 Packet format

**Plaintext struct (18 bytes, packed, little-endian)**

| Field | Type | Bytes | Notes |
|---|---|---|---|
| `temp` | int16 | 2 | °C (DHT11) |
| `hum` | uint16 | 2 | % RH |
| `heatIndex` | int16 | 2 | °C |
| `gas` | uint16 | 2 | MQ sensor raw ADC |
| `gasDelta` | int16 | 2 | change since last reading |
| `dist` | uint16 | 2 | cm (HC-SR04, 3-sample average) |
| `velocity` | int16 | 2 | cm/s approaching / leaving |
| `motion` | uint8 | 1 | PIR |
| `obstacle` | uint8 | 1 | IR |
| `checksum` | uint16 | 2 | Fletcher-16 over the first 16 bytes |

**On the wire:** `ENC:` + 8-byte nonce + 18-byte ciphertext = **26 bytes** → padded to **28 bytes (7 blocks)** for layer 2 → hex string in JSON.

---

## 🔌 Hardware

| Part | Arduino pin |
|---|---|
| DHT11 | D2 |
| HC-SR04 trig / echo | D9 / D10 |
| MQ gas sensor | A0 |
| PIR | D3 |
| IR obstacle | D4 |
| Arduino TX → NodeMCU | NodeMCU SoftwareSerial **D5 (RX) / D6 (TX)** at 9600 baud |

---

## 🚀 Running it

### 1. Flash the boards

- `ArdCry/ArdCry.ino` → Arduino Uno (needs the **DHT sensor library**).
- `nodemcu/nodemcu.ino` → NodeMCU. Set your Wi-Fi `ssid`, `password` and the server IP in `server` first.

### 2. Start the decrypting server

```bash
pip install fastapi uvicorn
uvicorn main:app --host 0.0.0.0 --port 8000
```

Every packet is logged as it is unwrapped:

```
📥 POST REQUEST RECEIVED FROM: node1
🔓 [Layer 2] Decrypted! Inner Layer 1 Hex: ...
🔓 [Layer 1] Nonce extracted: Time=..., Counter=...
✅ CHECKSUM VERIFIED! Data is pristine.
📊 FINAL REAL DATA: {...}
```

### 3. Start the dashboard

```bash
npm install
npm run dev
```

Open the Vite URL. The dashboard polls `http://localhost:8000/latest-data` every 2 seconds.

> **No hardware?** Run `npm run serve:api` instead of step 2. `server.js` is an Express mock on port 8000 that serves random sensor values, so you can work on the UI on its own.

---

## 🖥️ Dashboard

Built with React 19 and Vite, with dark and light themes.

- **Dashboard:** live overview of key sensors, connection state and last update
- **Sensors:** every metric with a good / warning status against safe ranges
- **Logs:** history of incoming readings
- **Settings:** theme and diagnostics preferences

---

## 🗂️ Project structure

```
├── ArdCry/ArdCry.ino        # Arduino: read sensors, checksum, Speck CTR encrypt
├── nodemcu/nodemcu.ino      # ESP8266: peek + layer-2 encrypt + POST over Wi-Fi
├── main.py                  # FastAPI: decrypt both layers, verify, serve latest reading
├── server.js                # Express mock API with random data
├── src/                     # React dashboard
└── autotyper.py             # Helper: types clipboard contents line by line (for pasting code into locked editors)
```

---

<p align="center">Built by <a href="https://github.com/Dazai-Twelve">Rudra Verma</a></p>
