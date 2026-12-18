# LLM Chat Gateway (`llm`)

<div id="llm-overview"></div>

## ภาพรวมโมดูล LLM Gateway

โมดูล **LLM Gateway (`llm`)** ทำหน้าที่เป็นตัวกลางเชื่อมต่อกับผู้ให้บริการ LLM ภายนอกที่รองรับมาตรฐาน **OpenAI-Compatible API** เช่น **Ollama**, **LM Studio**, vLLM หรือ OpenAI

| ช่องทาง | Endpoint / Topic | คำอธิบาย |
| :--- | :--- | :--- |
| **HTTP REST (Models)** | `GET /api/v1/llm/models` | ดึงรายการโมเดลที่มีอยู่ใน Ollama / LM Studio |
| **HTTP REST (Chat)** | `POST /api/v1/llm/chat` | ส่งข้อความหรือประวัติแชต (Non-streaming) |
| **HTTP REST (Stream)** | `POST /api/v1/llm/chat/stream` | ส่งคำตอบแบบ Token-by-token ผ่าน SSE |
| **HTTP REST (Voice)** | `POST /api/v1/llm/voice` | ส่งไฟล์เสียง -> ถอดความ (STT) -> ถาม LLM (และสร้างเสียงตอบกลับด้วย TTS เมื่อ `returnAudio=true`) |
| **MQTT v5 / v3.1.1** | `centaccess/ai/request` (`module: "llm"`) | ส่งคำสั่งถาม LLM แบบ Asynchronous ผ่าน Broker |

### การตั้งค่า Environment Variables

* `LLM_BASE_URL`: ค่าเริ่มต้น `http://host.docker.internal:11434/v1` (Ollama) หรือเปลี่ยนเป็น `http://host.docker.internal:1234/v1` สำหรับ LM Studio
* `LLM_API_KEY`: ค่าเริ่มต้น `ollama`
* `LLM_MODEL`: ชื่อโมเดลเริ่มต้น เช่น `qwen2.5:7b`
* `LLM_TIMEOUT`: Timeout สำหรับรอคำตอบ (วินาที) ค่าเริ่มต้น `120.0`

---

<div id="llm-chat"></div>

## ส่งคำถามสนทนา (Chat Completion)

### Request Payload (`POST /api/v1/llm/chat`)

สามารถส่งได้ทั้งแบบ `prompt` เดี่ยวๆ หรือส่ง `messages` แบบหลายรอบ:

```json
{
  "taskId": "llm-001",
  "module": "llm",
  "action": "chat",
  "prompt": "สรุประบบ AI ใน CentAccess ให้สั้นๆ หน่อย",
  "options": {
    "model": "qwen2.5:7b",
    "systemPrompt": "คุณคือผู้ช่วย AI ของระบบ CentAccess",
    "temperature": 0.7,
    "maxTokens": 1024
  }
}
```

### ตัวเลือก (`options`)

| พารามิเตอร์ | ชนิดข้อมูล | ค่าเริ่มต้น | คำอธิบาย |
| :--- | :--- | :--- | :--- |
| `model` | `string` | `LLM_MODEL` | ชื่อโมเดลที่ต้องการเรียกใช้ |
| `systemPrompt` | `string` | `null` | ข้อความกำหนดบทบาท/กฎของ AI |
| `temperature` | `float` | `0.7` | ระดับความสร้างสรรค์ (`0.0` = แม่นยำตรงไปตรงมา) |
| `maxTokens` | `integer` | `null` | จำนวน Token สูงสุดในการตอบ |
| `tools` | `array` | `null` | รายการ Function/Tool Schema สำหรับ Tool Calling / MCP |
| `responseFormat` | `object` | `null` | บังคับรูปแบบ JSON Output |
| `think` | `boolean` | `null` | ส่ง `"think": false` เพื่อปิด Thinking mode (Ollama `/api/chat`) |
| `stripThink` | `boolean` | `false` | ตัดแท็ก `<think>...</think>` ออกจากผลลัพธ์ `content` อัตโนมัติ |
| `plainText` | `boolean` | `false` | ล้างสัญลักษณ์ Markdown (`*`, `**`, `#`, `` ` ``) ออกจากผลลัพธ์ `content` เพื่อนำไปเข้า TTS ต่อ |
| `keepAlive` | `number \| string` | `null` | ตั้งค่า `keep_alive` ของ Ollama (เช่น `-1` เพื่อแช่โมเดลไว้ใน RAM) |
| `apiMode` | `string` | `"auto"` | `"auto"` (ตรวจจับ Ollama `:11434` อัตโนมัติ), `"ollama"`, หรือ `"openai"` |
| `baseUrl` | `string` | `LLM_BASE_URL` | Override URL ของ LLM Server รายคำขอ |

---

<div id="llm-response"></div>

## ผลลัพธ์ (Response Schema) & ตัวอย่างโค้ด

### Response เมื่อสำเร็จ (`success: true`)

```json
{
  "taskId": "llm-001",
  "success": true,
  "module": "llm",
  "action": "chat",
  "data": {
    "content": "ระบบ CentAccess AI Studio ประกอบด้วย Face AI, Spatial AI, Parking, STT และ LLM Gateway...",
    "model": "qwen2.5:7b",
    "finishReason": "stop",
    "toolCalls": null,
    "usage": {
      "prompt_tokens": 28,
      "completion_tokens": 64,
      "total_tokens": 92
    },
    "inferenceTimeMs": 1420.35
  },
  "error": null
}
```

### ตัวอย่างโค้ดเรียกใช้งาน

#### cURL (Voice-to-LLM พร้อมเสียงตอบกลับ `returnAudio=true`)
```bash
curl -X POST http://localhost:8000/api/v1/llm/voice \
  -F "file=@command.wav" \
  -F "language=th" \
  -F "returnAudio=true" \
  -F 'options={"model":"qwen3.5:4b","think":false,"plainText":true,"keepAlive":-1}'
```

ผลลัพธ์เมื่อเปิด `returnAudio=true` จะเพิ่มฟิลด์ `audioBase64` (`data:audio/wav;base64,...` หรือ `audio/mpeg`), `audioMimeType`, และ `ttsTimeMs` เข้ามาใน `data` ของ `AIResponse` ด้วย

#### cURL (HTTP)
```bash
curl -X POST http://localhost:8000/api/v1/llm/chat \
  -H "Content-Type: application/json" \
  -d '{
    "module": "llm",
    "action": "chat",
    "prompt": "สวัสดี แนะนำตัวสั้นๆ",
    "options": { "model": "qwen2.5:7b", "temperature": 0.7 }
  }'
```

#### Python (HTTP Requests)
```python
import requests

resp = requests.post(
    "http://localhost:8000/api/v1/llm/chat",
    json={
        "module": "llm",
        "action": "chat",
        "messages": [{"role": "user", "content": "สวัสดี"}],
        "options": {"systemPrompt": "ตอบสั้นๆ ภาษาไทย"},
    },
    timeout=120,
)
print(resp.json())
```

#### Golang (MQTT via paho)
```go
payload := `{
  "taskId": "llm-go-01",
  "module": "llm",
  "action": "chat",
  "prompt": "สรุปสถานะระบบให้หน่อย",
  "responseTopic": "centaccess/ai/response/llm-go-01",
  "options": {"model": "qwen2.5:7b"}
}`
client.Publish("centaccess/ai/request", 1, false, payload)
```
