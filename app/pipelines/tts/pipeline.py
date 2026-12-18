import asyncio
import base64
import io
import logging
import os
import re
import threading
import time
from typing import Any, AsyncIterator, Dict, Optional

from app.config import settings
from app.pipelines.base import BasePipeline

logger = logging.getLogger(__name__)

_THAI_DIGITS = ["ศูนย์", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"]
_THAI_UNITS = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน", "ล้าน"]
_EMOJI_RE = re.compile(
    "[\U0001F300-\U0001FAFF\U00002600-\U000027BF\U0001F000-\U0001F2FF]+",
    flags=re.UNICODE,
)


def _int_to_thai(n: int) -> str:
    if n == 0:
        return "ศูนย์"
    if n < 0:
        return "ลบ" + _int_to_thai(-n)
    if n >= 1_000_000:
        return _int_to_thai(n // 1_000_000) + "ล้าน" + (_int_to_thai(n % 1_000_000) if n % 1_000_000 else "")

    s = str(n)
    length = len(s)
    parts = []
    for idx, ch in enumerate(s):
        d = int(ch)
        pos = length - idx - 1
        if d == 0:
            continue
        if pos == 1 and d == 1:
            parts.append("สิบ")
        elif pos == 1 and d == 2:
            parts.append("ยี่สิบ")
        elif pos == 0 and d == 1 and length > 1:
            parts.append("เอ็ด")
        else:
            parts.append(_THAI_DIGITS[d] + _THAI_UNITS[pos])
    return "".join(parts)


def _num_str_to_thai(num_str: str) -> str:
    num_str = num_str.replace(",", "")
    if "." in num_str:
        whole, frac = num_str.split(".", 1)
        whole_thai = _int_to_thai(int(whole)) if whole else "ศูนย์"
        frac_thai = "".join(_THAI_DIGITS[int(c)] for c in frac if c.isdigit())
        return f"{whole_thai}จุด{frac_thai}" if frac_thai else whole_thai
    return _int_to_thai(int(num_str))


def normalize_for_tts(text: str) -> str:
    """Clean emojis, placeholders, markdown, and convert times/numbers into spoken Thai words."""
    t = _EMOJI_RE.sub(" ", text)
    t = re.sub(r"\[[^\]]*\]", " ", t)
    t = re.sub(r"[*#`_~|<>]", " ", t)
    t = t.replace("(", " ").replace(")", " ")
    t = t.replace("°C", " องศาเซลเซียส ").replace("%", " เปอร์เซ็นต์ ")

    # Convert time patterns like 10.30 น. or 10:30 or 10:30 น.
    def _replace_time(m: re.Match) -> str:
        hh = int(m.group(1))
        mm = int(m.group(2))
        if mm == 0:
            return f"{_int_to_thai(hh)} นาฬิกา"
        return f"{_int_to_thai(hh)} นาฬิกา {_int_to_thai(mm)} นาที"

    t = re.sub(r"\b(\d{1,2})[:.](\d{2})\s*(?:น\.?)?", _replace_time, t)
    t = re.sub(r"(?<!\S)น\.", "นาฬิกา", t)

    # Convert remaining numbers (with optional commas/decimals)
    t = re.sub(r"\b\d[\d,]*(?:\.\d+)?\b", lambda m: _num_str_to_thai(m.group(0)), t)
    t = re.sub(r"\s+", " ", t).strip()
    return t


class TTSPipeline(BasePipeline):
    """
    Text-to-Speech pipeline supporting:
    1. Local F5-TTS-Thai (f5_tts_th) on Mac MPS / CUDA / CPU
    2. Cloud edge-tts (Microsoft Neural Voices) fallback
    """

    def __init__(self) -> None:
        self._provider = (settings.TTS_PROVIDER or "auto").lower()
        self._default_voice = settings.TTS_VOICE
        self._default_rate = settings.TTS_RATE
        self._default_pitch = settings.TTS_PITCH

        self._f5_model = None
        self._f5_loading = False
        self._f5_error: Optional[str] = None
        self._has_edge_tts = self._check_edge_tts()

        if self._provider in ("auto", "f5_tts") and self._check_f5_tts():
            self._f5_loading = True
            threading.Thread(
                target=self._load_f5_model,
                name="tts_f5_loader",
                daemon=True,
            ).start()

    @staticmethod
    def _check_edge_tts() -> bool:
        try:
            import edge_tts  # noqa: F401
            return True
        except ImportError:
            return False

    @staticmethod
    def _check_f5_tts() -> bool:
        try:
            import f5_tts_th.tts  # noqa: F401
            import soundfile  # noqa: F401
            return True
        except Exception as exc:
            logger.warning("f5-tts-th is unavailable (%s). Falling back to edge-tts.", exc)
            return False

    def _load_f5_model(self) -> None:
        try:
            from f5_tts_th.tts import TTS

            logger.info("Loading local F5-TTS-Thai model=%s in background...", settings.TTS_F5_MODEL)
            self._f5_model = TTS(model=settings.TTS_F5_MODEL)
            self._f5_error = None
            logger.info("Local F5-TTS-Thai model loaded successfully.")
        except Exception as exc:
            self._f5_error = str(exc)
            logger.exception("Failed to load F5-TTS-Thai model: %s", exc)
            self._f5_model = None
        finally:
            self._f5_loading = False

    @property
    def name(self) -> str:
        return "tts"

    @property
    def active_provider(self) -> str:
        has_ref = bool(settings.TTS_REF_AUDIO and os.path.exists(settings.TTS_REF_AUDIO))
        if self._provider == "f5_tts":
            return "f5_tts"
        if self._provider == "auto" and self._f5_model is not None and has_ref:
            return "f5_tts"
        return "edge_tts"

    @property
    def output_media_type(self) -> str:
        return "audio/wav" if self.active_provider == "f5_tts" else "audio/mpeg"

    def is_ready(self) -> bool:
        if self._provider == "f5_tts":
            return self._f5_model is not None and os.path.exists(settings.TTS_REF_AUDIO)
        return (self._f5_model is not None and os.path.exists(settings.TTS_REF_AUDIO)) or self._has_edge_tts

    def info(self) -> Dict[str, Any]:
        return {
            "name": self.name,
            "ready": self.is_ready(),
            "provider": self.active_provider,
            "voice": settings.TTS_F5_MODEL if self.active_provider == "f5_tts" else self._default_voice,
            "f5Loading": self._f5_loading,
            "f5Ready": self._f5_model is not None,
            "f5RefAudioExists": os.path.exists(settings.TTS_REF_AUDIO),
            "f5Error": self._f5_error,
        }

    def _get_ref_text_path(self) -> str:
        base, _ = os.path.splitext(settings.TTS_REF_AUDIO)
        return f"{base}.txt"

    def get_reference_info(self) -> Dict[str, Any]:
        ref_exists = bool(settings.TTS_REF_AUDIO and os.path.exists(settings.TTS_REF_AUDIO))
        ref_text = settings.TTS_REF_TEXT
        txt_path = self._get_ref_text_path()
        if os.path.exists(txt_path):
            try:
                with open(txt_path, "r", encoding="utf-8") as f:
                    saved_txt = f.read().strip()
                if saved_txt:
                    ref_text = saved_txt
            except Exception:
                pass
        return {
            "exists": ref_exists,
            "refAudio": settings.TTS_REF_AUDIO,
            "refText": ref_text,
        }

    def save_reference_audio(self, audio_bytes: bytes, ref_text: str) -> Dict[str, Any]:
        """Decode any audio format (webm/mp3/wav/m4a) via PyAV, resample to 24kHz mono WAV, and save ref.txt."""
        import av
        import numpy as np
        import soundfile as sf

        os.makedirs(os.path.dirname(settings.TTS_REF_AUDIO) or ".", exist_ok=True)
        container = av.open(io.BytesIO(audio_bytes))
        resampler = av.AudioResampler(format="flt", layout="mono", rate=24000)
        chunks = []
        for frame in container.decode(audio=0):
            for resampled in resampler.resample(frame):
                arr = resampled.to_ndarray()
                chunks.append(arr.ravel())
        for resampled in resampler.resample(None):
            chunks.append(resampled.to_ndarray().ravel())

        if not chunks:
            raise ValueError("EMPTY_REFERENCE_AUDIO: could not decode audio frames")

        waveform = np.concatenate(chunks).astype(np.float32)
        sf.write(settings.TTS_REF_AUDIO, waveform, 24000, format="WAV")

        cleaned_ref_text = (ref_text or "").strip()
        txt_path = self._get_ref_text_path()
        with open(txt_path, "w", encoding="utf-8") as f:
            f.write(cleaned_ref_text)

        return {
            "exists": True,
            "refAudio": settings.TTS_REF_AUDIO,
            "refText": cleaned_ref_text,
            "durationSec": round(len(waveform) / 24000.0, 2),
        }

    def _synthesize_f5_sync(self, text: str, speed: float = 1.0) -> bytes:
        if self._f5_model is None:
            if self._f5_loading:
                raise RuntimeError("TTS_MODEL_LOADING: F5-TTS-Thai is still loading")
            raise RuntimeError(f"TTS_F5_NOT_READY: {self._f5_error or 'f5-tts-th is not loaded'}")

        if not settings.TTS_REF_AUDIO or not os.path.exists(settings.TTS_REF_AUDIO):
            raise RuntimeError(f"MISSING_TTS_REF_AUDIO: reference file not found at {settings.TTS_REF_AUDIO}")

        import soundfile as sf
        import torch
        import torchaudio

        if os.name == "nt":
            # Avoid Windows cuDNN DLL mismatch (cudnnGetLibConfig Error 127) while keeping CUDA GPU active
            torch.backends.cudnn.enabled = False

        try:
            import torchcodec  # noqa: F401
        except ImportError:
            def _sf_load(uri, *args, **kwargs):
                data, sr = sf.read(str(uri), dtype="float32", always_2d=True)
                return torch.from_numpy(data.T.copy()), sr
            torchaudio.load = _sf_load

        ref_info = self.get_reference_info()
        ref_text = ref_info["refText"]
        cleaned_text = normalize_for_tts(text) or text
        wav = self._f5_model.infer(
            ref_audio=settings.TTS_REF_AUDIO,
            ref_text=ref_text,
            gen_text=cleaned_text,
            step=settings.TTS_F5_STEP,
            cfg=2.0,
            speed=speed,
        )
        buf = io.BytesIO()
        sf.write(buf, wav, 24000, format="WAV")
        return buf.getvalue()

    async def synthesize_stream(
        self,
        text: str,
        voice: Optional[str] = None,
        rate: Optional[str] = None,
        pitch: Optional[str] = None,
    ) -> AsyncIterator[bytes]:
        """Stream audio chunks (WAV for local F5-TTS-Thai, MP3 for edge-tts)."""
        cleaned = (text or "").strip()
        if not cleaned:
            raise ValueError("EMPTY_TTS_TEXT")

        if self.active_provider == "f5_tts":
            wav_bytes = await asyncio.to_thread(self._synthesize_f5_sync, cleaned)
            yield wav_bytes
            return

        if not self._has_edge_tts:
            raise RuntimeError("TTS_NOT_READY: neither f5-tts-th nor edge-tts is available")

        import edge_tts

        communicate = edge_tts.Communicate(
            text=cleaned,
            voice=voice or self._default_voice,
            rate=rate or self._default_rate,
            pitch=pitch or self._default_pitch,
        )
        async for chunk in communicate.stream():
            if chunk.get("type") == "audio":
                yield chunk["data"]

    async def synthesize_bytes(
        self,
        text: str,
        voice: Optional[str] = None,
        rate: Optional[str] = None,
        pitch: Optional[str] = None,
    ) -> bytes:
        """Synthesize speech into raw audio bytes (WAV or MP3)."""
        chunks = bytearray()
        async for chunk in self.synthesize_stream(
            text=text,
            voice=voice,
            rate=rate,
            pitch=pitch,
        ):
            chunks.extend(chunk)
        if not chunks:
            raise RuntimeError("TTS_EMPTY_AUDIO: TTS returned no audio bytes")
        return bytes(chunks)

    async def synthesize_base64(
        self,
        text: str,
        voice: Optional[str] = None,
        rate: Optional[str] = None,
        pitch: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Synthesize speech and return Base64 Data URI + metadata."""
        start_ts = time.perf_counter()
        mime = self.output_media_type
        target_voice = (
            f"f5-tts-th:{settings.TTS_F5_MODEL}"
            if self.active_provider == "f5_tts"
            else (voice or self._default_voice)
        )
        audio_bytes = await self.synthesize_bytes(
            text=text,
            voice=voice,
            rate=rate,
            pitch=pitch,
        )
        elapsed_ms = round((time.perf_counter() - start_ts) * 1000.0, 2)
        b64 = base64.b64encode(audio_bytes).decode("ascii")
        data_uri = f"data:{mime};base64,{b64}"

        return {
            "audioBase64": data_uri,
            "audio_base64": data_uri,
            "mimeType": mime,
            "mime_type": mime,
            "voice": target_voice,
            "provider": self.active_provider,
            "inferenceTimeMs": elapsed_ms,
            "inference_time_ms": elapsed_ms,
        }
