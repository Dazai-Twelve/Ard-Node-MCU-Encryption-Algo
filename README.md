# Ard-Node-MCU-Encryption-Algo

IoT encryption prototype combining **Arduino / NodeMCU** firmware, a **Python** / **Node.js** bridge, and a **React + Vite** web dashboard.

## Components
- `ArdCry/ArdCry.ino` & `nodemcu/nodemcu.ino` — Embedded firmware for Arduino and NodeMCU
- `main.py` & `autotyper.py` — Python utilities
- `server.js` — Node.js backend server
- `src/` — React + Vite frontend (`App.jsx`)

## Running the Web Dashboard
```bash
npm install
npm run dev
```