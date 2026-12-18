import io
import logging
import os
import threading
import time
from typing import Any, Dict, List, Optional

from app.config import settings
from app.pipelines.base import BasePipeline

logger = logging.getLogger(__name__)


class STTPipeline(BasePipeline):
    """Speech-to-Text pipeline powered by faster-whisper (MIT License)."""

    def __init__(self) -> None:
        self._model = None
        self._loading = True
        self._load_error: Optional[str] = None
        self._model_size = settings.STT_MODEL_SIZE
        self._device = settings.STT_DEVICE
        self._compute_type = settings.STT_COMPUTE_TYPE
        threading.Thread(
            target=self._load_model,
            name="stt_model_loader",
            daemon=True,
        ).start()

    @property
    def name(self) -> str:
        return "stt"

    def _load_model(self) -> None:
        try:
            from faster_whisper import WhisperModel
        except ImportError:
            self._load_error = "faster-whisper is not installed"
            self._loading = False
            logger.warning(
                "faster-whisper is not installed. STT pipeline will remain not ready."
            )
            return

        os.makedirs(settings.STT_MODEL_DIR, exist_ok=True)
        try:
            logger.info(
                "Loading WhisperModel(size=%s, device=%s, compute_type=%s, download_root=%s) in background...",
                self._model_size,
                self._device,
                self._compute_type,
                settings.STT_MODEL_DIR,
            )
            model = WhisperModel(
                self._model_size,
                device=self._device,
                compute_type=self._compute_type,
                download_root=settings.STT_MODEL_DIR,
            )
            self._model = model
            self._load_error = None
            logger.info("STT WhisperModel loaded successfully.")
        except Exception as exc:
            self._load_error = str(exc)
            logger.exception("Failed to load STT WhisperModel: %s", exc)
            self._model = None
        finally:
            self._loading = False

    def is_ready(self) -> bool:
        return self._model is not None

    def info(self) -> Dict[str, Any]:
        return {
            "name": self.name,
            "ready": self.is_ready(),
            "loading": self._loading,
            "model": self._model_size,
            "device": self._device,
            "computeType": self._compute_type,
            "error": self._load_error,
        }

    def transcribe(
        self,
        audio_bytes: bytes,
        language: Optional[str] = "th",
        task: str = "transcribe",
        vad_filter: bool = True,
        beam_size: int = 1,
        word_timestamps: bool = False,
    ) -> Dict[str, Any]:
        """Run synchronous Whisper transcription on raw audio bytes (called in ThreadPoolExecutor)."""
        if self._model is None:
            if self._loading:
                raise RuntimeError("STT_MODEL_LOADING: Whisper model is still downloading/loading, please try again shortly")
            raise RuntimeError(f"STT_MODEL_NOT_READY: {self._load_error or 'faster-whisper model is not loaded'}")

        start_ts = time.perf_counter()
        audio_stream = io.BytesIO(audio_bytes)

        lang_arg = language.strip() if isinstance(language, str) and language.strip() else None
        task_arg = task if task in ("transcribe", "translate") else "transcribe"

        segments_iter, info = self._model.transcribe(
            audio_stream,
            language=lang_arg,
            task=task_arg,
            vad_filter=vad_filter,
            beam_size=beam_size,
            condition_on_previous_text=False,
            word_timestamps=word_timestamps,
        )

        segments: List[Dict[str, Any]] = []
        text_parts: List[str] = []
        for idx, seg in enumerate(segments_iter):
            seg_text = seg.text.strip()
            if seg_text:
                text_parts.append(seg_text)
            segments.append(
                {
                    "id": idx,
                    "start": round(float(seg.start), 3),
                    "end": round(float(seg.end), 3),
                    "text": seg_text,
                }
            )

        elapsed_ms = round((time.perf_counter() - start_ts) * 1000.0, 2)
        full_text = " ".join(text_parts).strip()
        duration_sec = round(float(getattr(info, "duration", 0.0)), 3)
        lang_prob = round(float(getattr(info, "language_probability", 0.0)), 4)
        detected_lang = getattr(info, "language", lang_arg or "unknown")

        return {
            "text": full_text,
            "language": detected_lang,
            "languageProbability": lang_prob,
            "language_probability": lang_prob,
            "durationSec": duration_sec,
            "duration_sec": duration_sec,
            "segments": segments,
            "inferenceTimeMs": elapsed_ms,
            "inference_time_ms": elapsed_ms,
        }
