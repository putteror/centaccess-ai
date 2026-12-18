from typing import Optional
from pydantic import BaseModel, Field


class TTSSpeakRequest(BaseModel):
    text: str
    voice: Optional[str] = None
    rate: Optional[str] = None
    pitch: Optional[str] = None


class TTSData(BaseModel):
    audio_base64: str = Field(alias="audioBase64")
    mime_type: str = Field(default="audio/mpeg", alias="mimeType")
    voice: str
    inference_time_ms: float = Field(alias="inferenceTimeMs")

    model_config = {
        "populate_by_name": True,
    }
