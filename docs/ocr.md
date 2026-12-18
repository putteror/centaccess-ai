# Cent Access AI Studio — OCR & Document AI Documentation

เอกสารคู่มือการใช้งานโมดูล **Cent Access AI Studio (OCR & Document AI)** สำหรับการสกัดข้อความจากภาพถ่ายและเอกสาร รองรับทั้งช่องทาง HTTP REST และ MQTT Transport

---

<div id="ocr-overview"></div>

## 1. ภาพรวมโมดูล OCR & Document AI

โมดูล OCR ออกแบบมาเพื่อตรวจจับและสกัดข้อความ (Text Detection & Recognition) จากเอกสาร, ป้ายกำกับ, และภาพถ่ายทั่วไป:
* **HTTP Endpoint:** `POST /api/v1/ocr/extract`
* **MQTT Topic:** `ai/ocr/extract`
* **Response Topic:** `ai/ocr/extract/results/{taskId}`

---

<div id="ocr-extract"></div>

## 2. การเรียกใช้งาน (API & MQTT Specification)

### Request Payload (รองรับทั้ง camelCase และ snake_case)
```json
{
  "taskId": "ocr-job-001",
  "imageUrl": "https://example.com/document.jpg",
  "options": {
    "languages": ["th", "en"],
    "detThreshold": 0.5
  }
}
```

### Response Payload
```json
{
  "taskId": "ocr-job-001",
  "task_id": "ocr-job-001",
  "success": true,
  "module": "ocr",
  "action": "extract_text",
  "data": {
    "text": "ข้อความที่ตรวจพบในเอกสาร",
    "blocks": [
      {
        "text": "ข้อความที่ตรวจพบในเอกสาร",
        "bbox": [10, 20, 300, 45],
        "confidence": 0.94
      }
    ]
  },
  "error": null
}
```
