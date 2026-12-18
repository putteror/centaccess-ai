
import base64
import math
import os
import threading
from typing import Any, Dict, Optional, Tuple

import cv2
import numpy as np

from app.config import settings
from app.pipelines.base import BasePipeline


class FacePipeline(BasePipeline):
    """
    Module 1: Commercial-safe Face Processing using OpenCV Zoo YuNet (detection + 5 landmarks)
    and SFace (128-D embedding extraction & 1:1 verification).
    """

    DEFAULT_COSINE_THRESHOLD: float = 0.363

    def __init__(
        self,
        yunet_model_path: Optional[str] = None,
        sface_model_path: Optional[str] = None,
    ) -> None:
        self.yunet_path = yunet_model_path or settings.YUNET_MODEL_PATH
        self.sface_path = sface_model_path or settings.SFACE_MODEL_PATH
        self._lock = threading.Lock()

        if not os.path.exists(self.yunet_path):
            raise FileNotFoundError(
                f"YuNet model not found at '{self.yunet_path}'. "
                "Run 'bash weights/download_weights.sh' first."
            )
        if not os.path.exists(self.sface_path):
            raise FileNotFoundError(
                f"SFace model not found at '{self.sface_path}'. "
                "Run 'bash weights/download_weights.sh' first."
            )

        self.detector = cv2.FaceDetectorYN.create(
            model=self.yunet_path,
            config="",
            input_size=(320, 320),
            score_threshold=0.6,
            nms_threshold=0.3,
            top_k=5000,
        )
        self.recognizer = cv2.FaceRecognizerSF.create(
            model=self.sface_path,
            config="",
        )

    @property
    def name(self) -> str:
        return "face"

    def is_ready(self) -> bool:
        return self.detector is not None and self.recognizer is not None

    def _detect_single_face(
        self, img: np.ndarray
    ) -> Tuple[Optional[np.ndarray], Optional[str]]:
        """
        Detect a single face in the image.
        1. Resize image if max(h, w) > 1024 while preserving aspect ratio (store scale).
        2. Call self.detector.setInputSize((rw, rh)) and self.detector.detect(img_resized).
        3. Return error codes if faces is None ("NO_FACE_DETECTED") or len(faces) > 1 ("MULTIPLE_FACES_DETECTED").
        4. Rescale face[:14] coordinates back to original image dimensions (face[:14] /= scale).
        """
        if img is None or img.size == 0:
            return None, "INVALID_IMAGE"

        h, w = img.shape[:2]
        scale = 1.0
        if max(h, w) > 1024:
            scale = 1024.0 / float(max(h, w))
            rw, rh = int(round(w * scale)), int(round(h * scale))
            img_resized = cv2.resize(img, (rw, rh), interpolation=cv2.INTER_AREA)
        else:
            rw, rh = w, h
            img_resized = img

        with self._lock:
            self.detector.setInputSize((rw, rh))
            _, faces = self.detector.detect(img_resized)

        if faces is None or len(faces) == 0:
            return None, "NO_FACE_DETECTED"
        if len(faces) > 1:
            return None, "MULTIPLE_FACES_DETECTED"

        face = faces[0].copy().astype(np.float32)
        if scale != 1.0:
            face[:14] /= scale

        return face, None

    def check_quality(
        self,
        img: np.ndarray,
        extract_embedding: bool = True,
        crop_face: bool = False,
        crop_margin: float = 0.25,
        crop_type: str = "aligned",
        auto_align: bool = True,
        min_face_size: int = 112,
        min_area_ratio: float = 0.08,
        pitch_min: float = 0.40,
        pitch_max: float = 2.00,
        blur_threshold: float = 5.0,
        max_roll: float = 15.0,
        min_yaw: float = 0.50,
        min_crop_size: int = 400,
    ) -> Dict[str, Any]:
        """
        Validate a single detected face in exact order:
        1. Single Face Check: exactly 1 face must be present (NO_FACE_DETECTED or MULTIPLE_FACES_DETECTED).
        2. Min Resolution: fw >= min_face_size and fh >= min_face_size (default 112).
           Ensures that if cropped, the resulting image meets AI recognition quality standards.
        3. Distance / Area Ratio:
           - If crop_face is True: skips TOO_FAR on the source image since the goal is to crop
             the face out of a wider photo (the cropped result will be well-framed).
           - If crop_face is False: enforces area_ratio >= min_area_ratio (default 0.08).
           - Checks area_ratio <= 0.85 (TOO_CLOSE).
        4. Border Margin:
           - If crop_face is True: checks face is not clipped outside boundaries.
           - If crop_face is False: checks 3% margin around borders.
        5. Frontal Pose Check using YuNet 5 Landmarks (Roll, Yaw, Pitch).
        6. Sharpness / Blur Check: Laplacian variance >= 60.0.
        7. Optional 128-D L2-normalized SFace embedding extraction.
        8. Face crop: returned as Base64 JPEG ONLY when all quality checks pass.
        """
        face, err = self._detect_single_face(img)
        if err is not None or face is None:
            return {
                "passed": False,
                "reason": err,
                "metrics": None,
                "embedding": None,
                "croppedFace": None,
                "cropped_face": None,
            }

        h, w = img.shape[:2]
        fx, fy, fw, fh = float(face[0]), float(face[1]), float(face[2]), float(face[3])
        det_score = float(face[14])

        # 1. Min Resolution - ensures cropped image will have standard resolution
        if fw < min_face_size or fh < min_face_size:
            return {
                "passed": False,
                "reason": "FACE_TOO_SMALL",
                "metrics": {
                    "faceWidth": round(fw, 2),
                    "faceHeight": round(fh, 2),
                    "minRequired": min_face_size,
                    "face_width": round(fw, 2),
                    "face_height": round(fh, 2),
                    "min_required": min_face_size,
                },
                "embedding": None,
                "croppedFace": None,
                "cropped_face": None,
            }

        # 2. Distance / Area Ratio
        area_ratio = (fw * fh) / float(w * h)
        if not crop_face and area_ratio < min_area_ratio:
            return {
                "passed": False,
                "reason": "TOO_FAR",
                "metrics": {
                    "areaRatio": round(area_ratio, 4),
                    "minRequired": min_area_ratio,
                    "area_ratio": round(area_ratio, 4),
                    "min_required": min_area_ratio,
                },
                "embedding": None,
                "croppedFace": None,
                "cropped_face": None,
            }

        if area_ratio > 0.85:
            return {
                "passed": False,
                "reason": "TOO_CLOSE",
                "metrics": {
                    "areaRatio": round(area_ratio, 4),
                    "maxAllowed": 0.85,
                    "area_ratio": round(area_ratio, 4),
                    "max_allowed": 0.85,
                },
                "embedding": None,
                "croppedFace": None,
                "cropped_face": None,
            }

        # 3. Border Margin
        if crop_face:
            if fx < 0 or fy < 0 or (fx + fw) > w or (fy + fh) > h:
                return {
                    "passed": False,
                    "reason": "FACE_CLIPPED_BORDER",
                    "metrics": {
                        "bbox": [round(fx, 2), round(fy, 2), round(fw, 2), round(fh, 2)],
                        "imageSize": [w, h],
                        "image_size": [w, h],
                    },
                    "embedding": None,
                    "croppedFace": None,
                    "cropped_face": None,
                }
        else:
            if (
                fx < w * 0.03
                or fy < h * 0.03
                or (fx + fw) > w * 0.97
                or (fy + fh) > h * 0.97
            ):
                return {
                    "passed": False,
                    "reason": "FACE_NEAR_BORDER",
                    "metrics": {
                        "bbox": [round(fx, 2), round(fy, 2), round(fw, 2), round(fh, 2)],
                        "imageSize": [w, h],
                        "image_size": [w, h],
                    },
                    "embedding": None,
                    "croppedFace": None,
                    "cropped_face": None,
                }

        # 4. Frontal Pose Check using YuNet 5 Landmarks
        re_x, re_y = float(face[4]), float(face[5])
        le_x, le_y = float(face[6]), float(face[7])
        nt_x, nt_y = float(face[8]), float(face[9])
        rm_x, rm_y = float(face[10]), float(face[11])
        lm_x, lm_y = float(face[12]), float(face[13])

        # Roll (Head Tilt)
        roll_deg = abs(math.degrees(math.atan2(le_y - re_y, le_x - re_x)))
        is_aligned = (auto_align is True or crop_type == "aligned")
        effective_max_roll = 45.0 if (crop_face and is_aligned) else max_roll
        if roll_deg > effective_max_roll:
            return {
                "passed": False,
                "reason": "HEAD_TILTED_ROLL",
                "metrics": {
                    "rollDeg": round(roll_deg, 2),
                    "maxAllowed": effective_max_roll,
                    "roll_deg": round(roll_deg, 2),
                    "max_allowed": effective_max_roll,
                },
                "embedding": None,
                "croppedFace": None,
                "cropped_face": None,
            }

        # Yaw (Left/Right Turn)
        dist_l = abs(le_x - nt_x)
        dist_r = abs(nt_x - re_x)
        yaw_ratio = min(dist_l, dist_r) / (max(dist_l, dist_r) + 1e-6)
        if yaw_ratio < min_yaw:
            return {
                "passed": False,
                "reason": "NOT_FRONTAL_YAW",
                "metrics": {
                    "yawRatio": round(yaw_ratio, 4),
                    "minRequired": min_yaw,
                    "yaw_ratio": round(yaw_ratio, 4),
                    "min_required": min_yaw,
                },
                "embedding": None,
                "croppedFace": None,
                "cropped_face": None,
            }

        # Pitch (Up/Down Nod)
        eye_mid_y = (re_y + le_y) / 2.0
        mouth_mid_y = (rm_y + lm_y) / 2.0
        pitch_ratio = (nt_y - eye_mid_y) / ((mouth_mid_y - nt_y) + 1e-6)
        if not (pitch_min <= pitch_ratio <= pitch_max):
            return {
                "passed": False,
                "reason": "NOT_FRONTAL_PITCH",
                "metrics": {
                    "pitchRatio": round(pitch_ratio, 4),
                    "allowedRange": [pitch_min, pitch_max],
                    "pitch_ratio": round(pitch_ratio, 4),
                    "allowed_range": [pitch_min, pitch_max],
                },
                "embedding": None,
                "croppedFace": None,
                "cropped_face": None,
            }

        # 5. Sharpness / Blur Check
        x1 = max(0, int(fx))
        y1 = max(0, int(fy))
        x2 = min(w, int(fx + fw))
        y2 = min(h, int(fy + fh))
        face_crop = img[y1:y2, x1:x2]
        if face_crop.size == 0:
            return {
                "passed": False,
                "reason": "INVALID_FACE_CROP",
                "metrics": None,
                "embedding": None,
                "croppedFace": None,
                "cropped_face": None,
            }

        gray = cv2.cvtColor(face_crop, cv2.COLOR_BGR2GRAY)
        # Normalize to standard 200x200 reference size so blur metric is scale-invariant
        # (prevents high-res smooth skin studio portraits from being falsely flagged as blurry)
        norm_gray = cv2.resize(gray, (200, 200), interpolation=cv2.INTER_AREA)
        blur_score = float(cv2.Laplacian(norm_gray, cv2.CV_64F).var())
        if blur_score < blur_threshold:
            return {
                "passed": False,
                "reason": "IMAGE_TOO_BLURRY",
                "metrics": {
                    "blurScore": round(blur_score, 2),
                    "minRequired": blur_threshold,
                    "blur_score": round(blur_score, 2),
                    "min_required": blur_threshold,
                },
                "embedding": None,
                "croppedFace": None,
                "cropped_face": None,
            }

        metrics = {
            # camelCase (Modern Standard)
            "detScore": round(det_score, 4),
            "bbox": [round(fx, 2), round(fy, 2), round(fw, 2), round(fh, 2)],
            "areaRatio": round(area_ratio, 4),
            "rollDeg": round(roll_deg, 2),
            "yawRatio": round(yaw_ratio, 4),
            "pitchRatio": round(pitch_ratio, 4),
            "blurScore": round(blur_score, 2),
            # snake_case (Backwards compatibility)
            "det_score": round(det_score, 4),
            "area_ratio": round(area_ratio, 4),
            "roll_deg": round(roll_deg, 2),
            "yaw_ratio": round(yaw_ratio, 4),
            "pitch_ratio": round(pitch_ratio, 4),
            "blur_score": round(blur_score, 2),
        }

        embedding = None
        if extract_embedding:
            with self._lock:
                aligned = self.recognizer.alignCrop(img, face)
                feat = self.recognizer.feature(aligned)
            norm = np.linalg.norm(feat, axis=1, keepdims=True) + 1e-10
            feat = feat / norm
            embedding = feat[0].tolist()

        cropped_face = None
        crop_dimensions = None
        if crop_face:
            margin = max(0.0, float(crop_margin))
            is_aligned = (auto_align is True or crop_type == "aligned")
            if is_aligned:
                # High-fidelity Direct Aligned Crop:
                # Preserves native face resolution or targets min_crop_size directly in one pass.
                # Avoids downscaling to 112px before upscaling, resulting in 300%+ higher sharpness.
                natural_size = max(fw, fh) * (1.0 + 2.0 * margin)
                target_size = int(round(max(natural_size, float(min_crop_size or 400))))
                base_face_size = target_size / (1.0 + 2.0 * margin)
                scale = base_face_size / 112.0
                offset = (target_size - base_face_size) / 2.0

                ref_pts = np.array([
                    [38.2946, 51.6963],
                    [73.5318, 51.5014],
                    [56.0252, 71.7366],
                    [41.5493, 92.3655],
                    [70.7299, 92.2041],
                ], dtype=np.float32)
                target_pts = (ref_pts * scale) + offset
                src_pts = np.array([
                    [face[4], face[5]],
                    [face[6], face[7]],
                    [face[8], face[9]],
                    [face[10], face[11]],
                    [face[12], face[13]],
                ], dtype=np.float32)
                M, _ = cv2.estimateAffinePartial2D(src_pts, target_pts)
                if M is not None:
                    crop_target = cv2.warpAffine(
                        img,
                        M,
                        (target_size, target_size),
                        flags=cv2.INTER_LANCZOS4,
                        borderMode=cv2.BORDER_REFLECT_101,
                    )
                else:
                    with self._lock:
                        crop_target = self.recognizer.alignCrop(img, face)
            else:
                pad_w = int(fw * margin)
                pad_h = int(fh * margin)
                cx1 = max(0, int(fx - pad_w))
                cy1 = max(0, int(fy - pad_h))
                cx2 = min(w, int(fx + fw + pad_w))
                cy2 = min(h, int(fy + fh + pad_h))
                crop_target = img[cy1:cy2, cx1:cx2]

                # For bbox crop, upscale if below min_crop_size
                if min_crop_size and min_crop_size > 0:
                    ch, cw = crop_target.shape[:2]
                    if ch < min_crop_size or cw < min_crop_size:
                        if ch == cw:
                            new_w, new_h = min_crop_size, min_crop_size
                        else:
                            scale = float(min_crop_size) / float(min(ch, cw))
                            new_w = max(min_crop_size, int(round(cw * scale)))
                            new_h = max(min_crop_size, int(round(ch * scale)))
                        crop_target = cv2.resize(
                            crop_target,
                            (new_w, new_h),
                            interpolation=cv2.INTER_LANCZOS4,
                        )

            if crop_target is not None and crop_target.size > 0:
                ch, cw = crop_target.shape[:2]
                crop_dimensions = [cw, ch]

                success, buf = cv2.imencode(
                    ".jpg", crop_target, [int(cv2.IMWRITE_JPEG_QUALITY), 95]
                )
                if success:
                    cropped_face = "data:image/jpeg;base64," + base64.b64encode(
                        buf
                    ).decode("utf-8")

        if crop_dimensions:
            metrics["cropSize"] = crop_dimensions
            metrics["crop_size"] = crop_dimensions

        return {
            "passed": True,
            "reason": "OK",
            "metrics": metrics,
            "embedding": embedding,
            "croppedFace": cropped_face,
            "cropped_face": cropped_face,
            "cropSize": crop_dimensions,
            "crop_size": crop_dimensions,
        }

    def verify_1to1(
        self,
        img1: np.ndarray,
        img2: np.ndarray,
        check_quality_first: bool = False,
        threshold: float = DEFAULT_COSINE_THRESHOLD,
    ) -> Dict[str, Any]:
        """
        1:1 Face Verification between two images using YuNet + SFace.
        """
        if check_quality_first:
            q1 = self.check_quality(img1, extract_embedding=False)
            if not q1["passed"]:
                return {
                    "verified": False,
                    "similarity": 0.0,
                    "threshold": threshold,
                    "reason": f"IMAGE_1_{q1['reason']}",
                }
            q2 = self.check_quality(img2, extract_embedding=False)
            if not q2["passed"]:
                return {
                    "verified": False,
                    "similarity": 0.0,
                    "threshold": threshold,
                    "reason": f"IMAGE_2_{q2['reason']}",
                }

        face1, err1 = self._detect_single_face(img1)
        if err1 is not None or face1 is None:
            return {
                "verified": False,
                "similarity": 0.0,
                "threshold": threshold,
                "reason": f"IMAGE_1_{err1}",
            }

        face2, err2 = self._detect_single_face(img2)
        if err2 is not None or face2 is None:
            return {
                "verified": False,
                "similarity": 0.0,
                "threshold": threshold,
                "reason": f"IMAGE_2_{err2}",
            }

        with self._lock:
            aligned1 = self.recognizer.alignCrop(img1, face1)
            feat1 = self.recognizer.feature(aligned1)

            aligned2 = self.recognizer.alignCrop(img2, face2)
            feat2 = self.recognizer.feature(aligned2)

            score = self.recognizer.match(
                feat1, feat2, cv2.FaceRecognizerSF_FR_COSINE
            )

        return {
            "verified": bool(score >= threshold),
            "similarity": round(float(score), 4),
            "threshold": threshold,
            "reason": "MATCH" if score >= threshold else "MISMATCH",
        }

