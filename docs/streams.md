# Real-time RTSP & WebRTC Streams — Reference

<div id="streams-overview"></div>

## 1. ภาพรวมระบบ Stream Manager

นอกจากการประมวลผลแบบ Snapshot แล้ว `ai-service` ยังมี **Stream Manager** สำหรับเชื่อมต่อกล้อง **RTSP / วิดีโอแบบ Real-time**:

* **Latest-Frame Reader Thread:** อ่านเฟรมจาก RTSP ใน Background Thread โดยทิ้งเฟรมเก่าเพื่อไม่ให้เกิด Buffer Lag และเชื่อมต่อใหม่อัตโนมัติเมื่อสัญญาณหลุด (`OPENCV_FFMPEG_CAPTURE_OPTIONS=rtsp_transport;tcp`)
* **Interval Inference:** ประมวลผล AI ตามรอบ `intervalSec` ที่กำหนด (เช่น ทุก `1.0` หรือ `2.0` วินาที) แล้วยิงผลลัพธ์ออก **MQTT** ทันที
* **Production Live View (WebRTC + WebSocket SVG Overlay):** รองรับการเล่นวิดีโอลื่น 30fps ผ่าน **WebRTC (WHEP)** จาก MediaMTX ร่วมกับการส่งพิกัด AI ผ่าน **WebSocket** เพื่อวาด SVG Overlay บนหน้าเว็บ (หรือใช้ **MJPEG** เป็น Fallback)

---

<div id="streams-endpoints"></div>

## 2. API Endpoints & WebSocket

| Method | Path | รายละเอียด |
| :--- | :--- | :--- |
| `POST` | `/api/v1/streams/start` | เริ่ม (หรืออัปเดต) Stream Worker ของกล้อง |
| `POST` | `/api/v1/streams/{stream_id}/stop` | หยุด Stream Worker |
| `GET` | `/api/v1/streams` | แสดงรายการกล้องทั้งหมดที่กำลังทำงาน |
| `GET` | `/api/v1/streams/{stream_id}` | ดูสถานะและผลลัพธ์ล่าสุดของกล้อง |
| `GET` | `/api/v1/streams/{stream_id}/preview` | ดึงภาพ JPEG ล่าสุด |
| `GET` | `/api/v1/streams/{stream_id}/mjpeg` | Live MJPEG Stream (ใช้เมื่อไม่ใช้ WebRTC) |
| `WS` | `/api/v1/streams/{stream_id}/ws` | WebSocket ดันผล JSON แบบ Real-time สำหรับ SVG Overlay *(ถ้าตั้ง `API_KEY` ให้แนบ `?token=...`)* |
| `POST` | `/api/v1/streams/snapshot` | ดึงภาพนิ่ง 1 เฟรมจาก RTSP URL |

### ตัวอย่างคำขอเริ่ม Stream (`POST /api/v1/streams/start`)

```json
{
  "streamId": "cam-01",
  "rtspUrl": "rtsp://host.docker.internal:8554/webcam",
  "webrtcUrl": "http://localhost:8889/webcam/whep",
  "module": "spatial",
  "action": "count_people",
  "intervalSec": 1.0,
  "mqttTopic": "ai/stream/results/cam-01",
  "publishVisual": false,
  "options": {
    "confidenceThreshold": 0.40,
    "drawVisual": true
  }
}
```

---

<div id="streams-mqtt"></div>

## 3. ผลลัพธ์ทาง MQTT & การทดสอบด้วย MediaMTX

ทุกครั้งที่ประมวลผลครบ 1 รอบ Worker จะส่งผลลัพธ์ไปยัง `mqttTopic` (ค่าเริ่มต้น `ai/stream/results/{streamId}`) โดยเพิ่มฟิลด์ `streamId`, `frameSize: [width, height]` และ `timestamp` (และตัด `annotatedImage` Base64 ออกเป็นค่าเริ่มต้นเพื่อประหยัด Bandwidth)

### ทดสอบกล้องหน้า Mac ผ่าน MediaMTX + FFmpeg
```bash
# แท็บที่ 1: เปิด MediaMTX
mediamtx /opt/homebrew/etc/mediamtx/mediamtx.yml

# แท็บที่ 2: ส่งกล้องหน้าเข้า RTSP (ใส่ -g 30 เพื่อส่ง Keyframe ทุก 1 วินาที)
ffmpeg -f avfoundation -framerate 30 -video_size 1280x720 -i "0" \
  -c:v libx264 -preset ultrafast -tune zerolatency -g 30 -pix_fmt yuv420p \
  -f rtsp rtsp://localhost:8554/webcam
```
* **จากใน Docker:** ใช้ `rtsp://host.docker.internal:8554/webcam`
* **หน้าเว็บ Live Studio:** กดปุ่ม **`Live`** บน Header (`#/stream/live`) แล้วใส่ `http://localhost:8889/webcam/whep` ในช่อง WebRTC WHEP URL
