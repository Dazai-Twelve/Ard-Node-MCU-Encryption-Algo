# 🔐 Ard-Node-MCU-Encryption-Algo — Dual-Layer IoT Crypto & Telemetry Dashboard

![Arduino](https://img.shields.io/badge/Arduino-00979D?style=for-the-badge&logo=arduino&logoColor=white)
![ESP8266](https://img.shields.io/badge/NodeMCU_ESP8266-E7352C?style=for-the-badge&logo=espressif&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React_19-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite_8-646CFF?style=for-the-badge&logo=vite&logoColor=white)

End-to-end encrypted IoT sensor telemetry system implementing **two independent encryption layers** across an **Arduino Uno → NodeMCU ESP8266 → FastAPI → React 19** pipeline, with **Fletcher-16 integrity verification** and real-time sensor diagnostics.

---

## 🔒 Dual-Layer Encryption & Data Flow

```mermaid
sequenceDiagram
    participant ARD as Arduino Uno (ArdCry.ino)
    participant ESP as NodeMCU ESP8266 (nodemcu.ino)
    participant API as FastAPI Server (main.py :8000)
    participant UI as React 19 Dashboard (App.jsx)

    Note over ARD: Reads DHT11, HC-SR04, MQ Gas, PIR, IR
    Note over ARD: Packs 18B struct + Fletcher-16 checksum
    Note over ARD: Layer 1: Speck-64/128 CTR (27 rounds) + 8B Nonce
    ARD->>ESP: UART 9600 baud "ENC:<52 hex chars (26B)>"

    Note over ESP: Peeks Layer 1 (verifies telemetry)
    Note over ESP: Layer 2: 8-round ARX/XOR Cipher (28B = 7x uint32)
    ESP->>API: HTTP POST /data {"device_id", "payload"}

    Note over API: Decrypts Layer 2 -> Decrypts Speck CTR -> Unpacks struct
    Note over API: Verifies Fletcher-16 checksum
    API-->>ESP: {"status": "received", "data": ...}

    loop Every Poll Cycle
        UI->>API: GET /latest-data
        API-->>UI: 9-metric JSON telemetry
    end
```

---

## 📦 18-Byte Binary Sensor Struct (`<hHhHhHhBBH`)

| Offset | Field | Type | Hardware Pin / Source | Healthy Threshold (UI) |
| :--- | :--- | :--- | :--- | :--- |
| `0..1` | `temperature` | `int16` | DHT11 (`Pin 2`) | `18 – 27 °C` |
| `2..3` | `humidity` | `uint16` | DHT11 (`Pin 2`) | `30 – 60 %` |
| `4..5` | `heatIndex` | `int16` | Computed via DHT11 | `18 – 27 °C` |
| `6..7` | `gas` | `uint16` | MQ Sensor (`Pin A0`) | `0 – 180 ADC` |
| `8..9` | `gasDelta` | `int16` | `gas - lastGas` | `-5 – +5 Δ` |
| `10..11` | `dist` | `uint16` | HC-SR04 (`Trig 9 / Echo 10`) | `0 – 80 cm` |
| `12..13` | `velocity` | `int16` | `Δdist / Δt` | `-5 – +5 cm/s` |
| `14` | `motion` | `uint8` | PIR (`Pin 3`) | `0 = Clear / Safe` |
| `15` | `obstacle` | `uint8` | IR (`Pin 4`) | `0 = Clear / Safe` |
| `16..17` | `checksum` | `uint16` | Fletcher-16 over bytes `0..15` | Verified on API |

---

## 🛠️ Components & Files

- `ArdCry/ArdCry.ino` — Sensor acquisition, 18-byte `__attribute__((packed))` struct, Fletcher-16, **Speck-64/128 CTR** encryptor (`9600` baud serial output).
- `nodemcu/nodemcu.ino` — `SoftwareSerial(D5, D6)` bridge, Layer 1 peek, **8-round custom bitwise Layer 2 cipher**, Wi-Fi `POST /data`.
- `main.py` — FastAPI decryptor (`POST /data`, `GET /latest-data`) implementing inverse Layer 2 (`decrypt_esp_block`), Speck-64/128 CTR (`speck64_encrypt_core`), and `verify_checksum`.
- `server.js` — Express v5 mock telemetry server on port `8000` (`npm run serve:api`) for testing the frontend without hardware.
- `src/App.jsx` — React 19 + Vite dashboard with **Dashboard / Sensors / Logs / Settings** tabs and dark/light theme switcher.

---

## 🚀 Running Locally

```bash
# 1. Start the real FastAPI decryption server (port 8000)
uvicorn main:app --host 0.0.0.0 --port 8000

# OR run the Express mock sensor server (port 8000)
npm run serve:api

# 2. Start the React dashboard
npm install
npm run dev
```