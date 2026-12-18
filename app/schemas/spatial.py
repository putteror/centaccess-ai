from pydantic import BaseModel, Field
from typing import Optional, List, Tuple, Any, Dict


class SpatialCountOptions(BaseModel):
    confidence_threshold: float = Field(default=0.45, alias="confidenceThreshold")
    target_class: str = Field(default="person", alias="targetClass")  # "person", "vehicle", "car", "motorcycle", "truck", "bus", "all"
    roi_polygon: Optional[List[List[float]]] = Field(default=None, alias="roiPolygon")
    roi_mode: str = Field(default="feet", alias="roiMode")  # "feet" / "bottom" or "center"
    draw_visual: bool = Field(default=True, alias="drawVisual")

    model_config = {
        "populate_by_name": True,
    }


class SpatialDetection(BaseModel):
    bbox: Tuple[float, float, float, float]  # [x, y, w, h]
    confidence: float
    class_id: int = Field(default=0, alias="classId")
    class_name: str = Field(default="person", alias="className")
    in_roi: bool = Field(default=False, alias="inRoi")

    model_config = {
        "populate_by_name": True,
    }


class SpatialCountData(BaseModel):
    total_count: int = Field(alias="totalCount")
    totalCount: Optional[int] = None
    in_roi_count: int = Field(alias="inRoiCount")
    inRoiCount: Optional[int] = None
    class_counts: Dict[str, int] = Field(default_factory=dict, alias="classCounts")
    classCounts: Optional[Dict[str, int]] = None
    has_roi: bool = Field(default=False, alias="hasRoi")
    hasRoi: Optional[bool] = None
    detections: List[Dict[str, Any]] = Field(default_factory=list)
    annotated_image: Optional[str] = Field(default=None, alias="annotatedImage")
    annotatedImage: Optional[str] = None
    model: str = "yolov10n"

    model_config = {
        "populate_by_name": True,
    }
