from pydantic import BaseModel, Field
from typing import Optional, List, Tuple


class FaceQualityOptions(BaseModel):
    crop_face: bool = Field(default=True, alias="cropFace")
    crop_type: str = Field(default="aligned", alias="cropType")
    auto_align: bool = Field(default=True, alias="autoAlign")
    crop_margin: float = Field(default=0.20, alias="cropMargin")
    min_face_size: int = Field(default=112, alias="minFaceSize")
    min_crop_size: int = Field(default=400, alias="minCropSize")
    min_area_ratio: float = Field(default=0.08, alias="minAreaRatio")
    pitch_min: float = Field(default=0.40, alias="pitchMin")
    pitch_max: float = Field(default=2.00, alias="pitchMax")
    blur_threshold: float = Field(default=18.0, alias="blurThreshold")
    max_roll: float = Field(default=15.0, alias="maxRoll")
    min_yaw: float = Field(default=0.50, alias="minYaw")
    extract_embedding: bool = Field(default=True, alias="extractEmbedding")

    model_config = {
        "populate_by_name": True,
    }


class FaceCompareOptions(BaseModel):
    threshold: float = 0.363
    check_quality_first: bool = Field(default=False, alias="checkQualityFirst")

    model_config = {
        "populate_by_name": True,
    }


class FaceMetrics(BaseModel):
    det_score: Optional[float] = Field(default=None, alias="detScore")
    detScore: Optional[float] = None
    bbox: Optional[Tuple[float, float, float, float]] = None
    area_ratio: Optional[float] = Field(default=None, alias="areaRatio")
    areaRatio: Optional[float] = None
    roll_deg: Optional[float] = Field(default=None, alias="rollDeg")
    rollDeg: Optional[float] = None
    yaw_ratio: Optional[float] = Field(default=None, alias="yawRatio")
    yawRatio: Optional[float] = None
    pitch_ratio: Optional[float] = Field(default=None, alias="pitchRatio")
    pitchRatio: Optional[float] = None
    blur_score: Optional[float] = Field(default=None, alias="blurScore")
    blurScore: Optional[float] = None
    crop_size: Optional[List[int]] = Field(default=None, alias="cropSize")
    cropSize: Optional[List[int]] = None

    model_config = {
        "populate_by_name": True,
    }
