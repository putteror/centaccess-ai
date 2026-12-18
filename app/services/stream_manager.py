import asyncio
import base64
import logging
import os
import threading
import time
from typing import Any, Dict, List, Optional

# Force TCP for RTSP in OpenCV/FFmpeg so streams work reliably across Docker & NAT
os.environ.setdefault("OPENCV_FFMPEG_CAPTURE_OPTIONS", "rtsp_transport;tcp")

import cv2
import numpy as np

from app.dispatcher import Dispatcher
from app.schemas.stream import StreamStartRequest
from app.transport.mqtt_worker import publish_mqtt

logger = logging.getLogger(__name__)

DEFAULT_ACTIONS = {
    "face": "check_quality",
    "ocr": "extract_text",
    "spatial": "count_people",
    "parking": "occupancy",
}


class StreamWorker:
    """
    Reads an RTSP / video source in a background thread keeping only the latest frame
    (prevents buffer lag) and dispatches AI inference at the configured interval.
    """

    def __init__(
        self,
        req: StreamStartRequest,
        dispatcher: Dispatcher,
    ) -> None:
        self.stream_id = req.stream_id
        self.rtsp_url = req.rtsp_url
        self.webrtc_url = req.webrtc_url
        self.module = req.module
        self.action = req.action or DEFAULT_ACTIONS.get(req.module, "count_people")
        self.interval_sec = req.interval_sec
        self.mqtt_topic = req.mqtt_topic or f"ai/stream/results/{req.stream_id}"
        self.publish_visual = req.publish_visual
        self.options = dict(req.options)
        self.dispatcher = dispatcher

        self._stop_event = threading.Event()
        self._frame_lock = threading.Lock()
        self._latest_frame: Optional[np.ndarray] = None
        self._latest_jpeg: Optional[bytes] = None
        self._latest_result: Optional[Dict[str, Any]] = None
        self._last_error: Optional[str] = None
        self._connected = False
        self._frames_processed = 0
        self._last_processed_at: Optional[float] = None

        self._reader_thread: Optional[threading.Thread] = None
        self._task: Optional[asyncio.Task] = None
        self._ws_queues: set[asyncio.Queue] = set()

    def subscribe(self) -> asyncio.Queue:
        q: asyncio.Queue = asyncio.Queue(maxsize=4)
        self._ws_queues.add(q)
        return q

    def unsubscribe(self, q: asyncio.Queue) -> None:
        self._ws_queues.discard(q)

    def start(self) -> None:
        self._stop_event.clear()
        self._reader_thread = threading.Thread(
            target=self._read_loop,
            name=f"rtsp_{self.stream_id}",
            daemon=True,
        )
        self._reader_thread.start()
        self._task = asyncio.create_task(self._infer_loop())
        logger.info(
            "Started RTSP stream '%s' (%s.%s every %.2fs -> %s)",
            self.stream_id,
            self.module,
            self.action,
            self.interval_sec,
            self.mqtt_topic,
        )

    async def stop(self) -> None:
        self._stop_event.set()
        if self._task is not None:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
        if self._reader_thread is not None and self._reader_thread.is_alive():
            self._reader_thread.join(timeout=2.0)
        logger.info("Stopped RTSP stream '%s'", self.stream_id)

    def _read_loop(self) -> None:
        while not self._stop_event.is_set():
            cap = cv2.VideoCapture(self.rtsp_url, cv2.CAP_FFMPEG)
            if not cap.isOpened():
                cap = cv2.VideoCapture(self.rtsp_url)

            if not cap.isOpened():
                self._connected = False
                self._last_error = "FAILED_TO_OPEN_STREAM"
                logger.warning(
                    "Stream '%s' failed to open (%s). Retrying in 3s...",
                    self.stream_id,
                    self.rtsp_url,
                )
                self._stop_event.wait(3.0)
                continue

            cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
            self._connected = True
            self._last_error = None
            logger.info("Stream '%s' connected.", self.stream_id)

            try:
                while not self._stop_event.is_set():
                    ok, frame = cap.read()
                    if not ok or frame is None:
                        self._connected = False
                        self._last_error = "STREAM_READ_EOF_OR_DROP"
                        break
                    with self._frame_lock:
                        self._latest_frame = frame
                    # Small sleep prevents 100% CPU spin on fast local files
                    time.sleep(0.01)
            finally:
                cap.release()

            if not self._stop_event.is_set():
                self._stop_event.wait(3.0)

    async def _infer_loop(self) -> None:
        while not self._stop_event.is_set():
            t0 = time.perf_counter()
            frame: Optional[np.ndarray] = None
            with self._frame_lock:
                if self._latest_frame is not None:
                    frame = self._latest_frame.copy()

            if frame is not None:
                task_id = f"{self.stream_id}-{int(time.time() * 1000)}"
                resp = await self.dispatcher.dispatch_frame(
                    task_id=task_id,
                    module=self.module,
                    action=self.action,
                    img1=frame,
                    options=self.options,
                )

                # Cache JPEG preview (annotated if available, else raw frame)
                preview_bytes = self._extract_preview_bytes(resp.data, frame)
                if preview_bytes:
                    self._latest_jpeg = preview_bytes

                payload = resp.model_dump()
                payload["streamId"] = self.stream_id
                payload["stream_id"] = self.stream_id
                payload["frameSize"] = [int(frame.shape[1]), int(frame.shape[0])]
                payload["timestamp"] = time.time()

                # Optionally strip heavy base64 images before publishing to MQTT
                mqtt_payload = dict(payload)
                if not self.publish_visual and isinstance(mqtt_payload.get("data"), dict):
                    clean_data = dict(mqtt_payload["data"])
                    clean_data.pop("annotatedImage", None)
                    clean_data.pop("annotated_image", None)
                    clean_data.pop("croppedFace", None)
                    clean_data.pop("cropped_face", None)
                    mqtt_payload["data"] = clean_data

                self._latest_result = mqtt_payload
                self._frames_processed += 1
                self._last_processed_at = payload["timestamp"]
                if not resp.success:
                    self._last_error = resp.error

                # Push immediately to WebSocket overlay subscribers
                for q in list(self._ws_queues):
                    if q.full():
                        try:
                            q.get_nowait()
                        except asyncio.QueueEmpty:
                            pass
                    try:
                        q.put_nowait(mqtt_payload)
                    except asyncio.QueueFull:
                        pass

                await publish_mqtt(self.mqtt_topic, mqtt_payload)

            elapsed = time.perf_counter() - t0
            sleep_for = max(0.05, self.interval_sec - elapsed)
            await asyncio.sleep(sleep_for)

    @staticmethod
    def _extract_preview_bytes(data: Any, raw_frame: np.ndarray) -> Optional[bytes]:
        if isinstance(data, dict):
            b64_uri = data.get("annotatedImage") or data.get("annotated_image")
            if isinstance(b64_uri, str) and "," in b64_uri:
                try:
                    return base64.b64decode(b64_uri.split(",", 1)[1])
                except Exception:
                    pass
        ok, buf = cv2.imencode(".jpg", raw_frame, [int(cv2.IMWRITE_JPEG_QUALITY), 85])
        return bytes(buf) if ok else None

    def get_preview_jpeg(self, include_placeholder: bool = False) -> Optional[bytes]:
        if self._latest_jpeg is not None:
            return self._latest_jpeg
        with self._frame_lock:
            frame = self._latest_frame.copy() if self._latest_frame is not None else None
        if frame is not None:
            ok, buf = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), 85])
            return bytes(buf) if ok else None
        if not include_placeholder:
            return None
        blank = np.full((360, 640, 3), 24, dtype=np.uint8)
        msg = f"Waiting for stream '{self.stream_id}'..."
        if self._last_error:
            msg = f"{self.stream_id}: {self._last_error}"
        cv2.putText(
            blank, msg, (32, 185), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (200, 210, 225), 1, cv2.LINE_AA
        )
        ok, buf = cv2.imencode(".jpg", blank, [int(cv2.IMWRITE_JPEG_QUALITY), 80])
        return bytes(buf) if ok else None

    def status(self) -> Dict[str, Any]:
        return {
            "streamId": self.stream_id,
            "rtspUrl": self.rtsp_url,
            "webrtcUrl": self.webrtc_url,
            "module": self.module,
            "action": self.action,
            "intervalSec": self.interval_sec,
            "mqttTopic": self.mqtt_topic,
            "connected": self._connected,
            "framesProcessed": self._frames_processed,
            "lastProcessedAt": self._last_processed_at,
            "lastError": self._last_error,
            "latestResult": self._latest_result,
        }


class StreamManager:
    """Manages active RTSP / video stream workers and one-shot RTSP snapshots."""

    def __init__(self, dispatcher: Dispatcher) -> None:
        self.dispatcher = dispatcher
        self._streams: Dict[str, StreamWorker] = {}

    async def start_stream(self, req: StreamStartRequest) -> Dict[str, Any]:
        if req.stream_id in self._streams:
            await self._streams[req.stream_id].stop()
        worker = StreamWorker(req, self.dispatcher)
        self._streams[req.stream_id] = worker
        worker.start()
        return worker.status()

    async def stop_stream(self, stream_id: str) -> bool:
        worker = self._streams.pop(stream_id, None)
        if worker is None:
            return False
        await worker.stop()
        return True

    def list_streams(self) -> List[Dict[str, Any]]:
        return [w.status() for w in self._streams.values()]

    def get_stream(self, stream_id: str) -> Optional[StreamWorker]:
        return self._streams.get(stream_id)

    async def shutdown_all(self) -> None:
        for sid in list(self._streams.keys()):
            await self.stop_stream(sid)

    async def grab_snapshot(self, rtsp_url: str) -> str:
        """Grab a single frame from an RTSP / video URL and return it as a JPEG data URI."""
        loop = asyncio.get_running_loop()

        def _grab() -> str:
            cap = cv2.VideoCapture(rtsp_url, cv2.CAP_FFMPEG)
            if not cap.isOpened():
                cap = cv2.VideoCapture(rtsp_url)
            if not cap.isOpened():
                raise RuntimeError(f"FAILED_TO_OPEN_STREAM: {rtsp_url}")
            try:
                cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
                frame = None
                for _ in range(5):
                    ok, f = cap.read()
                    if ok and f is not None:
                        frame = f
                        break
                if frame is None:
                    raise RuntimeError("FAILED_TO_READ_FRAME_FROM_STREAM")
                ok, buf = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), 92])
                if not ok:
                    raise RuntimeError("FAILED_TO_ENCODE_SNAPSHOT")
                return "data:image/jpeg;base64," + base64.b64encode(buf).decode("utf-8")
            finally:
                cap.release()

        return await loop.run_in_executor(self.dispatcher.executor, _grab)
