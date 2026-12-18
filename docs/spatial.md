# Cent Access AI Studio — Spatial AI Suite Documentation

เอกสารคู่มือการใช้งานโมดูล **Cent Access AI Studio (Spatial AI Suite)** สำหรับการตรวจจับและนับจำนวนคนและยานพาหนะจากภาพถ่าย Snapshot และกล้องวงจรปิด CCTV ขับเคลื่อนด้วยโมเดลความปลอดภัยเชิงพาณิชย์:
* **Object, People & Vehicle Detection:** YOLOv10n ONNX (Apache 2.0 License)
* **Architecture:** NMS-Free (ประมวลผลเร็วกว่า CPU ~15–30ms ไม่ต้องรันซ้ำซ้อน)
* **Transport:** รองรับทั้ง **HTTP REST API** และ **MQTT v5 / v3.1.1 Transport**
* **Zone Support:** รองรับการกำหนดกรอบพื้นที่เสมือน **ROI (Region of Interest)** เพื่อตรวจนับเฉพาะคนหรือรถในโซน
* **Multi-Class Support:** นับแยกคลาสบุคคล (`person`) และยานพาหนะ (`vehicle`: รถยนต์, มอเตอร์ไซค์, รถบัส, รถบรรทุก) พร้อมสรุปจำนวนแยกประเภท (`classCounts`)

---

<div id="spatial-overview"></div>

## 1. ภาพรวมโมดูล Spatial AI

โมดูล Spatial AI ออกแบบมาเพื่อตรวจจับและวิเคราะห์เชิงพื้นที่สำหรับอุปกรณ์ IoT, Edge Gateway, ระบบบริหารจัดการอาคาร (BMS) และระบบบริหารลานจอดรถอัจฉริยะ (Smart Parking):

1. **การนับจำนวนคนจากภาพนิ่ง (Snapshot People Occupancy Count):**
   * เหมาะกับการตั้ง Timer / Cron ให้กล้องส่งภาพ Snapshot เข้ามาเป็นรอบๆ (เช่น ทุก 5–30 วินาที)
   * คำนวณจำนวนคนทั้งหมดในเฟรมภาพ (`totalCount`) และคนในโซน (`inRoiCount`)
   * ส่งคืนพิกัด Bounding Box และค่าความมั่นใจของแต่ละบุคคล

2. **การนับยานพาหนะและบริหารลานจอด (Snapshot Vehicle & Parking Count):**
   * ตรวจนับรถยนต์ (`car`), มอเตอร์ไซค์ (`motorcycle`), รถบัส (`bus`), รถบรรทุก (`truck`) หรือนับยานพาหนะรวม (`vehicle`)
   * สรุปสถิติจำนวนแยกตามประเภทลงในฟิลด์ `classCounts` (เช่น `{"car": 5, "motorcycle": 2, "truck": 1}`)
   * รองรับการตีกรอบ ROI โซนช่องจอดรถ เพื่อตรวจสอบว่ามีรถจอดอยู่ในช่องหรือไม่

3. **การตีกรอบพื้นที่เสมือน (Zone / ROI Polygon):**
   * รองรับการส่งพิกัดโพลีกอน `roiPolygon: [[x1, y1], [x2, y2], ...]`
   * ตรวจสอบว่าตำแหน่งของวัตถุ (อิงตามตำแหน่งเท้า/ฐานล้อ `feet` หรือ กึ่งกลางตัว `center`) อยู่ในโซนหรือไม่
   * ส่งคืนจำนวนวัตถุที่อยู่ในโซน (`inRoiCount`) แยกจากจำนวนทั้งหมดในภาพ

### ตารางเปรียบเทียบการเชื่อมต่อสองช่องทาง (Dual Transport)

| การทำงาน | HTTP REST API | MQTT Transport (v5 / v3.1.1) |
| :--- | :--- | :--- |
| **People Counting** | `POST /api/v1/spatial/people-count` | `ai/spatial/people-count` |
| **Vehicle Counting** | `POST /api/v1/spatial/vehicle-count` | `ai/spatial/vehicle-count` |
| **Multi-Class Counting** | `POST /api/v1/spatial/count` | `ai/spatial/count` |
| **Result Topic (MQTT)** | — | `ai/spatial/people-count/results/{taskId}`<br>`ai/spatial/vehicle-count/results/{taskId}` |
| **Payload Envelope** | `AIRequest` (JSON) | `AIRequest` (JSON String) |
| **Response Contract** | `AIResponse` (JSON) | `AIResponse` (JSON String) |

---

<div id="spatial-count"></div>

## 2. การเรียกใช้งาน (API & MQTT Specification)

### 2.1 โครงสร้างคำขอ (Request Payload)

รองรับทั้ง **`camelCase`** (มาตรฐานสากล) และ `snake_case`:

```json
{
  "taskId": "spatial-count-101",
  "imageUrl": "data:image/jpeg;base64,/9j/4AAQSkZJRg...",
  "options": {
    "confidenceThreshold": 0.45,
    "targetClass": "vehicle",
    "roiPolygon": [
      [150, 200],
      [750, 200],
      [820, 680],
      [80, 680]
    ],
    "roiMode": "center",
    "drawVisual": true
  }
}
```

#### รายละเอียดพารามิเตอร์ใน `options`:

| พารามิเตอร์ (camelCase) | พารามิเตอร์ (snake_case) | ชนิดข้อมูล | ค่าเริ่มต้น | รายละเอียด |
| :--- | :--- | :--- | :--- | :--- |
| `confidenceThreshold` | `confidence_threshold` | `float` | `0.45` | เกณฑ์ความมั่นใจขั้นต่ำ (ช่วง 0.10 ถึง 0.90) |
| `targetClass` | `target_class` | `string` | `"person"` หรือ `"vehicle"` | คลาสเป้าหมายที่ต้องการตรวจนับ: `"person"`, `"vehicle"`, `"car"`, `"motorcycle"`, `"truck"`, `"bus"`, หรือ `"all"` |
| `roiPolygon` | `roi_polygon` | `array` | `null` | อาเรย์พิกัด `[[x, y], ...]` ระบุพื้นที่โซนที่สนใจ (หากไม่ระบุจะนับทั้งภาพ) |
| `roiMode` | `roi_mode` | `string` | `"feet"` / `"center"` | เกณฑ์จุดอ้างอิง: `"feet"` (ตำแหน่งเท้า/ฐานล้อล่าง) หรือ `"center"` (กึ่งกลางตัว เหมาะกับรถยนต์) |
| `drawVisual` | `draw_visual` | `boolean` | `true` | วาดกล่อง Bounding Box แยกสีตามคลาส และโซน ROI ลงบนภาพเพื่อส่งกลับมาตรวจสอบ |

---

<div id="spatial-response"></div>

### 2.2 โครงสร้างผลลัพธ์ (Response Schema)

```json
{
  "taskId": "spatial-count-101",
  "task_id": "spatial-count-101",
  "success": true,
  "module": "spatial",
  "action": "count_vehicles",
  "data": {
    "totalCount": 6,
    "total_count": 6,
    "inRoiCount": 4,
    "in_roi_count": 4,
    "hasRoi": true,
    "has_roi": true,
    "classCounts": {
      "car": 4,
      "motorcycle": 1,
      "truck": 1
    },
    "class_counts": {
      "car": 4,
      "motorcycle": 1,
      "truck": 1
    },
    "detections": [
      {
        "bbox": [210.5, 185.0, 150.2, 120.4],
        "confidence": 0.9234,
        "classId": 2,
        "class_id": 2,
        "className": "car",
        "class_name": "car",
        "inRoi": true,
        "in_roi": true
      }
    ],
    "annotatedImage": "data:image/jpeg;base64,/9j/4AAQSkZJRg...",
    "annotated_image": "data:image/jpeg;base64,/9j/4AAQSkZJRg...",
    "model": "yolov10n"
  },
  "error": null
}
```

---

<div id="spatial-code-examples"></div>

### 2.3 ตัวอย่างโค้ดการเรียกใช้งาน (Code Integration Examples)

#### cURL (Vehicle Count via HTTP REST)
```bash
curl -X POST http://localhost:8000/api/v1/spatial/vehicle-count \
  -H "Content-Type: application/json" \
  -d '{
    "taskId": "parking-gate-01",
    "imageUrl": "https://example.com/parking_lot.jpg",
    "options": {
      "confidenceThreshold": 0.40,
      "targetClass": "vehicle",
      "roiPolygon": [[100, 150], [800, 150], [850, 700], [50, 700]],
      "drawVisual": true
    }
  }'
```

#### Python (Vehicle Counting)
```python
import requests

payload = {
    "taskId": "py-parking-01",
    "imageUrl": "data:image/jpeg;base64,...",
    "options": {
        "confidenceThreshold": 0.45,
        "targetClass": "vehicle",
        "roiMode": "center"
    }
}

resp = requests.post("http://localhost:8000/api/v1/spatial/vehicle-count", json=payload)
data = resp.json()["data"]

print(f"Total Vehicles: {data['totalCount']}, Inside Zone: {data['inRoiCount']}")
print(f"Class Breakdown: {data.get('classCounts')}")
```

#### Golang (MQTT Integration via `paho.mqtt.golang`)
```go
package main

import (
	"encoding/json"
	"fmt"
	mqtt "github.com/eclipse/paho.mqtt.golang"
	"time"
)

func main() {
	opts := mqtt.NewClientOptions().AddBroker("tcp://localhost:1883")
	client := mqtt.NewClient(opts)
	client.Connect().Wait()

	taskID := fmt.Sprintf("go-spatial-%d", time.Now().Unix())
	replyTopic := fmt.Sprintf("ai/spatial/vehicle-count/results/%s", taskID)

	client.Subscribe(replyTopic, 1, func(c mqtt.Client, m mqtt.Message) {
		fmt.Printf("Received: %s\n", string(m.Payload()))
	})

	payload, _ := json.Marshal(map[string]interface{}{
		"taskId":        taskID,
		"imageUrl":      "https://example.com/parking_snapshot.jpg",
		"responseTopic": replyTopic,
		"options": map[string]interface{}{
			"confidenceThreshold": 0.40,
			"targetClass":         "vehicle",
			"drawVisual":          true,
		},
	})
	client.Publish("ai/spatial/vehicle-count", 1, false, payload)
	time.Sleep(3 * time.Second)
}
```

