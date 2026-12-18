from typing import Any, Dict, Optional
import numpy as np

from app.pipelines.base import BasePipeline


class OCRPipeline(BasePipeline):
    """
    Module 2: Image-to-Text Stub ready for future ONNX OCR models
    (e.g., PaddleOCR / RapidOCR ONNX).
    """

    def __init__(self) -> None:
        # TODO: Load ONNX detection & recognition weights here in the future
        pass

    @property
    def name(self) -> str:
        return "ocr"

    def is_ready(self) -> bool:
        return True

    def extract_text(
        self, img: np.ndarray, options: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        h, w = img.shape[:2]
        return {
            "status": "STUB_NOT_IMPLEMENTED",
            "image_size": {"width": w, "height": h},
            "text_blocks": [],
            "full_text": "",
        }

