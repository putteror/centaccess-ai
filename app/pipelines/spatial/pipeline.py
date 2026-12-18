import base64
import logging
import os
import threading
from typing import Any, Dict, List, Optional, Tuple, Set
import cv2
import numpy as np
import onnxruntime as ort

from app.config import settings
from app.pipelines.base import BasePipeline

logger = logging.getLogger(__name__)

COCO_CLASSES: Dict[int, str] = {
    0: "person",
    1: "bicycle",
    2: "car",
    3: "motorcycle",
    4: "airplane",
    5: "bus",
    6: "train",
    7: "truck",
    8: "boat",
}

VEHICLE_CLASS_IDS: Set[int] = {1, 2, 3, 5, 7}

CLASS_COLORS: Dict[str, Tuple[int, int, int]] = {
    "person": (255, 80, 0),       # Vibrant Blue
    "car": (46, 204, 113),        # Emerald Green
    "motorcycle": (255, 165, 0),  # Amber
    "bus": (241, 196, 15),        # Gold / Yellow
    "truck": (155, 89, 182),      # Purple
    "bicycle": (52, 152, 219),    # Sky Blue
}


class SpatialPipeline(BasePipeline):
    """
    Commercial-Safe Spatial AI Pipeline powered by YOLOv10n (Apache 2.0)
    running via ONNX Runtime for Snapshot-based People, Vehicle & Object Counting.
    """

    def __init__(self, model_path: Optional[str] = None) -> None:
        self.model_path = model_path or settings.SPATIAL_MODEL_PATH
        self._lock = threading.Lock()
        self._ready = False
        self.session = None
        self.input_name = "images"
        self._load_model()

    @property
    def name(self) -> str:
        return "spatial"

    def is_ready(self) -> bool:
        return self._ready

    def _load_model(self) -> None:
        if not os.path.exists(self.model_path):
            logger.warning(
                "Spatial model weights not found at %s. Spatial module will be offline until weights are downloaded.",
                self.model_path,
            )
            self._ready = False
            return

        try:
            logger.info("Loading Spatial AI Model (YOLOv10n) via ONNX Runtime from %s...", self.model_path)
            opts = ort.SessionOptions()
            opts.intra_op_num_threads = 2
            opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
            self.session = ort.InferenceSession(
                self.model_path,
                sess_options=opts,
                providers=["CPUExecutionProvider"],
            )
            self.input_name = self.session.get_inputs()[0].name
            self._ready = True
            logger.info("Spatial AI Model successfully loaded via ONNX Runtime and ready.")
        except Exception as exc:
            logger.exception("Failed to load Spatial model from %s: %s", self.model_path, exc)
            self._ready = False

    def count_objects(
        self,
        img: np.ndarray,
        confidence_threshold: float = 0.40,
        target_class: str = "person",
        roi_polygon: Optional[List[List[float]]] = None,
        roi_mode: str = "feet",
        draw_visual: bool = True,
    ) -> Dict[str, Any]:
        """
        Unified counting of people, vehicles, or specific objects in a single snapshot frame.
        target_class options: 'person', 'vehicle', 'car', 'motorcycle', 'truck', 'bus', 'all'.
        """
        if not self._ready or self.session is None:
            raise RuntimeError("SPATIAL_MODEL_NOT_READY: Spatial weights missing or failed to initialize.")

        if img is None or img.size == 0:
            raise ValueError("INVALID_IMAGE: Image array is empty.")

        orig_h, orig_w = img.shape[:2]

        # 1. Resolve Target Classes filter
        target = (target_class or "person").strip().lower()
        if target in ("person", "people"):
            allowed_ids = {0}
        elif target in ("vehicle", "vehicles"):
            allowed_ids = VEHICLE_CLASS_IDS
        elif target in ("car", "cars"):
            allowed_ids = {2}
        elif target in ("motorcycle", "motorcycles", "moto"):
            allowed_ids = {3}
        elif target in ("bus", "buses"):
            allowed_ids = {5}
        elif target in ("truck", "trucks"):
            allowed_ids = {7}
        elif target == "all":
            allowed_ids = set(COCO_CLASSES.keys())
        else:
            allowed_ids = {k for k, v in COCO_CLASSES.items() if v == target}
            if not allowed_ids:
                allowed_ids = {0}

        # 2. Letterbox resize to 640x640 maintaining aspect ratio
        input_size = 640
        scale = min(input_size / orig_w, input_size / orig_h)
        nw, nh = int(round(orig_w * scale)), int(round(orig_h * scale))
        resized = cv2.resize(img, (nw, nh), interpolation=cv2.INTER_LINEAR)

        pad_x = (input_size - nw) // 2
        pad_y = (input_size - nh) // 2

        canvas = np.full((input_size, input_size, 3), 114, dtype=np.uint8)
        canvas[pad_y:pad_y + nh, pad_x:pad_x + nw] = resized

        # 3. Model inference via ONNX Runtime
        rgb = cv2.cvtColor(canvas, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
        blob = np.transpose(rgb, (2, 0, 1))[np.newaxis, ...]

        with self._lock:
            outputs = self.session.run(None, {self.input_name: blob})[0]

        # Output shape is (1, 300, 6) -> [x1, y1, x2, y2, confidence, class_id]
        if len(outputs.shape) == 3:
            detections_raw = outputs[0]
        else:
            detections_raw = outputs

        # 4. Setup ROI contour if provided
        roi_contour = None
        has_roi = False
        if roi_polygon and len(roi_polygon) >= 3:
            try:
                roi_contour = np.array(roi_polygon, dtype=np.int32).reshape((-1, 1, 2))
                has_roi = True
            except Exception as e:
                logger.warning("Invalid roi_polygon format: %s", e)
                has_roi = False

        total_count = 0
        in_roi_count = 0
        class_counts: Dict[str, int] = {}
        parsed_detections: List[Dict[str, Any]] = []

        for row in detections_raw:
            score = float(row[4])
            if score < confidence_threshold:
                continue

            cls_id = int(row[5])
            if cls_id not in allowed_ids:
                continue

            cls_name = COCO_CLASSES.get(cls_id, f"obj_{cls_id}")

            # Rescale coordinates back to original image dimensions
            x1 = max(0.0, min(float(orig_w), (float(row[0]) - pad_x) / scale))
            y1 = max(0.0, min(float(orig_h), (float(row[1]) - pad_y) / scale))
            x2 = max(0.0, min(float(orig_w), (float(row[2]) - pad_x) / scale))
            y2 = max(0.0, min(float(orig_h), (float(row[3]) - pad_y) / scale))

            bw = max(0.0, x2 - x1)
            bh = max(0.0, y2 - y1)

            if bw < 4 or bh < 8:
                continue

            # Test ROI containment
            in_roi = True
            if has_roi and roi_contour is not None:
                if roi_mode in ("feet", "bottom"):
                    test_pt = ((x1 + x2) / 2.0, y2)
                else:
                    test_pt = ((x1 + x2) / 2.0, (y1 + y2) / 2.0)
                in_roi = bool(cv2.pointPolygonTest(roi_contour, test_pt, False) >= 0)

            total_count += 1
            if in_roi:
                in_roi_count += 1

            class_counts[cls_name] = class_counts.get(cls_name, 0) + 1

            parsed_detections.append({
                "bbox": [round(x1, 1), round(y1, 1), round(bw, 1), round(bh, 1)],
                "confidence": round(score, 4),
                "classId": cls_id,
                "class_id": cls_id,
                "className": cls_name,
                "class_name": cls_name,
                "inRoi": in_roi,
                "in_roi": in_roi,
            })

        # If no ROI specified, inRoiCount equals totalCount
        if not has_roi:
            in_roi_count = total_count

        annotated_image = None
        if draw_visual:
            annotated_image = self._render_visual(
                img,
                parsed_detections,
                roi_contour,
                has_roi,
                total_count,
                in_roi_count,
                class_counts,
            )

        return {
            "totalCount": total_count,
            "total_count": total_count,
            "inRoiCount": in_roi_count,
            "in_roi_count": in_roi_count,
            "classCounts": class_counts,
            "class_counts": class_counts,
            "hasRoi": has_roi,
            "has_roi": has_roi,
            "targetClass": target,
            "target_class": target,
            "detections": parsed_detections,
            "annotatedImage": annotated_image,
            "annotated_image": annotated_image,
            "model": "yolov10n",
        }

    # Backward compatible alias methods
    def count_people(self, img: np.ndarray, **kwargs) -> Dict[str, Any]:
        kwargs.setdefault("target_class", "person")
        return self.count_objects(img, **kwargs)

    def count_vehicles(self, img: np.ndarray, **kwargs) -> Dict[str, Any]:
        kwargs.setdefault("target_class", "vehicle")
        return self.count_objects(img, **kwargs)

    def _render_visual(
        self,
        img: np.ndarray,
        detections: List[Dict[str, Any]],
        roi_contour: Optional[np.ndarray],
        has_roi: bool,
        total_count: int,
        in_roi_count: int,
        class_counts: Dict[str, int],
    ) -> Optional[str]:
        """
        Render a clean, high-visibility visual overlay with multi-class styling and ROI zone.
        """
        vis = img.copy()
        h, w = vis.shape[:2]

        # 1. Draw Translucent ROI Zone
        if has_roi and roi_contour is not None:
            overlay = vis.copy()
            cv2.fillPoly(overlay, [roi_contour], (255, 120, 0))  # BGR
            cv2.addWeighted(overlay, 0.25, vis, 0.75, 0, vis)
            cv2.polylines(vis, [roi_contour], True, (255, 80, 0), 2, cv2.LINE_AA)

        # 2. Draw Multi-Class Bounding Boxes
        for det in detections:
            bbox = det["bbox"]
            in_roi = det["inRoi"]
            cls_name = det["className"]
            x, y, bw, bh = int(bbox[0]), int(bbox[1]), int(bbox[2]), int(bbox[3])
            conf = det["confidence"]

            base_color = CLASS_COLORS.get(cls_name, (255, 80, 0))
            color = base_color if (in_roi or not has_roi) else (140, 140, 140)

            # Box outline
            cv2.rectangle(vis, (x, y), (x + bw, y + bh), color, 2, cv2.LINE_AA)

            # Bottom anchor point dot
            foot_x, foot_y = int(x + bw / 2), int(y + bh)
            cv2.circle(vis, (foot_x, foot_y), 4, color, -1, cv2.LINE_AA)

            # Tag label
            label = f"{cls_name.capitalize()} {int(conf * 100)}%"
            (tw, th), baseline = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.45, 1)
            cv2.rectangle(vis, (x, max(0, y - th - 6)), (x + tw + 6, max(0, y)), color, -1)
            cv2.putText(
                vis,
                label,
                (x + 3, max(th + 2, y - 3)),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.45,
                (255, 255, 255),
                1,
                cv2.LINE_AA,
            )

        # 3. Top HUD Banner
        hud_h = 38
        hud_bg = vis[0:hud_h, 0:w].copy()
        cv2.rectangle(hud_bg, (0, 0), (w, hud_h), (15, 23, 42), -1)  # Dark slate
        cv2.addWeighted(hud_bg, 0.85, vis[0:hud_h, 0:w], 0.15, 0, vis[0:hud_h, 0:w])

        # Compose breakdown text
        breakdown_parts = [f"{k.capitalize()}: {v}" for k, v in class_counts.items()]
        breakdown_str = f" ({', '.join(breakdown_parts)})" if len(breakdown_parts) > 1 else ""

        hud_text = f"Total: {total_count}{breakdown_str}" + (f" | In Zone: {in_roi_count}" if has_roi else "")
        cv2.putText(
            vis,
            hud_text,
            (16, 25),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.55,
            (255, 255, 255),
            1,
            cv2.LINE_AA,
        )

        success, buf = cv2.imencode(".jpg", vis, [int(cv2.IMWRITE_JPEG_QUALITY), 90])
        if success:
            return "data:image/jpeg;base64," + base64.b64encode(buf).decode("utf-8")
        return None
