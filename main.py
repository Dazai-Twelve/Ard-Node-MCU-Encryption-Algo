from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import struct

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

latest_sensor = {}

# --- Keys ---
ESP_KEY = 0xA56BABCD
ARDUINO_KEY = [0x03020100, 0x0B0A0908, 0x13121110, 0x1B1A1918]

# --- Layer 2 Decrypt: Custom ESP Bitwise ---
def decrypt_esp_block(data: int) -> int:
    x = data & 0xFFFFFFFF
    for i in range(7, -1, -1):
        x = (x - (ESP_KEY >> i)) & 0xFFFFFFFF
        x ^= ESP_KEY
        x = ((x >> 3) | ((x << (32 - 3)) & 0xFFFFFFFF)) & 0xFFFFFFFF
    return x

# --- Layer 1 Decrypt: Speck-64/128 Core ---
def speck64_encrypt_core(pt_y, pt_x, k):
    y, x = pt_y, pt_x
    b = k[0]
    a = [k[1], k[2], k[3]]

    for i in range(27):
        x = ((x >> 8) | (x << 24)) & 0xFFFFFFFF
        x = (x + y) & 0xFFFFFFFF
        x ^= b
        y = ((y << 3) | (y >> 29)) & 0xFFFFFFFF
        y ^= x
        
        a_idx = i % 3
        a[a_idx] = ((a[a_idx] >> 8) | (a[a_idx] << 24)) & 0xFFFFFFFF
        a[a_idx] = (a[a_idx] + b) & 0xFFFFFFFF
        a[a_idx] ^= i
        b = ((b << 3) | (b >> 29)) & 0xFFFFFFFF
        b ^= a[a_idx]

    return y, x

# --- Checksum Verification ---
def verify_checksum(data_bytes: bytes, received_checksum: int) -> bool:
    sum1, sum2 = 0, 0
    for b in data_bytes:
        sum1 = (sum1 + b) % 255
        sum2 = (sum2 + sum1) % 255
    calc_chk = (sum2 << 8) | sum1
    return calc_chk == received_checksum

# --- Data Models ---
class PayloadModel(BaseModel):
    device_id: str
    payload: str

@app.post('/data')
async def receive_sensor_data(body: PayloadModel):
    global latest_sensor
    
    print("\n" + "="*60)
    print(f"📥 POST REQUEST RECEIVED FROM: {body.device_id}")
    print(f"📦 RAW PAYLOAD: {body.payload}")
    
    try:
        # 1. Unpack Layer 2 (ESP Envelope)
        raw_esp_bytes = bytes.fromhex(body.payload) # Should be 28 bytes
        print(f"🔓 [Layer 2] Hex decoded to {len(raw_esp_bytes)} bytes.")
        
        esp_blocks = struct.unpack('<7I', raw_esp_bytes) 
        decrypted_blocks = [decrypt_esp_block(b) for b in esp_blocks]
        layer1_bytes = struct.pack('<7I', *decrypted_blocks)[:26] # Drop padding
        print(f"🔓 [Layer 2] Decrypted! Inner Layer 1 Hex: {layer1_bytes.hex()}")

        # 2. Unpack Layer 1 (Arduino Speck)
        nonce = struct.unpack('<2I', layer1_bytes[:8])
        print(f"🔓 [Layer 1] Nonce extracted: Time={nonce[0]}, Counter={nonce[1]}")
        ciphertext = layer1_bytes[8:26]
        
        # Generate Speck Keystream in CTR Mode
        keystream = bytearray()
        for block in range(3):
            counter_y = nonce[0]
            counter_x = (nonce[1] + block) & 0xFFFFFFFF
            ky, kx = speck64_encrypt_core(counter_y, counter_x, ARDUINO_KEY)
            keystream.extend(struct.pack('<2I', ky, kx))
            
        # XOR Ciphertext with Keystream
        plaintext = bytearray()
        for i in range(18):
            plaintext.append(ciphertext[i] ^ keystream[i])
            
        print(f"🔓 [Layer 1] Decrypted Plaintext Hex: {plaintext.hex()}")
            
        # 3. Extract the Native Sensor Struct
        # Format < h(int16) H(uint16) h H h H h B(uint8) B H
        unpacked = struct.unpack('<hHhHhHhBBH', plaintext)
        temp, hum, heat, gas, gasDelta, dist, vel, motion, obs, checksum = unpacked
        
        # 4. Authenticate Integrity
        print(f"🔍 [Integrity] Verifying Checksum... Expected: {checksum}")
        if not verify_checksum(plaintext[:16], checksum):
            print("❌ ERROR: CHECKSUM FAILED! Keys mismatch or data corrupted in transit.")
            print("="*60 + "\n")
            return {"status": "error", "message": "Checksum Failed!"}

        print("✅ CHECKSUM VERIFIED! Data is pristine.")

        # 5. Save to global state
        latest_sensor = {
            'temperature': temp,
            'humidity': hum,
            'heatIndex': heat,
            'motion': motion,
            'gas': gas,
            'gasDelta': gasDelta,
            'distance': dist,
            'velocity': vel,
            'obstacle': obs,
            'device_id': body.device_id
        }
        
        print(f"📊 FINAL REAL DATA: {latest_sensor}")
        print("="*60 + "\n")
        
        return {'status': 'received', 'data': latest_sensor}

    except Exception as e:
        print(f"❌ FATAL ERROR IN DECRYPTION PIPELINE: {e}")
        print("="*60 + "\n")
        return {"status": "error", "message": str(e)}

@app.get('/latest-data')
async def latest_data():
    return latest_sensor