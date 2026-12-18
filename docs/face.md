# Cent Access AI Studio — Face AI Suite Documentation

เอกสารคู่มือการใช้งานโมดูล **Cent Access AI Studio (Face AI Suite)** ครอบคลุมทั้งสองช่องทางการเชื่อมต่อ (**HTTP REST API** และ **MQTT v5 / v3.1.1 Transport**) ขับเคลื่อนด้วยโมเดลความปลอดภัยเชิงพาณิชย์ (MIT License):
* **Face Detection & 5 Landmarks:** OpenCV YuNet ONNX
* **Face Recognition (128-D Embedding):** SFace ONNX
* **Concurrency:** C++ Non-blocking Engine ผ่าน `asyncio` + `ThreadPoolExecutor`
* **Naming Convention:** พารามิเตอร์ Payload และ Options รองรับ **`camelCase`** เป็นมาตรฐานหลักสากล ควบคู่กับการรองรับ **`snake_case`** 100%

---

<div id="face-overview"></div>

## 1. ภาพรวมโมดูล Face AI

โมดูล Face AI ให้บริการการประมวลผลใบหน้า 2 รูปแบบหลัก:

1. **ตรวจสอบคุณภาพใบหน้า & ครอปรูป (Quality Gate & Cropping):**
   * ตรวจสอบว่าเป็นบุคคลเดี่ยวหรือไม่ (`Single Face Check`)
   * ตรวจสอบความละเอียดขั้นต่ำ, สัดส่วนใบหน้าในภาพ, ระยะห่างจากขอบ
   * ตรวจสอบมุมองศาใบหน้า 3 มิติ: **Roll** (เอียงคอ), **Yaw** (หันซ้าย-ขวา), **Pitch** (ก้ม-เงย)
   * ตรวจวัดความคมชัด (Laplacian Variance Blur Score)
   * สกัดเวกเตอร์เอกลักษณ์ 128 มิติ (L2-Normalized Embedding)
   * ตัดภาพเฉพาะใบหน้าตามมาตรฐานภาพติดบัตร (รองรับทั้งแบบหมุนตั้งตรง Auto-Align และแบบขยายขอบ Margin)

2. **เปรียบเทียบใบหน้า 1:1 (Face 1:1 Verification):**
   * เปรียบเทียบภาพใบหน้า 2 ภาพ (เช่น ภาพบัตรประชาชน เทียบกับ ภาพถ่าย Selfie)
   * คำนวณความคล้ายคลึงด้วย Cosine Similarity จากเวกเตอร์ SFace 128 มิติ
   * ตัดสินผล (`verified: true/false`) ตามเกณฑ์ความมั่นใจ (Threshold แนะนำ: 0.363)

### ตารางเปรียบเทียบการเชื่อมต่อสองช่องทาง (Dual Transport)

| รายการ | HTTP REST API | MQTT Transport (v5 / v3.1.1) |
| :--- | :--- | :--- |
| **Endpoint / Topic ตรวจสอบคุณภาพ** | `POST /api/v1/face/verification` | Publish: `ai/face/verification`<br>Sub: `ai/face/verification/results/{taskId}` |
| **Endpoint / Topic เปรียบเทียบ 1:1** | `POST /api/v1/face/compare` | Publish: `ai/face/compare`<br>Sub: `ai/face/compare/results/{taskId}` |
| **รูปแบบการเรียก** | Request-Response สัมพันธ์แบบ Synchronous | Message-Driven Event / Shared Subscriptions |
| **Payload Envelope** | `AIRequest` (JSON) | `AIRequest` (JSON String) |
| **Response Contract** | `AIResponse` (JSON) | `AIResponse` (JSON String) |

---

<div id="face-verification"></div>

## 2. ตรวจสอบคุณภาพและครอปใบหน้า (Face Verification & Cropping)

### 2.1 ช่องทางการเรียกใช้งาน (HTTP REST & MQTT)

* **HTTP REST Method:** `POST /api/v1/face/verification`
* **MQTT Publish Topic:** `ai/face/verification`
* **MQTT Response Topic:** `ai/face/verification/results/{taskId}` (หรือตาม `responseTopic` ที่ระบุ)
* **QoS:** แนะนำ `1` (At least once)

---

<div id="face-parameters"></div>

### 2.2 โครงสร้างคำขอและพารามิเตอร์ (Request Payload & Options)

รองรับทั้ง **`camelCase`** (แนะนำ) และ `snake_case`:

```json
{
  "taskId": "verify-face-1001",
  "imageUrl": "data:image/jpeg;base64,/9j/4AAQSkZJRg...",
  "options": {
    "cropFace": true,
    "autoAlign": true,
    "maxRoll": 15.0,
    "cropMargin": 0.20,
    "minFaceSize": 112,
    "blurThreshold": 18.0,
    "minYaw": 0.50,
    "pitchMin": 0.40,
    "pitchMax": 2.00,
    "extractEmbedding": true
  }
}
```

#### รายละเอียดพารามิเตอร์ใน `options`:

| พารามิเตอร์ (camelCase) | พารามิเตอร์ (snake_case) | ชนิดข้อมูล | ค่าเริ่มต้น | รายละเอียด |
| :--- | :--- | :--- | :--- | :--- |
| `cropFace` | `crop_face` | `boolean` | `true` | สั่งตัดและส่งภาพเฉพาะใบหน้าที่ได้มาตรฐานกลับมาในรูปแบบ Base64 JPEG (จะส่งกลับเฉพาะเมื่อผ่านเกณฑ์ทั้งหมดเท่านั้น) |
| `autoAlign` | `auto_align` | `boolean` | `true` | **หมุนปรับระนาบหน้าตรง:** ใช้ Affine Transformation หมุนระนาบตาให้อยู่ในแนวนอน $0^\circ$ อัตโนมัติ (ยอมรับมุมเอียง Roll ได้สูงสุด $45^\circ$) |
| `maxRoll` | `max_roll` | `float` | `15.0` | **มุมเอียงศีรษะสูงสุด:** ใช้เมื่อ `autoAlign: false` หากรูปต้นฉบับเอียงเกินเกณฑ์นี้ ระบบจะ **Reject ทันที (`HEAD_TILTED_ROLL`)** |
| `cropMargin` | `crop_margin` | `float` | `0.20` | สัดส่วนขยายขอบเผื่อรอบใบหน้า เช่น `0.0` (แนบชิดกรอบหน้า), `0.2` (เผื่อขอบ 20%), `0.5` (เผื่อขอบ 50% สำหรับภาพติดบัตรเห็นคอและไหล่) |
| `minFaceSize` | `min_face_size` | `integer` | `112` | ความกว้าง/สูงขั้นต่ำของใบหน้าในหน่วยพิกเซล เพื่อการันตีความคมชัดเมื่อนำไปแสดงผลหรือเปรียบเทียบ |
| `minCropSize` | `min_crop_size` | `integer` | `400` | ความละเอียดครอปขั้นต่ำ (Upscale/Resize): หากภาพครอปมีความละเอียดต่ำกว่าเกณฑ์ ระบบจะขยายภาพ (Bicubic Upscale) ให้เป็นความละเอียดอย่างน้อย `400x400` px อัตโนมัติ (ใส่ `0` หากต้องการปิด) |
| `blurThreshold` | `blur_threshold` | `float` | `18.0` | เกณฑ์ความคมชัดขั้นต่ำคำนวณด้วย Laplacian Variance (แนะนำ 15–25 สำหรับภาพกล้องมือถือ/ภาพแสงสตูดิโอ) |
| `minYaw` | `min_yaw` | `float` | `0.50` | เกณฑ์สมมาตรหันซ้าย-ขวาขั้นต่ำ (1.0 = หน้าตรงเป๊ะ, 0.60 = เข้มงวด, 0.45–0.50 = ผ่อนปรนรับภาพมุม 3/4 หรือเซลฟี่ได้) |
| `pitchMin` | `pitch_min` | `float` | `0.40` | อัตราส่วนมุมก้มหน้าขั้นต่ำ (ระยะตา-จมูก เทียบกับ จมูก-ปาก) |
| `pitchMax` | `pitch_max` | `float` | `2.00` | อัตราส่วนมุมเงยหน้าขั้นสูงสุด (ช่วง 0.40–2.00 รองรับใบหน้ายิ้มเห็นฟันตามธรรมชาติได้เป็นอย่างดี) |
| `extractEmbedding` | `extract_embedding` | `boolean` | `true` | ส่งเวกเตอร์เอกลักษณ์ 128 มิติ (128-D Normalized SFace Embedding) กลับมาในผลลัพธ์ |

---

### 2.3 โครงสร้างผลลัพธ์ (Response Schema & Metrics)

ผลลัพธ์ส่งกลับทั้งฟิลด์ **`camelCase`** และ `snake_case` เพื่อความเข้ากันได้ 100%:

#### ตัวอย่าง Response เมื่อผ่านเกณฑ์ (Passed: 200 OK)
```json
{
  "taskId": "verify-face-1001",
  "task_id": "verify-face-1001",
  "success": true,
  "module": "face",
  "action": "check_quality",
  "data": {
    "passed": true,
    "reason": "OK",
    "metrics": {
      "detScore": 0.9854,
      "det_score": 0.9854,
      "bbox": [182.4, 145.2, 280.6, 360.8],
      "areaRatio": 0.2485,
      "area_ratio": 0.2485,
      "rollDeg": 2.42,
      "roll_deg": 2.42,
      "yawRatio": 0.9124,
      "yaw_ratio": 0.9124,
      "pitchRatio": 1.2357,
      "pitch_ratio": 1.2357,
      "blurScore": 138.47,
      "blur_score": 138.47,
      "cropSize": [400, 400],
      "crop_size": [400, 400]
    },
    "embedding": [
      0.03841, -0.01294, 0.08215, "..." /* 128 ตัวเลขทศนิยม */
    ],
    "croppedFace": "data:image/jpeg;base64,/9j/4AAQSkZJRg...",
    "cropped_face": "data:image/jpeg;base64,/9j/4AAQSkZJRg...",
    "cropSize": [400, 400],
    "crop_size": [400, 400]
  },
  "error": null
}
```

---

<div id="rejection-reasons"></div>

### 2.4 รหัสสาเหตุการตัดตก (Rejection Reason Codes)

เมื่อภาพไม่ผ่านเกณฑ์มาตรฐาน ฟิลด์ `data.passed` จะเป็น `false` พร้อมระบุรหัส `reason` และค่า `metrics` ที่ตรวจพบ:

```json
{
  "taskId": "verify-face-1002",
  "task_id": "verify-face-1002",
  "success": true,
  "module": "face",
  "action": "check_quality",
  "data": {
    "passed": false,
    "reason": "HEAD_TILTED_ROLL",
    "metrics": {
      "rollDeg": 22.45,
      "roll_deg": 22.45,
      "maxAllowed": 15.0,
      "max_allowed": 15.0
    },
    "embedding": null,
    "croppedFace": null,
    "cropped_face": null
  },
  "error": null
}
```

| รหัส Reason Code | คำอธิบายภาษาไทย | สาเหตุและวิธีแก้ไข |
| :--- | :--- | :--- |
| `NO_FACE_DETECTED` | ไม่พบใบหน้าบุคคลในภาพ | แสงมืดเกินไป หรือไม่มีคนอยู่ในเฟรม |
| `MULTIPLE_FACES_DETECTED`| พบมากกว่า 1 ใบหน้าในภาพ | ระบบต้องการรูปถ่ายเดี่ยว 1 คนเท่านั้น |
| `FACE_TOO_SMALL` | ขนาดใบหน้าเล็กเกินไป | ความกว้างหรือสูงของหน้าน้อยกว่า `minFaceSize` (112px) |
| `TOO_FAR` | ใบหน้าอยู่ไกลเกินไป | หน้ากินพื้นที่น้อยกว่า 8% ของภาพรวม (ตรวจเฉพาะเมื่อไม่ได้สั่งครอป) |
| `TOO_CLOSE` | ใบหน้าอยู่ใกล้เลนส์เกินไป | หน้ากินพื้นที่มากกว่า 85% ของภาพรวม |
| `FACE_CLIPPED_BORDER` | ใบหน้าถูกตัดขาดขอบภาพ | กรอบศีรษะหลุดล้นออกนอกขอบของรูปถ่าย |
| `FACE_NEAR_BORDER` | ใบหน้าอยู่ชิดขอบภาพเกินไป | อยู่ชิดขอบน้อยกว่า 3% (ตรวจเฉพาะเมื่อไม่ได้สั่งครอป) |
| `HEAD_TILTED_ROLL` | ศีรษะเอียงข้างเกินเกณฑ์ | ศีรษะเอียงเกิน `maxRoll` (เมื่อตั้ง `autoAlign: false`) หากต้องการให้ดัดตรงอัตโนมัติให้เปิด `autoAlign: true` |
| `NOT_FRONTAL_YAW` | ใบหน้าหันซ้ายหรือขวาเกินไป | อัตราส่วนสมมาตรจมูก-ตาต่ำกว่า `minYaw` (เช่น โพสท่าหันข้าง 3/4) |
| `NOT_FRONTAL_PITCH` | ก้มหน้าหรือเงยหน้าเกินไป | อัตราส่วนอยู่นอกช่วง `pitchMin` – `pitchMax` |
| `IMAGE_TOO_BLURRY` | ภาพเบลอ ไม่คมชัด | ค่า Laplacian Variance ต่ำกว่า `blurThreshold` |

---

<div id="code-examples"></div>

### 2.5 ตัวอย่างโค้ดการเรียกใช้งาน (Code Integration Examples)

#### cURL (HTTP REST)
```bash
curl -X POST http://localhost:8000/api/v1/face/verification \
  -H "Content-Type: application/json" \
  -d '{
    "taskId": "curl-test-01",
    "imageUrl": "https://raw.githubusercontent.com/opencv/opencv/master/samples/data/lena.jpg",
    "options": {
      "cropFace": true,
      "autoAlign": true,
      "cropMargin": 0.25,
      "blurThreshold": 18.0
    }
  }'
```

#### Python (HTTP Requests)
```python
import requests

payload = {
    "taskId": "req-py-01",
    "imageUrl": "data:image/jpeg;base64,...",
    "options": {
        "cropFace": True,
        "autoAlign": True,
        "cropMargin": 0.20,
        "minYaw": 0.50
    }
}

resp = requests.post("http://localhost:8000/api/v1/face/verification", json=payload)
data = resp.json()
print("Verification Result:", data["data"]["passed"])
print("Blur Score:", data["data"]["metrics"]["blurScore"])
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

	taskID := fmt.Sprintf("go-task-%d", time.Now().Unix())
	replyTopic := fmt.Sprintf("ai/face/verification/results/%s", taskID)

	client.Subscribe(replyTopic, 1, func(c mqtt.Client, m mqtt.Message) {
		fmt.Printf("Received: %s\n", string(m.Payload()))
	})

	payload, _ := json.Marshal(map[string]interface{}{
		"taskId":        taskID,
		"imageUrl":      "https://example.com/user.jpg",
		"responseTopic": replyTopic,
		"options": map[string]interface{}{
			"cropFace":  true,
			"autoAlign": true,
		},
	})
	client.Publish("ai/face/verification", 1, false, payload)
	time.Sleep(3 * time.Second)
}
```

---

<div id="face-compare"></div>

## 3. เปรียบเทียบใบหน้า 1:1 (Face 1:1 Verification)

### 3.1 ช่องทางการเรียกใช้งาน (HTTP REST & MQTT)

* **HTTP REST Method:** `POST /api/v1/face/compare`
* **MQTT Publish Topic:** `ai/face/compare`
* **MQTT Response Topic:** `ai/face/compare/results/{taskId}`

---

### 3.2 โครงสร้างคำขอและผลลัพธ์ (Request & Response Payload)

#### Request Payload
```json
{
  "taskId": "compare-job-901",
  "imageUrl1": "https://example.com/id-card-photo.jpg",
  "imageUrl2": "data:image/jpeg;base64,/9j/4AAQSkZJRg...",
  "options": {
    "threshold": 0.363,
    "checkQualityFirst": false
  }
}
```

#### Response Payload (จับคู่สำเร็จ)
```json
{
  "taskId": "compare-job-901",
  "task_id": "compare-job-901",
  "success": true,
  "module": "face",
  "action": "verify_1to1",
  "data": {
    "verified": true,
    "similarity": 0.7845,
    "threshold": 0.363,
    "reason": "MATCH"
  },
  "error": null
}
```

---

### 3.3 การคำนวณและเกณฑ์ตัดสิน (Cosine Similarity Threshold)

ระบบสกัดเวกเตอร์เอกลักษณ์ 128 มิติจากรูปภาพทั้งสองด้วย SFace จากนั้นคำนวณหาค่า Cosine Similarity (ช่วง 0.0 ถึง 1.0):

$$\text{Similarity} = \frac{\mathbf{u} \cdot \mathbf{v}}{\|\mathbf{u}\|_2 \|\mathbf{v}\|_2}$$

* $\ge 0.363$: **คนเดียวกัน (Verified: `true`)** เป็นเกณฑ์แนะนำทางการของ OpenCV Zoo SFace (False Acceptance Rate ต่ำมาก)
* $< 0.363$: **คนละคน (Mismatch: `false`)**

---

### 3.4 ตัวอย่างโค้ดการเปรียบเทียบใบหน้า (cURL & Python)

#### cURL
```bash
curl -X POST http://localhost:8000/api/v1/face/compare \
  -H "Content-Type: application/json" \
  -d '{
    "imageUrl1": "https://example.com/face_ref.jpg",
    "imageUrl2": "https://example.com/face_selfie.jpg",
    "options": { 
      "threshold": 0.363,
      "checkQualityFirst": true
    }
  }'
```

#### Python
```python
import requests

payload = {
    "taskId": "compare-001",
    "imageUrl1": "https://example.com/id_card.jpg",
    "imageUrl2": "https://example.com/live_selfie.jpg",
    "options": { 
      "threshold": 0.363,
      "checkQualityFirst": True
    }
}
resp = requests.post("http://localhost:8000/api/v1/face/compare", json=payload)
data = resp.json()
print("Face Verified?", data["data"]["verified"], "Similarity:", data["data"]["similarity"])
```
