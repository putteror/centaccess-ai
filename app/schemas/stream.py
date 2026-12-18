from typing import Any, Dict, Literal, Optional
from pydantic import BaseModel, Field, model_validator


class StreamStartRequest(BaseModel):
    stream_id: str = Field(alias="streamId")
    rtsp_url: str = Field(alias="rtspUrl")
    webrtc_url: Optional[str] = Field(default=None, alias="webrtcUrl")
    module: Literal["face", "ocr", "spatial", "parking"] = "spatial"
    action: Optional[str] = None
    interval_sec: float = Field(default=2.0, ge=0.2, le=300.0, alias="intervalSec")
    mqtt_topic: Optional[str] = Field(default=None, alias="mqttTopic")
    publish_visual: bool = Field(default=False, alias="publishVisual")
    options: Dict[str, Any] = Field(default_factory=dict)

    model_config = {
        "populate_by_name": True,
    }

    @model_validator(mode="before")
    @classmethod
    def sync_aliases(cls, data: Any) -> Any:
        if isinstance(data, dict):
            sid = data.get("stream_id") or data.get("streamId")
            if sid:
                data["stream_id"] = sid
                data["streamId"] = sid
            url = data.get("rtsp_url") or data.get("rtspUrl")
            if url:
                data["rtsp_url"] = url
                data["rtspUrl"] = url
            wurl = data.get("webrtc_url") or data.get("webrtcUrl")
            if wurl:
                data["webrtc_url"] = wurl
                data["webrtcUrl"] = wurl
        return data


class StreamSnapshotRequest(BaseModel):
    rtsp_url: str = Field(alias="rtspUrl")

    model_config = {
        "populate_by_name": True,
    }

    @model_validator(mode="before")
    @classmethod
    def sync_aliases(cls, data: Any) -> Any:
        if isinstance(data, dict):
            url = data.get("rtsp_url") or data.get("rtspUrl")
            if url:
                data["rtsp_url"] = url
                data["rtspUrl"] = url
            wurl = data.get("webrtc_url") or data.get("webrtcUrl")
            if wurl:
                data["webrtc_url"] = wurl
                data["webrtcUrl"] = wurl
        return data
