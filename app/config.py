import os
from typing import Optional
from pydantic_settings import BaseSettings, SettingsConfigDict


def _resolve_weight_path(subpath: str) -> str:
    candidates = [
        os.path.join("weights", subpath),
        os.path.join("ai-service", "weights", subpath),
        os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "weights", subpath)),
        os.path.join("weights", os.path.basename(subpath)),
        os.path.join("ai-service", "weights", os.path.basename(subpath)),
    ]
    for c in candidates:
        if os.path.exists(c):
            return c
    return os.path.join("weights", subpath)


class Settings(BaseSettings):
    API_KEY: Optional[str] = os.getenv("API_KEY", None)
    MQTT_BROKER_HOST: str = os.getenv("MQTT_BROKER_HOST", "localhost")
    MQTT_BROKER_PORT: int = int(os.getenv("MQTT_BROKER_PORT", "1883"))
    MQTT_USERNAME: Optional[str] = os.getenv("MQTT_USERNAME", None)
    MQTT_PASSWORD: Optional[str] = os.getenv("MQTT_PASSWORD", None)
    MQTT_CLIENT_ID: Optional[str] = os.getenv("MQTT_CLIENT_ID", None)
    MQTT_PROTOCOL_VERSION: str = os.getenv("MQTT_PROTOCOL_VERSION", "v311")
    MQTT_SUBSCRIBE_TOPIC: Optional[str] = os.getenv("MQTT_SUBSCRIBE_TOPIC", None)
    YUNET_MODEL_PATH: str = os.getenv(
        "YUNET_MODEL_PATH",
        _resolve_weight_path("face/face_detection_yunet_2023mar.onnx"),
    )
    SFACE_MODEL_PATH: str = os.getenv(
        "SFACE_MODEL_PATH",
        _resolve_weight_path("face/face_recognition_sface_2021dec.onnx"),
    )
    SPATIAL_MODEL_PATH: str = os.getenv(
        "SPATIAL_MODEL_PATH",
        _resolve_weight_path("spatial/yolov10n.onnx"),
    )
    STT_MODEL_SIZE: str = os.getenv("STT_MODEL_SIZE", "small")
    STT_DEVICE: str = os.getenv("STT_DEVICE", "cpu")
    STT_COMPUTE_TYPE: str = os.getenv("STT_COMPUTE_TYPE", "int8")
    STT_MODEL_DIR: str = os.getenv(
        "STT_MODEL_DIR",
        _resolve_weight_path("stt"),
    )
    LLM_BASE_URL: str = os.getenv("LLM_BASE_URL", "http://host.docker.internal:11434/v1")
    LLM_API_KEY: str = os.getenv("LLM_API_KEY", "ollama")
    LLM_MODEL: str = os.getenv("LLM_MODEL", "qwen2.5:7b")
    LLM_TIMEOUT: float = float(os.getenv("LLM_TIMEOUT", "120.0"))
    TTS_VOICE: str = os.getenv("TTS_VOICE", "th-TH-PremwadeeNeural")
    TTS_RATE: str = os.getenv("TTS_RATE", "+0%")
    TTS_PITCH: str = os.getenv("TTS_PITCH", "+0Hz")
    TTS_PROVIDER: str = os.getenv("TTS_PROVIDER", "auto")
    TTS_F5_MODEL: str = os.getenv("TTS_F5_MODEL", "v1")
    TTS_F5_STEP: int = int(os.getenv("TTS_F5_STEP", "8"))
    TTS_REF_AUDIO: str = os.getenv(
        "TTS_REF_AUDIO",
        _resolve_weight_path("tts/ref.wav"),
    )
    TTS_REF_TEXT: str = os.getenv("TTS_REF_TEXT", "")
    MAX_WORKERS: int = int(os.getenv("MAX_WORKERS", "4"))

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
