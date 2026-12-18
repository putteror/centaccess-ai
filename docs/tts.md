# Text-to-Speech AI (`tts`)

<div id="tts-overview"></div>

## ภาพรวมโมดูล Text-to-Speech

โมดูล **Text-to-Speech (`tts`)** สำหรับแปลงข้อความเป็นเสียงพูดธรรมชาติ (Neural Voices) โดยใช้ `edge-tts` รองรับภาษาไทย (`th-TH-PremwadeeNeural`, `th-TH-NiwatNeural`) และหลายภาษาทั่วโลก

| ช่องทาง | Endpoint / Topic | คำอธิบาย |
| :--- | :--- | :--- |
| **HTTP REST (MP3 Stream)** | `POST /api/v1/tts/speak` | คืนไฟล์เสียง `audio/mpeg` (.mp3) โดยตรง |
| **HTTP REST (JSON)** | `POST /api/v1/tts/synthesize` | คืน `AIResponse` พร้อม `audioBase64` (`data:audio/mpeg;base64,...`) |
| **MQTT v5 / v3.1.1** | `centaccess/ai/request` (`module: "tts"`) | ส่งคำสั่งสังเคราะห์เสียงแบบ Asynchronous |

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
