import asyncio
from concurrent.futures import ThreadPoolExecutor
from functools import partial
import logging
import time
from typing import Dict, Any, Optional
import numpy as np

from app.config import settings
from app.pipelines import FacePipeline, OCRPipeline, SpatialPipeline, ParkingPipeline, STTPipeline, LLMPipeline, TTSPipeline
from app.schemas import AIRequest, AIResponse
from app.utils.image_loader import load_image
from app.utils.audio_loader import load_audio

logger = logging.getLogger(__name__)


class Dispatcher:
    """
    Async-to-Sync Bridge holding singleton pipeline instances and a shared ThreadPoolExecutor
    to offload CPU/GPU-bound OpenCV & ONNX inference off the asyncio event loop.
    """

    def __init__(self) -> None:
        logger.info("Initializing AI Pipelines and ThreadPoolExecutor...")
        self.face_pipeline = FacePipeline()
        self.ocr_pipeline = OCRPipeline()
        self.spatial_pipeline = SpatialPipeline()
        self.parking_pipeline = ParkingPipeline(self.spatial_pipeline)
        self.stt_pipeline = STTPipeline()
        self.llm_pipeline = LLMPipeline()
        self.tts_pipeline = TTSPipeline()
        self.executor = ThreadPoolExecutor(
            max_workers=settings.MAX_WORKERS,
            thread_name_prefix="ai_worker",
        )

    def get_loaded_pipelines(self) -> Dict[str, Any]:
        return {
            "face": self.face_pipeline.info(),
            "ocr": self.ocr_pipeline.info(),
            "spatial": self.spatial_pipeline.info(),
            "parking": self.parking_pipeline.info(),
            "stt": self.stt_pipeline.info(),
            "llm": self.llm_pipeline.info(),
            "tts": self.tts_pipeline.info(),
        }

    def shutdown(self) -> None:
        logger.info("Shutting down ThreadPoolExecutor...")
        self.executor.shutdown(wait=True)

    async def dispatch(self, req: AIRequest) -> AIResponse:
        try:
            if req.module == "tts":
                return await self.dispatch_tts(
                    task_id=req.task_id or "task",
                    action=req.action or "synthesize",
                    text=req.text or req.prompt or "",
                    options=req.options,
                )

            if req.module == "llm":
                opts = req.options or {}
                sys_prompt = opts.get("systemPrompt", opts.get("system_prompt"))
                messages = self.build_llm_messages(
                    prompt=req.prompt,
                    messages=req.messages,
                    system_prompt=sys_prompt,
                )
                return await self.dispatch_llm(
                    task_id=req.task_id or "task",
                    action=req.action or "chat",
                    messages=messages,
                    options=opts,
                )

            if req.module == "stt":
                audio_bytes = await load_audio(req.primary_audio_url)
                return await self.dispatch_audio(
                    task_id=req.task_id or "task",
                    action=req.action or "transcribe",
                    audio_bytes=audio_bytes,
                    options=req.options,
                )

            if req.module == "face" and req.action == "verify_1to1":
                sec_img_url = req.secondary_image_url
                if not sec_img_url:
                    raise ValueError(
                        "MISSING_IMAGE_URL_2_FOR_VERIFY_1TO1: 'imageUrl2' or 'image_url_2' is required"
                    )
                img1, img2 = await asyncio.gather(
                    load_image(req.primary_image_url),
                    load_image(sec_img_url),
                )
            else:
                img1 = await load_image(req.primary_image_url)
                img2 = None

            return await self.dispatch_frame(
                task_id=req.task_id or "task",
                module=req.module or "face",
                action=req.action or "check_quality",
                img1=img1,
                options=req.options,
                img2=img2,
            )
        except Exception as exc:
            logger.exception("Error processing AIRequest task_id=%s", req.task_id)
            return AIResponse(
                task_id=req.task_id or "task",
                success=False,
                module=req.module or "unknown",
                action=req.action or "unknown",
                data=None,
                error=str(exc),
            )

    async def dispatch_frame(
        self,
        task_id: str,
        module: str,
        action: str,
        img1: np.ndarray,
        options: Optional[Dict[str, Any]] = None,
        img2: Optional[np.ndarray] = None,
    ) -> AIResponse:
        """Run inference on an already-decoded BGR frame (used by both Snapshot and RTSP Stream)."""
        loop = asyncio.get_running_loop()
        opts = options or {}
        try:
            if module == "face":
                if action == "check_quality":
                    extract_embedding = bool(opts.get("extractEmbedding", opts.get("extract_embedding", True)))
                    crop_face = bool(opts.get("cropFace", opts.get("crop_face", False)))
                    crop_margin = float(opts.get("cropMargin", opts.get("crop_margin", 0.2)))
                    auto_align = bool(opts.get("autoAlign", opts.get("auto_align", opts.get("cropType", opts.get("crop_type", "aligned")) == "aligned")))
                    crop_type = "aligned" if auto_align else "bbox"
                    min_face_size = int(opts.get("minFaceSize", opts.get("min_face_size", 112)))
                    min_crop_size = int(opts.get("minCropSize", opts.get("min_crop_size", 400)))
                    min_area_ratio = float(opts.get("minAreaRatio", opts.get("min_area_ratio", 0.08)))
                    pitch_min = float(opts.get("pitchMin", opts.get("pitch_min", 0.40)))
                    pitch_max = float(opts.get("pitchMax", opts.get("pitch_max", 2.00)))
                    blur_threshold = float(opts.get("blurThreshold", opts.get("blur_threshold", 18.0)))
                    max_roll = float(opts.get("maxRoll", opts.get("max_roll", 15.0)))
                    min_yaw = float(opts.get("minYaw", opts.get("min_yaw", 0.50)))
                    func = partial(
                        self.face_pipeline.check_quality,
                        img1,
                        extract_embedding=extract_embedding,
                        crop_face=crop_face,
                        crop_margin=crop_margin,
                        crop_type=crop_type,
                        auto_align=auto_align,
                        min_face_size=min_face_size,
                        min_crop_size=min_crop_size,
                        min_area_ratio=min_area_ratio,
                        pitch_min=pitch_min,
                        pitch_max=pitch_max,
                        blur_threshold=blur_threshold,
                        max_roll=max_roll,
                        min_yaw=min_yaw,
                    )
                    result = await loop.run_in_executor(self.executor, func)
                    return AIResponse(task_id=task_id, success=True, module=module, action=action, data=result)

                elif action == "verify_1to1":
                    if img2 is None:
                        raise ValueError("MISSING_IMAGE_2_FOR_VERIFY_1TO1")
                    check_quality_first = bool(opts.get("checkQualityFirst", opts.get("check_quality_first", False)))
                    threshold = float(opts.get("threshold", FacePipeline.DEFAULT_COSINE_THRESHOLD))
                    func = partial(
                        self.face_pipeline.verify_1to1,
                        img1,
                        img2,
                        check_quality_first=check_quality_first,
                        threshold=threshold,
                    )
                    result = await loop.run_in_executor(self.executor, func)
                    return AIResponse(task_id=task_id, success=True, module=module, action=action, data=result)

                else:
                    raise ValueError(f"UNSUPPORTED_ACTION_FOR_FACE_MODULE: {action}")

            elif module == "ocr":
                if action == "extract_text":
                    func = partial(self.ocr_pipeline.extract_text, img1, options=opts)
                    result = await loop.run_in_executor(self.executor, func)
                    return AIResponse(task_id=task_id, success=True, module=module, action=action, data=result)
                else:
                    raise ValueError(f"UNSUPPORTED_ACTION_FOR_OCR_MODULE: {action}")

            elif module == "spatial":
                if action in ("count_people", "people_count", "count_vehicles", "vehicle_count", "count", "count_objects"):
                    default_target = "vehicle" if "vehicle" in action else "person"
                    target_cls = str(opts.get("targetClass", opts.get("target_class", default_target)))
                    conf_thresh = float(opts.get("confidenceThreshold", opts.get("confidence_threshold", 0.40)))
                    roi_poly = opts.get("roiPolygon", opts.get("roi_polygon", None))
                    roi_mode = str(opts.get("roiMode", opts.get("roi_mode", "feet")))
                    draw_vis = bool(opts.get("drawVisual", opts.get("draw_visual", True)))

                    func = partial(
                        self.spatial_pipeline.count_objects,
                        img1,
                        confidence_threshold=conf_thresh,
                        target_class=target_cls,
                        roi_polygon=roi_poly,
                        roi_mode=roi_mode,
                        draw_visual=draw_vis,
                    )
                    result = await loop.run_in_executor(self.executor, func)
                    return AIResponse(task_id=task_id, success=True, module=module, action=action, data=result)
                else:
                    raise ValueError(f"UNSUPPORTED_ACTION_FOR_SPATIAL_MODULE: {action}")

            elif module == "parking":
                if action in ("occupancy", "check_occupancy", "parking_occupancy"):
                    slots = opts.get("slots") or []
                    normalized = bool(opts.get("normalized", False))
                    conf_thresh = float(opts.get("confidenceThreshold", opts.get("confidence_threshold", 0.40)))
                    overlap_thresh = float(opts.get("overlapThreshold", opts.get("overlap_threshold", 0.30)))
                    draw_vis = bool(opts.get("drawVisual", opts.get("draw_visual", True)))

                    func = partial(
                        self.parking_pipeline.check_occupancy,
                        img1,
                        slots,
                        normalized=normalized,
                        confidence_threshold=conf_thresh,
                        overlap_threshold=overlap_thresh,
                        draw_visual=draw_vis,
                    )
                    result = await loop.run_in_executor(self.executor, func)
                    return AIResponse(task_id=task_id, success=True, module=module, action=action, data=result)
                else:
                    raise ValueError(f"UNSUPPORTED_ACTION_FOR_PARKING_MODULE: {action}")

            else:
                raise ValueError(f"UNSUPPORTED_MODULE: {module}")

        except Exception as exc:
            logger.exception("Error processing frame task_id=%s", task_id)
            return AIResponse(
                task_id=task_id,
                success=False,
                module=module,
                action=action,
                data=None,
                error=str(exc),
            )

    async def dispatch_audio(
        self,
        task_id: str,
        action: str,
        audio_bytes: bytes,
        options: Optional[Dict[str, Any]] = None,
    ) -> AIResponse:
        """Run STT inference on raw audio bytes in ThreadPoolExecutor."""
        loop = asyncio.get_running_loop()
        opts = options or {}
        try:
            if action not in ("transcribe", "translate"):
                raise ValueError(f"UNSUPPORTED_ACTION_FOR_STT_MODULE: {action}")

            language = opts.get("language", "th")
            task = opts.get("task", action)
            vad_filter = bool(opts.get("vadFilter", opts.get("vad_filter", True)))
            beam_size = int(opts.get("beamSize", opts.get("beam_size", 1)))
            word_timestamps = bool(opts.get("wordTimestamps", opts.get("word_timestamps", False)))

            func = partial(
                self.stt_pipeline.transcribe,
                audio_bytes,
                language=language,
                task=task,
                vad_filter=vad_filter,
                beam_size=beam_size,
                word_timestamps=word_timestamps,
            )
            result = await loop.run_in_executor(self.executor, func)
            return AIResponse(task_id=task_id, success=True, module="stt", action=action, data=result)
        except Exception as exc:
            logger.exception("Error processing audio task_id=%s", task_id)
            return AIResponse(
                task_id=task_id,
                success=False,
                module="stt",
                action=action,
                data=None,
                error=str(exc),
            )

    @staticmethod
    def build_llm_messages(
        prompt: Optional[str] = None,
        messages: Optional[list] = None,
        system_prompt: Optional[str] = None,
    ) -> list:
        built: list = []
        if system_prompt:
            built.append({"role": "system", "content": system_prompt})
        if messages:
            for msg in messages:
                if isinstance(msg, dict) and msg.get("role") and "content" in msg:
                    built.append(msg)
        if prompt:
            built.append({"role": "user", "content": prompt})
        if not built:
            raise ValueError("MISSING_LLM_INPUT: either 'prompt' or 'messages' must be provided")
        return built

    async def dispatch_llm(
        self,
        task_id: str,
        action: str,
        messages: list,
        options: Optional[Dict[str, Any]] = None,
    ) -> AIResponse:
        """Run async LLM chat completion against Ollama / LM Studio / OpenAI-compatible server."""
        opts = options or {}
        try:
            if action not in ("chat", "complete"):
                raise ValueError(f"UNSUPPORTED_ACTION_FOR_LLM_MODULE: {action}")

            result = await self.llm_pipeline.chat(
                messages=messages,
                model=opts.get("model"),
                temperature=float(opts.get("temperature", 0.7)),
                max_tokens=opts.get("maxTokens", opts.get("max_tokens")),
                response_format=opts.get("responseFormat", opts.get("response_format")),
                tools=opts.get("tools"),
                think=opts.get("think"),
                strip_think=bool(opts.get("stripThink", opts.get("strip_think", False))),
                plain_text=bool(opts.get("plainText", opts.get("plain_text", False))),
                keep_alive=opts.get("keepAlive", opts.get("keep_alive")),
                api_mode=opts.get("apiMode", opts.get("api_mode", "auto")),
                base_url=opts.get("baseUrl", opts.get("base_url")),
                api_key=opts.get("apiKey", opts.get("api_key")),
            )
            return AIResponse(task_id=task_id, success=True, module="llm", action=action, data=result)
        except Exception as exc:
            logger.exception("Error processing LLM task_id=%s", task_id)
            return AIResponse(
                task_id=task_id,
                success=False,
                module="llm",
                action=action,
                data=None,
                error=str(exc),
            )

    async def dispatch_voice(
        self,
        task_id: str,
        audio_bytes: bytes,
        messages: Optional[list] = None,
        options: Optional[Dict[str, Any]] = None,
    ) -> AIResponse:
        """Run STT (Whisper) followed by LLM Chat in a single combined pipeline."""
        loop = asyncio.get_running_loop()
        opts = options or {}
        start_ts = time.perf_counter()
        try:
            # Step 1: Speech-to-Text
            stt_func = partial(
                self.stt_pipeline.transcribe,
                audio_bytes,
                language=opts.get("language", "th"),
                task="transcribe",
                vad_filter=bool(opts.get("vadFilter", opts.get("vad_filter", True))),
                beam_size=int(opts.get("beamSize", opts.get("beam_size", 1))),
                word_timestamps=False,
            )
            stt_result = await loop.run_in_executor(self.executor, stt_func)
            transcript = (stt_result.get("text") or "").strip()
            if not transcript:
                raise ValueError("EMPTY_SPEECH_TRANSCRIPT: no speech detected in audio")

            # Step 2: LLM Chat
            llm_messages = self.build_llm_messages(
                prompt=transcript,
                messages=messages,
                system_prompt=opts.get("systemPrompt", opts.get("system_prompt")),
            )
            llm_result = await self.llm_pipeline.chat(
                messages=llm_messages,
                model=opts.get("model"),
                temperature=float(opts.get("temperature", 0.7)),
                max_tokens=opts.get("maxTokens", opts.get("max_tokens")),
                response_format=opts.get("responseFormat", opts.get("response_format")),
                tools=opts.get("tools"),
                think=opts.get("think"),
                strip_think=bool(opts.get("stripThink", opts.get("strip_think", True))),
                plain_text=bool(opts.get("plainText", opts.get("plain_text", True))),
                keep_alive=opts.get("keepAlive", opts.get("keep_alive")),
                api_mode=opts.get("apiMode", opts.get("api_mode", "auto")),
                base_url=opts.get("baseUrl", opts.get("base_url")),
                api_key=opts.get("apiKey", opts.get("api_key")),
            )

            total_ms = round((time.perf_counter() - start_ts) * 1000.0, 2)
            stt_ms = stt_result.get("inferenceTimeMs", 0.0)
            llm_ms = llm_result.get("inferenceTimeMs", 0.0)
            reply_text = llm_result.get("content", "")

            return_audio = bool(opts.get("returnAudio", opts.get("return_audio", False)))
            audio_b64 = None
            audio_mime = None
            tts_ms = 0.0
            tts_voice = None
            tts_provider = None

            if return_audio and reply_text:
                tts_res = await self.tts_pipeline.synthesize_base64(
                    text=reply_text,
                    voice=opts.get("voice"),
                    rate=opts.get("rate"),
                    pitch=opts.get("pitch"),
                )
                audio_b64 = tts_res.get("audioBase64")
                audio_mime = tts_res.get("mimeType")
                tts_ms = tts_res.get("inferenceTimeMs", 0.0)
                tts_voice = tts_res.get("voice")
                tts_provider = tts_res.get("provider")
                total_ms = round((time.perf_counter() - start_ts) * 1000.0, 2)

            combined = {
                "transcript": transcript,
                "reply": reply_text,
                "content": reply_text,
                "audioBase64": audio_b64,
                "audio_base64": audio_b64,
                "audioMimeType": audio_mime,
                "audio_mime_type": audio_mime,
                "ttsVoice": tts_voice,
                "tts_voice": tts_voice,
                "ttsProvider": tts_provider,
                "tts_provider": tts_provider,
                "language": stt_result.get("language"),
                "durationSec": stt_result.get("durationSec"),
                "duration_sec": stt_result.get("duration_sec"),
                "model": llm_result.get("model"),
                "finishReason": llm_result.get("finishReason"),
                "finish_reason": llm_result.get("finish_reason"),
                "toolCalls": llm_result.get("toolCalls"),
                "tool_calls": llm_result.get("tool_calls"),
                "usage": llm_result.get("usage", {}),
                "sttTimeMs": stt_ms,
                "stt_time_ms": stt_ms,
                "llmTimeMs": llm_ms,
                "llm_time_ms": llm_ms,
                "ttsTimeMs": tts_ms,
                "tts_time_ms": tts_ms,
                "totalTimeMs": total_ms,
                "total_time_ms": total_ms,
            }
            return AIResponse(task_id=task_id, success=True, module="llm", action="voice", data=combined)
        except Exception as exc:
            logger.exception("Error processing voice-to-LLM task_id=%s", task_id)
            return AIResponse(
                task_id=task_id,
                success=False,
                module="llm",
                action="voice",
                data=None,
                error=str(exc),
            )

    async def dispatch_tts(
        self,
        task_id: str,
        action: str,
        text: str,
        options: Optional[Dict[str, Any]] = None,
    ) -> AIResponse:
        """Synthesize text to Base64 MP3 audio using TTSPipeline."""
        opts = options or {}
        try:
            if action not in ("synthesize", "speak"):
                raise ValueError(f"UNSUPPORTED_ACTION_FOR_TTS_MODULE: {action}")

            result = await self.tts_pipeline.synthesize_base64(
                text=text,
                voice=opts.get("voice"),
                rate=opts.get("rate"),
                pitch=opts.get("pitch"),
            )
            return AIResponse(task_id=task_id, success=True, module="tts", action=action, data=result)
        except Exception as exc:
            logger.exception("Error processing TTS task_id=%s", task_id)
            return AIResponse(
                task_id=task_id,
                success=False,
                module="tts",
                action=action,
                data=None,
                error=str(exc),
            )

