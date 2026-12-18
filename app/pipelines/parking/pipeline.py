import base64
import logging
from typing import Any, Dict, List, Optional

import cv2
import numpy as np

from app.pipelines.base import BasePipeline
from app.pipelines.spatial import SpatialPipeline

logger = logging.getLogger(__name__)

COLOR_FREE = (80, 200, 60)      # BGR green
COLOR_OCCUPIED = (60, 60, 230)  # BGR red


class ParkingPipeline(BasePipeline):
    """
    Parking slot occupancy built on top of SpatialPipeline (vehicle detection).

    Stateless: the slot polygons are supplied with every request, so any worker
    (e.g. behind MQTT $share) can process any camera without local config.
    """

    def __init__(self, spatial: SpatialPipeline) -> None:
        self.spatial = spatial

    @property
    def name(self) -> str:
        return "parking"

    def is_ready(self) -> bool:
        return self.spatial.is_ready()

    @staticmethod
    def _parse_slots(
        slots: List[Dict[str, Any]], width: int, height: int, normalized: bool
    ) -> List[Dict[str, Any]]:
        parsed: List[Dict[str, Any]] = []
        for idx, slot in enumerate(slots or []):
            poly = slot.get("polygon") or slot.get("points")
            if not poly or len(poly) < 3:
                raise ValueError(f"INVALID_SLOT_POLYGON: slot index {idx} needs >= 3 points")
            pts = np.array(poly, dtype=np.float32).reshape((-1, 2))
            if normalized:
                pts[:, 0] *= width
                pts[:, 1] *= height
            pts_i = np.round(pts).astype(np.int32)
            parsed.append(
                {
                    "id": str(slot.get("id", idx + 1)),
                    "name": slot.get("name"),
                    "contour": pts_i,
                    "area": float(cv2.contourArea(pts_i)),
                }
            )
        return parsed

    @staticmethod
    def _overlap_ratio(slot: Dict[str, Any], bbox: List[float], shape: tuple) -> float:
        """Fraction of the slot area covered by the vehicle bbox [x, y, w, h]."""
        if slot["area"] <= 0:
            return 0.0
        h, w = shape[:2]
        x, y, bw, bh = bbox
        contour = slot["contour"]
        sx, sy, sw, sh = cv2.boundingRect(contour)
        # Quick reject: bounding rects do not intersect
        if x > sx + sw or x + bw < sx or y > sy + sh or y + bh < sy:
            return 0.0
        slot_mask = np.zeros((sh, sw), dtype=np.uint8)
        cv2.fillPoly(slot_mask, [contour - np.array([sx, sy], dtype=np.int32)], 255)
        box_mask = np.zeros((sh, sw), dtype=np.uint8)
        x1 = int(round(x - sx))
        y1 = int(round(y - sy))
        x2 = int(round(x + bw - sx))
        y2 = int(round(y + bh - sy))
        cv2.rectangle(box_mask, (x1, y1), (x2, y2), 255, -1)
        inter = int(cv2.countNonZero(cv2.bitwise_and(slot_mask, box_mask)))
        return inter / max(1.0, float(cv2.countNonZero(slot_mask)))

    def check_occupancy(
        self,
        img: np.ndarray,
        slots: List[Dict[str, Any]],
        normalized: bool = False,
        confidence_threshold: float = 0.40,
        overlap_threshold: float = 0.30,
        draw_visual: bool = True,
    ) -> Dict[str, Any]:
        if img is None or img.size == 0:
            raise ValueError("INVALID_IMAGE: Image array is empty.")
        if not slots:
            raise ValueError("MISSING_SLOTS: 'slots' must contain at least one slot polygon")

        h, w = img.shape[:2]
        parsed = self._parse_slots(slots, w, h, normalized)

        det_result = self.spatial.count_objects(
            img,
            confidence_threshold=confidence_threshold,
            target_class="vehicle",
            draw_visual=False,
        )
        detections = det_result["detections"]

        # Each vehicle is assigned to its best-overlapping slot only,
        # so a car straddling two slots is not counted twice.
        best_for_slot: Dict[int, Dict[str, Any]] = {}
        for det in detections:
            scores = [self._overlap_ratio(s, det["bbox"], img.shape) for s in parsed]
            if not scores:
                continue
            best_idx = int(np.argmax(scores))
            best = scores[best_idx]
            if best < overlap_threshold:
                continue
            cur = best_for_slot.get(best_idx)
            if cur is None or best > cur["overlap"]:
                best_for_slot[best_idx] = {"overlap": best, "det": det}

        slot_results: List[Dict[str, Any]] = []
        for idx, s in enumerate(parsed):
            match = best_for_slot.get(idx)
            occupied = match is not None
            det = match["det"] if match else None
            res = {
                "id": s["id"],
                "name": s["name"],
                "occupied": occupied,
                "overlap": round(match["overlap"], 3) if match else 0.0,
                "confidence": det["confidence"] if det else None,
                "vehicleClass": det["className"] if det else None,
                "vehicle_class": det["className"] if det else None,
            }
            slot_results.append(res)

        occupied_count = sum(1 for r in slot_results if r["occupied"])
        total = len(slot_results)
        free = total - occupied_count

        annotated = None
        if draw_visual:
            annotated = self._render(img, parsed, slot_results, detections, total, free)

        return {
            "total": total,
            "occupied": occupied_count,
            "free": free,
            "slots": slot_results,
            "vehiclesDetected": len(detections),
            "vehicles_detected": len(detections),
            "annotatedImage": annotated,
            "annotated_image": annotated,
            "model": det_result.get("model", "yolov10n"),
        }

    def _render(
        self,
        img: np.ndarray,
        parsed: List[Dict[str, Any]],
        results: List[Dict[str, Any]],
        detections: List[Dict[str, Any]],
        total: int,
        free: int,
    ) -> Optional[str]:
        vis = img.copy()
        h, w = vis.shape[:2]

        overlay = vis.copy()
        for s, r in zip(parsed, results):
            color = COLOR_OCCUPIED if r["occupied"] else COLOR_FREE
            cv2.fillPoly(overlay, [s["contour"]], color)
        cv2.addWeighted(overlay, 0.30, vis, 0.70, 0, vis)

        for s, r in zip(parsed, results):
            color = COLOR_OCCUPIED if r["occupied"] else COLOR_FREE
            cv2.polylines(vis, [s["contour"]], True, color, 2, cv2.LINE_AA)
            cx, cy = s["contour"].mean(axis=0).astype(int)
            label = str(r["name"] or r["id"])
            (tw, th), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.5, 1)
            cv2.putText(
                vis, label, (int(cx - tw / 2), int(cy + th / 2)),
                cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 1, cv2.LINE_AA,
            )

        for det in detections:
            x, y, bw, bh = [int(v) for v in det["bbox"]]
            cv2.rectangle(vis, (x, y), (x + bw, y + bh), (255, 255, 255), 1, cv2.LINE_AA)

        hud_h = 38
        bar = vis[0:hud_h, 0:w].copy()
        cv2.rectangle(bar, (0, 0), (w, hud_h), (15, 23, 42), -1)
        cv2.addWeighted(bar, 0.85, vis[0:hud_h, 0:w], 0.15, 0, vis[0:hud_h, 0:w])
        cv2.putText(
            vis, f"Free: {free} / {total}  |  Occupied: {total - free}",
            (16, 25), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (255, 255, 255), 1, cv2.LINE_AA,
        )

        ok, buf = cv2.imencode(".jpg", vis, [int(cv2.IMWRITE_JPEG_QUALITY), 90])
        if ok:
            return "data:image/jpeg;base64," + base64.b64encode(buf).decode("utf-8")
        return None
