from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any


class ParkingSlot(BaseModel):
    """One parking slot defined as a polygon (>= 3 points)."""

    id: str
    name: Optional[str] = None
    polygon: List[List[float]]

    model_config = {
        "populate_by_name": True,
    }


class ParkingOccupancyOptions(BaseModel):
    slots: List[ParkingSlot] = Field(default_factory=list)
    normalized: bool = False  # True: polygon coords are 0..1 (resolution independent)
    confidence_threshold: float = Field(default=0.40, alias="confidenceThreshold")
    overlap_threshold: float = Field(default=0.30, alias="overlapThreshold")
    draw_visual: bool = Field(default=True, alias="drawVisual")

    model_config = {
        "populate_by_name": True,
    }


class ParkingSlotStatus(BaseModel):
    id: str
    name: Optional[str] = None
    occupied: bool
    overlap: float = 0.0
    confidence: Optional[float] = None
    vehicle_class: Optional[str] = Field(default=None, alias="vehicleClass")

    model_config = {
        "populate_by_name": True,
    }


class ParkingOccupancyData(BaseModel):
    total: int
    occupied: int
    free: int
    slots: List[Dict[str, Any]] = Field(default_factory=list)
    annotated_image: Optional[str] = Field(default=None, alias="annotatedImage")

    model_config = {
        "populate_by_name": True,
    }
