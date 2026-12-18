# Text-to-Speech AI (`tts`)

<div id="tts-overview"></div>

## ภาพรวมโมดูล Text-to-Speech

โมดูล **Text-to-Speech (`tts`)** สำหรับแปลงข้อความเป็นเสียงพูดธรรมชาติ รองรับทั้ง **Local `F5-TTS-Thai`** (รันบน GPU/MPS ของเครื่องตัวเอง Offline 100%, เสียง `.wav`) และ **`edge-tts`** (Cloud Neural Voices, เสียง `.mp3`)

| ช่องทาง | Endpoint / Topic | คำอธิบาย |
| :--- | :--- | :--- |
| **HTTP REST (Audio Stream)** | `POST /api/v1/tts/speak` | คืนไฟล์เสียง `audio/wav` หรือ `audio/mpeg` โดยตรง |
| **HTTP REST (Audio GET)** | `GET /api/v1/tts/speak` | สตรีมไฟล์เสียงสำหรับ `<audio src="...">` บนเว็บ |
| **HTTP REST (JSON)** | `POST /api/v1/tts/synthesize` | คืน `AIResponse` พร้อม `audioBase64` (`data:audio/...;base64,...`) |
| **HTTP REST (Ref Info)** | `GET /api/v1/tts/reference` | ตรวจสอบสถานะเสียงต้นแบบ (`ref.wav` & `ref.txt`) |
| **HTTP REST (Ref Upload)** | `POST /api/v1/tts/reference` | อัปโหลด/อัดเสียงต้นแบบสำหรับ `F5-TTS-Thai` (แปลงเป็น 24kHz WAV อัตโนมัติ) |
| **MQTT v5 / v3.1.1** | `centaccess/ai/request` (`module: "tts"`) | ส่งคำสั่งสังเคราะห์เสียงแบบ Asynchronous |

### การตั้งค่า Environment Variables

* `TTS_PROVIDER`: `"auto"` (ใช้ `f5_tts` ถ้ามีโมเดล+`ref.wav` ไม่งั้น fallback `edge_tts`), `"f5_tts"`, หรือ `"edge_tts"`
* `TTS_F5_MODEL`: `"v1"` หรือ `"v2"`
* `TTS_F5_STEP`: จำนวน Flow Matching steps (แนะนำ `16` สำหรับความสมดุลระหว่างความเร็วและความใส)
* `TTS_REF_AUDIO`: พาธไฟล์เสียงต้นแบบ (ค่าเริ่มต้น `weights/tts/ref.wav`)
* `TTS_VOICE`: ชื่อเสียงของ `edge-tts` (ค่าเริ่มต้น `th-TH-PremwadeeNeural`)

---

<div id="tts-speak"></div>

## สังเคราะห์เสียงพูด (`POST /api/v1/tts/speak` & `synthesize`)

### Request Payload (`POST /api/v1/tts/speak`)

```json
{
  "text": "สวัสดีครับ ยินดีต้อนรับเข้าสู่ระบบเซ็นท์แอคเซส",
  "voice": "th-TH-PremwadeeNeural",
  "rate": "+0%",
  "pitch": "+0Hz"
}
```

### ตัวอย่างโค้ดเรียกใช้งาน

#### cURL (บันทึกเป็นไฟล์ MP3)
```bash
curl -X POST http://localhost:8000/api/v1/tts/speak \
  -H "Content-Type: application/json" \
  -d '{"text":"สวัสดีครับ ระบบพร้อมใช้งานแล้ว","voice":"th-TH-PremwadeeNeural"}' \
  --output reply.mp3
```

#### Python (HTTP Requests)
```python
import requests

resp = requests.post(
    "http://localhost:8000/api/v1/tts/synthesize",
    json={
        "module": "tts",
        "action": "synthesize",
        "text": "อุณหภูมิปกติ ปลอดภัยดีครับ",
        "options": {"voice": "th-TH-NiwatNeural"},
    },
    timeout=30,
)
print(resp.json())
```

#### Golang (MQTT via paho)
```go
payload := `{
  "taskId": "tts-go-01",
  "module": "tts",
  "action": "synthesize",
  "text": "เปิดประตูห้องประชุมเรียบร้อยแล้วครับ",
  "responseTopic": "centaccess/ai/response/tts-go-01",
  "options": {"voice": "th-TH-PremwadeeNeural"}
}`
client.Publish("centaccess/ai/request", 1, false, payload)
```
