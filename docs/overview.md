# Cent Access AI Studio — Architecture & System Overview

**Cent Access AI Studio** (Vision AI Microservice) เป็นบริการประมวลผล Computer Vision ประสิทธิภาพสูง น้ำหนักเบา ปลอดภัยต่อลิขสิทธิ์เชิงพาณิชย์ (MIT License) ออกแบบสถาปัตยกรรมสำหรับงาน Microservices ในระดับ Production 

---

<div id="architecture"></div>

## 1. สถาปัตยกรรมระบบ (System Architecture)

ระบบรองรับการสื่อสารแบบสองช่องทางขนานกัน (**Dual Transport Architecture**):

```text
    ┌───────────────────────────┐         ┌───────────────────────────┐
    │  Web App / Frontend Client│         │   Core Backend (Golang)   │
    └─────────────┬─────────────┘         └─────────────┬─────────────┘
                  │ HTTP REST                           │ MQTT v5
                  ▼                                     ▼
        ┌───────────────────┐                 ┌───────────────────┐
        │ FastAPI HTTP Core │                 │ MQTT v5 Broker    │
        │ (/api/v1/...)     │                 │ (NanoMQ/Mosquitto)│
        └─────────┬─────────┘                 └─────────┬─────────┘
                  │                                     │
                  │        ┌────────────────────────────┘
                  ▼        ▼
        ┌─────────────────────────────────────────────────────────────┐
        │  Unified Request Dispatcher                                 │
        │  - Task Queue & Concurrency Management                     │
        │  - Asyncio Loop + ThreadPoolExecutor (Non-blocking Engine)  │
        └──────────────────────────────┬──────────────────────────────┘
                                       │
        ┌──────────────────────────────┬──────────────────────────────┬──────────────────────────────┐
        │                                                             │                              │
        ▼                                                             ▼                              ▼
┌───────────────────────────────┐             ┌───────────────────────────────┐             ┌───────────────────────────────┐
│  Face AI Suite Pipeline       │             │  Spatial AI Suite Pipeline    │             │  OCR & Document Pipeline      │
│  - YuNet 5-Landmarks (C++)    │             │  - YOLOv10n People Counting   │             │  - Text Detection             │
│  - SFace 128-D Recognition    │             │  - Snapshot Occupancy         │             │  - OCR Extraction Stub        │
│  - Quality Gate & Auto-Align  │             │  - Zone / ROI Polygon Test    │             │                               │
└───────────────────────────────┘             └───────────────────────────────┘             └───────────────────────────────┘
```

### จุดเด่นเชิงสถาปัตยกรรม:
1. **Commercial-Safe First:** โมเดลหลักด้านใบหน้าใช้เฉพาะ MIT / Apache 2.0 (OpenCV Zoo YuNet และ SFace) — *หมายเหตุ: สำหรับ `yolov10n.onnx` ในโมดูล Spatial/Parking ต้นทาง `THU-MIG/yolov10` เป็น AGPL-3.0 ควรตรวจสอบก่อนใช้งานเชิงพาณิชย์แบบปิดซอร์ส*
2. **True Non-Blocking Pipeline:** การเรียกโมเดล Inference ทำงานบน `ThreadPoolExecutor` แยกออกจาก Main Event Loop ทำให้ FastAPI, MQTT Listener และ RTSP Stream Workers ทำงานได้โดยไม่บล็อกกัน
3. **Module-Driven Directory Structure:** แยกโครงสร้างอิสระตามโมดูล `Face`, `OCR`, `Spatial`, `Parking` และ `StreamManager` (RTSP + WebRTC + WebSocket)
4. **Dual Case Standard Support:** พารามิเตอร์ Payload และ Options รองรับ **`camelCase`** เป็นมาตรฐานหลักสากล ควบคู่กับการรองรับ **`snake_case`** แบบ 100% Backward Compatibility

---

<div id="health"></div>

## 2. Base URL & Health Check

### Base URL
```text
http://<host>:<port>
# Local Default: http://localhost:8000
```

### Health Check Endpoint
* **Method:** `GET`
* **Path:** `/health`
* **Response `200 OK`:**
```json
{
  "status": "ok",
  "pipelines": {
    "face": {
      "name": "face",
      "ready": true
    },
    "ocr": {
      "name": "ocr",
      "ready": true
    }
  }
}
```

---

<div id="schema"></div>

## 3. สัญญาการสื่อสารข้อมูลส่วนกลาง (Unified Data Contract)

ไม่ว่าจะเรียกผ่าน HTTP หรือ MQTT ข้อมูลจะถูกแปลงเข้าสู่โครงสร้างมาตรฐานเดียวกัน โดยรองรับทั้ง **`camelCase`** (มาตรฐานสากล) และ **`snake_case`**:

### โครงสร้างคำขอ (`AIRequest`)
| ฟิลด์ (camelCase) | ฟิลด์ (snake_case) | ชนิดข้อมูล | จำเป็น | รายละเอียด |
| :--- | :--- | :--- | :--- | :--- |
| `taskId` | `task_id` | `string` | ❌ | รหัสงานอ้างอิง (ถ้าไม่ระบุ ระบบจะสุ่ม UUID ให้อัตโนมัติ) |
| `imageUrl` | `image_url` | `string` | ✅* | ภาพหลัก (URL หรือ Base64 Data URI) |
| `imageUrl1` | `image_url_1` | `string` | ❌* | ภาพที่ 1 (ใช้เป็น Alias ของ `imageUrl` หรือสำหรับงานเปรียบเทียบ) |
| `imageUrl2` | `image_url_2` | `string` | ❌ | ภาพที่ 2 (จำเป็นเฉพาะงานเปรียบเทียบ เช่น `/face/compare`) |
| `options` | `options` | `object` | ❌ | พารามิเตอร์ปรับแต่งการประมวลผลตามแต่ละโมดูล (ดูรายละเอียดในหน้าโมดูลนั้นๆ) |
| `responseTopic` | `response_topic` | `string` | ❌ | Topic สำหรับส่งผลลัพธ์กลับ (สำหรับ MQTT) |
| `replyTopic` | `reply_topic` | `string` | ❌ | Alias สำหรับ `responseTopic` |
| `module` | `module` | `string` | ❌ | `"face"`, `"ocr"`, `"spatial"`, `"parking"` (ระบบเติมให้อัตโนมัติตาม Path/Topic) |
| `action` | `action` | `string` | ❌ | การกระทำ เช่น `"check_quality"`, `"verify_1to1"` |

### โครงสร้างผลลัพธ์ (`AIResponse`)
| ฟิลด์ | ชนิดข้อมูล | รายละเอียด |
| :--- | :--- | :--- |
| `taskId` / `task_id` | `string` | รหัสงานตรงตามที่ส่งมาใน Request (มีให้ทั้ง 2 รูปแบบ) |
| `success` | `boolean` | `true` เมื่อคำขอสำเร็จระดับระบบ |
| `module` | `string` | โมดูลที่ประมวลผล (`"face"`, `"ocr"`) |
| `action` | `string` | การทำงานที่ประมวลผล |
| `data` | `object` / `null` | ข้อมูลผลลัพธ์จาก AI Pipeline เฉพาะของแต่ละโมดูล |
| `error` | `string` / `null` | ข้อความ Error (ถ้ามี) |

---

<div id="env"></div>

## 4. ตัวแปรสภาพแวดล้อม (Environment Configuration)

สามารถตั้งค่าผ่านไฟล์ `.env` หรือ Environment Variables ใน Docker:

```ini
# Application & Server
PORT=8000
MAX_WORKERS=4

# Security (Optional: เว้นว่าง = ไม่บังคับตรวจ, ตั้งค่า = บังคับตรวจทุก /api/v1/* และ WebSocket)
API_KEY=

# MQTT Configuration
MQTT_BROKER_HOST=centaccess-mqtt
MQTT_BROKER_PORT=1883
MQTT_PROTOCOL_VERSION=v311
MQTT_USERNAME=
MQTT_PASSWORD=
# MQTT_CLIENT_ID=            # สุ่มให้อัตโนมัติ (เช่น centaccess-ai-a1b2c3d4) เพื่อไม่ให้ชนกัน
# MQTT_SUBSCRIBE_TOPIC=      # ฝังค่าเริ่มต้นในโค้ดแล้ว ($share/ai_workers/ai/face/..., ocr/#, spatial/#, parking/#, tasks/#)
```

### การยืนยันตัวตน (Authentication เมื่อตั้งค่า `API_KEY`)
* **HTTP REST (`/api/v1/*`):** ส่ง Header `X-API-Key: <your-key>` หรือ `Authorization: Bearer <your-key>` (ยกเว้น `/health` ที่เปิดไว้สำหรับ Health Check)
* **WebSocket & MJPEG (`<img>`):** ส่งผ่าน Query Parameter `?token=<your-key>` หรือ `?apiKey=<your-key>`
* **Web UI:** กรอก API Key ได้ในเมนูตั้งค่า Server Endpoint บนแถบ Header ด้านบน
