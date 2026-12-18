# Speech-to-Text AI (`stt`)

<div id="stt-overview"></div>

## ภาพรวมโมดูล Speech-to-Text

โมดูล **Speech-to-Text (STT)** สำหรับแปลงไฟล์เสียงและเสียงพูดเป็นข้อความพร้อมช่วงเวลา (Timestamps) โดยใช้เอนจิน **faster-whisper** (CTranslate2 + OpenAI Whisper — **MIT License**, Commercial-Safe)

| ช่องทาง | Endpoint / Topic | คำอธิบาย |
| :--- | :--- | :--- |
| **HTTP REST (JSON)** | `POST /api/v1/stt/transcribe` | ส่ง `audioUrl` (URL หรือ Base64 Data URI) เพื่อถอดความ |
| **HTTP REST (Upload)** | `POST /api/v1/stt/upload` | อัปโหลดไฟล์เสียงแบบ `multipart/form-data` |
| **MQTT v5 / v3.1.1** | `centaccess/ai/request` (`module: "stt"`) | ส่งคำขอแบบ Asynchronous ผ่าน Broker |

---

<div id="stt-transcribe"></div>

## ถอดความเสียง (Transcribe / Translate)

### Request Payload (`POST /api/v1/stt/transcribe`)

```json
{
  "taskId": "stt-001",
  "module": "stt",
  "action": "transcribe",
  "audioUrl": "https://example.com/sample.mp3",
  "options": {
    "language": "th",
    "task": "transcribe",
    "vadFilter": true,
    "beamSize": 5,
    "wordTimestamps": false
  }
}
```

### ตัวเลือก (`options`)

| พารามิเตอร์ | ชนิดข้อมูล | ค่าเริ่มต้น | คำอธิบาย |
| :--- | :--- | :--- | :--- |
| `language` | `string \| null` | `"th"` | รหัสภาษา (เช่น `"th"`, `"en"`) หรือ `null` เพื่อตรวจจับอัตโนมัติ |
| `task` | `string` | `"transcribe"` | `"transcribe"` (ถอดความตามภาษาพูด) หรือ `"translate"` (แปลเป็นภาษาอังกฤษ) |
| `vadFilter` | `boolean` | `true` | กรองช่วงเงียบด้วย Silero VAD อัตโนมัติ |
| `beamSize` | `integer` | `1` | ขนาด Beam Search (`1` เร็วสุดบน CPU) |
| `wordTimestamps` | `boolean` | `false` | คืนค่า Timestamp ระดับคำ |

---

<div id="stt-response"></div>

## ผลลัพธ์ (Response Schema) & ตัวอย่างโค้ด

### Response เมื่อสำเร็จ (`success: true`)

```json
{
  "taskId": "stt-001",
  "success": true,
  "module": "stt",
  "action": "transcribe",
  "data": {
    "text": "สวัสดีครับ ยินดีต้อนรับเข้าสู่ระบบ",
    "language": "th",
    "languageProbability": 0.9852,
    "durationSec": 3.42,
    "segments": [
      {
        "id": 0,
        "start": 0.12,
        "end": 3.2,
        "text": "สวัสดีครับ ยินดีต้อนรับเข้าสู่ระบบ"
      }
    ],
    "inferenceTimeMs": 412.5
  },
  "error": null
}
```

### Response เมื่อเกิดข้อผิดพลาด (`success: false`)

| Error Code | ความหมาย |
| :--- | :--- |
| `MISSING_AUDIO_URL` | ไม่ได้ระบุ `audioUrl` หรือ `audio_url` |
| `EMPTY_AUDIO_SOURCE` / `EMPTY_AUDIO_BYTES` | ไฟล์เสียงว่างเปล่าหรือดาวน์โหลดไม่สำเร็จ |
| `INVALID_BASE64_AUDIO` | รูปแบบ Base64 ของเสียงไม่ถูกต้อง |
| `STT_MODEL_NOT_READY` | โมเดล `faster-whisper` ยังไม่ถูกโหลดหรือติดตั้งไม่สมบูรณ์ |

### ตัวอย่างโค้ดเรียกใช้งาน

#### cURL (HTTP Upload)
```bash
curl -X POST http://localhost:8000/api/v1/stt/upload \
  -F "file=@sample.wav" \
  -F "language=th" \
  -F "vadFilter=true"
```

#### Python (HTTP Requests)
```python
import requests

resp = requests.post(
    "http://localhost:8000/api/v1/stt/transcribe",
    json={
        "module": "stt",
        "action": "transcribe",
        "audioUrl": "https://example.com/sample.mp3",
        "options": {"language": "th", "vadFilter": True},
    },
    timeout=60,
)
print(resp.json())
```

#### Golang (MQTT via paho)
```go
payload := `{
  "taskId": "stt-go-01",
  "module": "stt",
  "action": "transcribe",
  "audioUrl": "https://example.com/sample.mp3",
  "responseTopic": "centaccess/ai/response/stt-go-01",
  "options": {"language": "th", "vadFilter": true}
}`
client.Publish("centaccess/ai/request", 1, false, payload)
```
