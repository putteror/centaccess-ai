from typing import List, Optional
from pydantic import BaseModel, Field


class STTOptions(BaseModel):
    language: Optional[str] = Field(default="th", description="BCP-47 language code or None for auto-detect")
    task: str = Field(default="transcribe", description="'transcribe' or 'translate' (to English)")
    vad_filter: bool = Field(default=True, alias="vadFilter")
    beam_size: int = Field(default=1, alias="beamSize")
    word_timestamps: bool = Field(default=False, alias="wordTimestamps")

    model_config = {
        "populate_by_name": True,
    }


class STTSegment(BaseModel):
    id: int
    start: float
    end: float
    text: str


class STTData(BaseModel):
    text: str
    language: str
    language_probability: float = Field(alias="languageProbability")
    duration_sec: float = Field(alias="durationSec")
    segments: List[STTSegment] = Field(default_factory=list)
    inference_time_ms: float = Field(alias="inferenceTimeMs")

    model_config = {
        "populate_by_name": True,
    }
