import uuid
from pydantic import BaseModel, Field, model_validator
from typing import Optional, Dict, Any, Literal, List


class AIRequest(BaseModel):
    task_id: Optional[str] = Field(default=None, alias="taskId")          # Auto-generated if omitted
    module: Optional[Literal["face", "ocr", "spatial", "parking", "stt", "llm", "tts"]] = "face"
    action: Optional[str] = "check_quality"
    image_url: Optional[str] = Field(default=None, alias="imageUrl")        # Single image URL / Base64
    image_url_1: Optional[str] = Field(default=None, alias="imageUrl1")      # Primary image alias
    image_url_2: Optional[str] = Field(default=None, alias="imageUrl2")      # Required for verify_1to1
    audio_url: Optional[str] = Field(default=None, alias="audioUrl")        # Audio URL / Base64 for STT
    prompt: Optional[str] = None                                            # Text prompt for LLM
    text: Optional[str] = None                                              # Text input for TTS
    messages: Optional[List[Dict[str, Any]]] = None                         # Chat messages for LLM
    response_topic: Optional[str] = Field(default=None, alias="responseTopic")   # Target MQTT topic
    reply_topic: Optional[str] = Field(default=None, alias="replyTopic")      # Backward-compatible alias
    options: Dict[str, Any] = Field(default_factory=dict)

    model_config = {
        "populate_by_name": True,
    }

    @model_validator(mode="before")
    @classmethod
    def resolve_image_urls(cls, data: Any) -> Any:
        if isinstance(data, dict):
            # Sync task_id and taskId
            task_id = data.get("task_id") or data.get("taskId")
            if not task_id:
                task_id = f"task-{uuid.uuid4().hex[:10]}"
            data["task_id"] = task_id
            data["taskId"] = task_id

            # Sync response_topic and reply_topic (both camelCase and snake_case)
            resp_topic = (
                data.get("response_topic")
                or data.get("responseTopic")
                or data.get("reply_topic")
                or data.get("replyTopic")
            )
            if resp_topic:
                data.setdefault("response_topic", resp_topic)
                data.setdefault("responseTopic", resp_topic)
                data.setdefault("reply_topic", resp_topic)
                data.setdefault("replyTopic", resp_topic)

            # Sync audio_url and audioUrl
            audio_src = data.get("audio_url") or data.get("audioUrl")
            if audio_src:
                data.setdefault("audio_url", audio_src)
                data.setdefault("audioUrl", audio_src)

            # Sync image_url, imageUrl, image_url_1, imageUrl1
            primary = (
                data.get("image_url")
                or data.get("imageUrl")
                or data.get("image_url_1")
                or data.get("imageUrl1")
            )
            if primary:
                data.setdefault("image_url", primary)
                data.setdefault("imageUrl", primary)
                data.setdefault("image_url_1", primary)
                data.setdefault("imageUrl1", primary)
            elif data.get("module") == "tts" or data.get("text"):
                if not data.get("text") and not data.get("prompt"):
                    raise ValueError("MISSING_TTS_TEXT: 'text' (or 'prompt') must be provided for TTS")
            elif data.get("module") == "llm" or data.get("prompt") or data.get("messages"):
                if not data.get("prompt") and not data.get("messages"):
                    raise ValueError("MISSING_LLM_INPUT: either 'prompt' or 'messages' must be provided for LLM")
            elif data.get("module") == "stt" or audio_src:
                if not audio_src:
                    raise ValueError("MISSING_AUDIO_URL: 'audioUrl' ('audio_url') must be provided for STT")
            else:
                raise ValueError("MISSING_IMAGE_URL: either 'imageUrl' ('image_url') or 'imageUrl1' ('image_url_1') must be provided")

            # Sync image_url_2 and imageUrl2
            secondary = data.get("image_url_2") or data.get("imageUrl2")
            if secondary:
                data.setdefault("image_url_2", secondary)
                data.setdefault("imageUrl2", secondary)

        return data

    @property
    def taskId(self) -> Optional[str]:
        return self.task_id

    @property
    def imageUrl(self) -> Optional[str]:
        return self.image_url

    @property
    def audioUrl(self) -> Optional[str]:
        return self.audio_url

    @property
    def primary_audio_url(self) -> str:
        """Return the audio source URL or Base64."""
        return self.audio_url or ""

    @property
    def primary_image_url(self) -> str:
        """Return the main image source."""
        return self.image_url or self.image_url_1 or ""

    @property
    def secondary_image_url(self) -> str:
        """Return the secondary image source for 1:1 verify."""
        return self.image_url_2 or ""

    @property
    def target_response_topic(self) -> Optional[str]:
        """Return target response topic."""
        return self.response_topic or self.reply_topic


class AIResponse(BaseModel):
    task_id: str = Field(alias="taskId")
    taskId: Optional[str] = None
    success: bool
    module: str
    action: str
    data: Optional[Dict[str, Any]] = None
    error: Optional[str] = None

    model_config = {
        "populate_by_name": True,
    }

    @model_validator(mode="before")
    @classmethod
    def sync_task_id(cls, data: Any) -> Any:
        if isinstance(data, dict):
            tid = data.get("task_id") or data.get("taskId")
            if tid:
                data["task_id"] = tid
                data["taskId"] = tid
        return data
