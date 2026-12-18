# Parking Occupancy AI — API & MQTT Reference

<div id="parking-overview"></div>

## 1. ภาพรวมโมดูล (Module Overview)

โมดูล **Parking Occupancy (`parking`)** ใช้ตรวจจับความว่างของช่องจอดรถแบบรายช่อง (Slot-based Occupancy) โดยนำผลตรวจจับยานพาหนะจาก **Spatial Pipeline (`yolov10n`)** มาคำนวณสัดส่วนการซ้อนทับ (Overlap Ratio) กับกรอบ Polygon ของแต่ละช่องจอด

* **Stateless Design:** กรอบช่องจอด (`slots`) ถูกส่งมาพร้อมกับทุกคำขอ ทำให้ Worker ทุกเครื่องสามารถประมวลผลกล้องใดก็ได้ผ่าน MQTT Shared Subscription
* **Normalized Coordinates:** รองรับพิกัดแบบสัดส่วน `0..1` (`normalized: true`) เพื่อไม่ให้ผูกกับความละเอียดของภาพ
* ⚠️ **หมายเหตุลิขสิทธิ์:** โมดูลนี้ใช้งาน `yolov10n.onnx` ร่วมกับโมดูล `spatial` ซึ่งต้นทาง `THU-MIG/yolov10` ใช้สัญญาอนุญาต **AGPL-3.0** — หากนำไปใช้งานเชิงพาณิชย์แบบปิดซอร์ส ควรพิจารณาเปลี่ยน Weight เป็นโมเดล Apache 2.0 / MIT (เช่น RT-DETR หรือ Slot Classifier)

---

<div id="parking-occupancy"></div>

## 2. ตรวจสอบช่องจอดว่าง (`occupancy`)

| ช่องทาง | Endpoint / Topic | Action |
| :--- | :--- | :--- |
| **HTTP REST** | `POST /api/v1/parking/occupancy` | `occupancy` |
| **MQTT Input** | `$share/ai_workers/ai/parking/#` (ส่งเข้า `ai/parking/occupancy`) | `occupancy` |
| **MQTT Result** | `ai/parking/occupancy/results/{taskId}` | — |

### Request Payload

```json
{
  "taskId": "park-cam01-170000",
  "imageUrl": "https://example.com/parking-cam01.jpg",
  "options": {
    "normalized": true,
    "confidenceThreshold": 0.40,
    "overlapThreshold": 0.30,
    "drawVisual": true,
    "slots": [
      {
        "id": "A1",
        "name": "A1",
        "polygon": [[0.10, 0.20], [0.22, 0.20], [0.22, 0.45], [0.10, 0.45]]
      },
      {
        "id": "A2",
        "name": "A2",
        "polygon": [[0.24, 0.20], [0.36, 0.20], [0.36, 0.45], [0.24, 0.45]]
      }
    ]
  }
}
```

#### พารามิเตอร์ Options
| ฟิลด์ (camelCase) | ฟิลด์ (snake_case) | ค่าเริ่มต้น | รายละเอียด |
| :--- | :--- | :---: | :--- |
| `slots` | `slots` | `[]` *(จำเป็น)* | รายการช่องจอด `{ id, name?, polygon: [[x,y], ...] }` (อย่างน้อย 3 จุดต่อช่อง) |
| `normalized` | `normalized` | `false` | `true` เมื่อพิกัด `polygon` เป็นสัดส่วน `0.0 - 1.0`, `false` เมื่อเป็นพิกเซล |
| `confidenceThreshold` | `confidence_threshold` | `0.40` | ความมั่นใจขั้นต่ำในการตรวจจับรถ |
| `overlapThreshold` | `overlap_threshold` | `0.30` | สัดส่วนพื้นที่ช่องที่รถต้องทับซ้อนถึงจะถือว่ามีรถ (0.0 – 1.0) |
| `drawVisual` | `draw_visual` | `true` | สร้างภาพ `annotatedImage` (สีเขียว=ว่าง, สีแดง=มีรถ) |

---

<div id="parking-response"></div>

## 3. รูปแบบผลลัพธ์ & ตัวอย่างโค้ด

### Response JSON (Success)

```json
{
  "taskId": "park-cam01-170000",
  "success": true,
  "module": "parking",
  "action": "occupancy",
  "data": {
    "total": 2,
    "occupied": 1,
    "free": 1,
    "vehiclesDetected": 1,
    "slots": [
      {
        "id": "A1",
        "name": "A1",
        "occupied": true,
        "overlap": 0.742,
        "confidence": 0.8912,
        "vehicleClass": "car"
      },
      {
        "id": "A2",
        "name": "A2",
        "occupied": false,
        "overlap": 0.0,
        "confidence": null,
        "vehicleClass": null
      }
    ],
    "annotatedImage": "data:image/jpeg;base64,...",
    "model": "yolov10n"
  },
  "error": null
}
```

### ตัวอย่างการเรียกใช้งาน

#### cURL (HTTP)
```bash
curl -X POST http://localhost:8000/api/v1/parking/occupancy \
  -H "Content-Type: application/json" \
  -d '{
    "imageUrl": "https://example.com/lot.jpg",
    "options": {
      "normalized": true,
      "overlapThreshold": 0.3,
      "slots": [{"id": "A1", "polygon": [[0.1,0.1],[0.3,0.1],[0.3,0.4],[0.1,0.4]]}]
    }
  }'
```

#### Python (HTTP Requests)
```python
import requests

resp = requests.post(
    "http://localhost:8000/api/v1/parking/occupancy",
    json={
        "imageUrl": "https://example.com/lot.jpg",
        "options": {
            "normalized": True,
            "slots": [{"id": "A1", "polygon": [[0.1, 0.1], [0.3, 0.1], [0.3, 0.4], [0.1, 0.4]]}],
        },
    },
)
print(resp.json()["data"]["free"])
```

#### Golang (MQTT via paho)
```go
payload := `{"taskId":"park-01","imageUrl":"https://example.com/lot.jpg","options":{"normalized":true,"slots":[{"id":"A1","polygon":[[0.1,0.1],[0.3,0.1],[0.3,0.4],[0.1,0.4]]}]}}`
client.Publish("ai/parking/occupancy", 1, false, payload)
```
