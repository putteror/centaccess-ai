import asyncio
import json
import uuid
from typing import Any, Dict, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.responses import Response, StreamingResponse

from app.dispatcher import Dispatcher
from app.schemas import AIRequest, AIResponse, StreamStartRequest, StreamSnapshotRequest, TTSSpeakRequest
from app.services import StreamManager
from app.transport.auth import is_ws_authorized, require_api_key

router = APIRouter()
auth_dep = [Depends(require_api_key)]


def _get_dispatcher(request: Request) -> Dispatcher:
    dispatcher: Dispatcher | None = getattr(request.app.state, "dispatcher", None)
    if dispatcher is None:
        raise HTTPException(status_code=503, detail="Dispatcher is not initialized")
    return dispatcher


def _get_stream_manager(request: Request) -> StreamManager:
    manager: StreamManager | None = getattr(request.app.state, "stream_manager", None)
    if manager is None:
        raise HTTPException(status_code=503, detail="StreamManager is not initialized")
    return manager


@router.get("/health")
async def health_check(request: Request) -> Dict[str, Any]:
    dispatcher = _get_dispatcher(request)
    return {
        "status": "ok",
        "pipelines": dispatcher.get_loaded_pipelines(),
    }


@router.post("/api/v1/face/verification", response_model=AIResponse, tags=["Face"], dependencies=auth_dep)
async def face_verification_endpoint(req: AIRequest, request: Request) -> AIResponse:
    """
    Face Quality Gate, embedding extraction, and standardized face cropping.
    Input: single 'image_url' (or 'image_url_1').
    """
    req.module = "face"
    req.action = "check_quality"
    dispatcher = _get_dispatcher(request)
    return await dispatcher.dispatch(req)


@router.post("/api/v1/face/compare", response_model=AIResponse, tags=["Face"], dependencies=auth_dep)
async def face_compare_endpoint(req: AIRequest, request: Request) -> AIResponse:
    """
    1:1 Face Verification comparison between two images.
    Input: 'image_url_1' and 'image_url_2'.
    """
    req.module = "face"
    req.action = "verify_1to1"
    dispatcher = _get_dispatcher(request)
    return await dispatcher.dispatch(req)


@router.post("/api/v1/ocr/extract", response_model=AIResponse, tags=["OCR"], dependencies=auth_dep)
async def ocr_extract_endpoint(req: AIRequest, request: Request) -> AIResponse:
    """
    OCR Text extraction placeholder for PaddleOCR / RapidOCR.
    Input: single 'image_url'.
    """
    req.module = "ocr"
    req.action = "extract_text"
    dispatcher = _get_dispatcher(request)
    return await dispatcher.dispatch(req)


@router.post("/api/v1/spatial/people-count", response_model=AIResponse, tags=["Spatial"], dependencies=auth_dep)
async def spatial_people_count_endpoint(req: AIRequest, request: Request) -> AIResponse:
    """
    Spatial AI: People Counting & Zone Occupancy Detection using YOLOv10n.
    Input: single 'imageUrl' (or 'image_url'), optional 'roiPolygon' & 'confidenceThreshold'.
    """
    req.module = "spatial"
    req.action = "count_people"
    dispatcher = _get_dispatcher(request)
    return await dispatcher.dispatch(req)


@router.post("/api/v1/spatial/vehicle-count", response_model=AIResponse, tags=["Spatial"], dependencies=auth_dep)
async def spatial_vehicle_count_endpoint(req: AIRequest, request: Request) -> AIResponse:
    """
    Spatial AI: Vehicle Counting & Parking Occupancy Detection using YOLOv10n.
    Supports cars, motorcycles, buses, and trucks.
    """
    req.module = "spatial"
    req.action = "count_vehicles"
    dispatcher = _get_dispatcher(request)
    return await dispatcher.dispatch(req)


@router.post("/api/v1/spatial/count", response_model=AIResponse, tags=["Spatial"], dependencies=auth_dep)
async def spatial_generic_count_endpoint(req: AIRequest, request: Request) -> AIResponse:
    """
    Spatial AI: Generic object / entity count (people, vehicles, or all).
    """
    req.module = "spatial"
    if not req.action:
        req.action = "count_objects"
    dispatcher = _get_dispatcher(request)
    return await dispatcher.dispatch(req)


@router.post("/api/v1/parking/occupancy", response_model=AIResponse, tags=["Parking"], dependencies=auth_dep)
async def parking_occupancy_endpoint(req: AIRequest, request: Request) -> AIResponse:
    """
    Parking lot occupancy per slot (YOLOv10n vehicle detection + slot polygons).
    Input: 'imageUrl' and options.slots = [{id, name?, polygon:[[x,y],...]}],
    optional options.normalized (coords 0..1), overlapThreshold, confidenceThreshold.
    Returns total / occupied / free and per-slot status.
    """
    req.module = "parking"
    req.action = "occupancy"
    dispatcher = _get_dispatcher(request)
    return await dispatcher.dispatch(req)


@router.post("/api/v1/stt/transcribe", response_model=AIResponse, tags=["STT"], dependencies=auth_dep)
async def stt_transcribe_endpoint(req: AIRequest, request: Request) -> AIResponse:
    """
    Speech-to-Text transcription using faster-whisper.
    Input: 'audioUrl' (HTTP/HTTPS URL or Base64 Data URI) and optional 'options'.
    """
    req.module = "stt"
    if not req.action or req.action == "check_quality":
        req.action = "transcribe"
    dispatcher = _get_dispatcher(request)
    return await dispatcher.dispatch(req)


@router.post("/api/v1/stt/upload", response_model=AIResponse, tags=["STT"], dependencies=auth_dep)
async def stt_upload_endpoint(
    request: Request,
    file: UploadFile = File(...),
    language: Optional[str] = Form(default="th"),
    task: str = Form(default="transcribe"),
    vadFilter: bool = Form(default=True),
    wordTimestamps: bool = Form(default=False),
) -> AIResponse:
    """
    Speech-to-Text transcription via multipart/form-data audio file upload.
    """
    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="EMPTY_AUDIO_FILE")

    dispatcher = _get_dispatcher(request)
    task_id = f"task-{uuid.uuid4().hex[:10]}"
    return await dispatcher.dispatch_audio(
        task_id=task_id,
        action=task if task in ("transcribe", "translate") else "transcribe",
        audio_bytes=audio_bytes,
        options={
            "language": language,
            "task": task,
            "vadFilter": vadFilter,
            "wordTimestamps": wordTimestamps,
        },
    )


@router.get("/api/v1/llm/models", tags=["LLM"], dependencies=auth_dep)
async def llm_list_models(request: Request, baseUrl: Optional[str] = None) -> Dict[str, Any]:
    """List available models from Ollama / LM Studio / OpenAI-compatible server."""
    dispatcher = _get_dispatcher(request)
    try:
        models = await dispatcher.llm_pipeline.list_models(base_url=baseUrl)
        return {
            "success": True,
            "baseUrl": baseUrl or dispatcher.llm_pipeline._base_url,
            "defaultModel": dispatcher.llm_pipeline._default_model,
            "models": models,
        }
    except Exception as exc:
        return {
            "success": False,
            "baseUrl": baseUrl or dispatcher.llm_pipeline._base_url,
            "defaultModel": dispatcher.llm_pipeline._default_model,
            "models": [],
            "error": str(exc),
        }


@router.post("/api/v1/llm/chat", response_model=AIResponse, tags=["LLM"], dependencies=auth_dep)
async def llm_chat_endpoint(req: AIRequest, request: Request) -> AIResponse:
    """
    Non-streaming LLM chat completion (Ollama / LM Studio / OpenAI-compatible).
    Input: 'prompt' or 'messages', plus optional 'options' (model, systemPrompt, temperature, tools, baseUrl).
    """
    req.module = "llm"
    if not req.action or req.action == "check_quality":
        req.action = "chat"
    dispatcher = _get_dispatcher(request)
    return await dispatcher.dispatch(req)


@router.post("/api/v1/llm/chat/stream", tags=["LLM"], dependencies=auth_dep)
async def llm_chat_stream_endpoint(req: AIRequest, request: Request) -> StreamingResponse:
    """
    Streaming SSE LLM chat completion (token-by-token) from Ollama / LM Studio.
    """
    dispatcher = _get_dispatcher(request)
    opts = req.options or {}
    messages = dispatcher.build_llm_messages(
        prompt=req.prompt,
        messages=req.messages,
        system_prompt=opts.get("systemPrompt", opts.get("system_prompt")),
    )
    stream_gen = dispatcher.llm_pipeline.chat_stream(
        messages=messages,
        model=opts.get("model"),
        temperature=float(opts.get("temperature", 0.7)),
        max_tokens=opts.get("maxTokens", opts.get("max_tokens")),
        think=opts.get("think"),
        keep_alive=opts.get("keepAlive", opts.get("keep_alive")),
        api_mode=opts.get("apiMode", opts.get("api_mode", "auto")),
        base_url=opts.get("baseUrl", opts.get("base_url")),
        api_key=opts.get("apiKey", opts.get("api_key")),
    )
    return StreamingResponse(stream_gen, media_type="text/event-stream")


@router.post("/api/v1/llm/voice", response_model=AIResponse, tags=["LLM"], dependencies=auth_dep)
async def llm_voice_endpoint(
    request: Request,
    file: UploadFile = File(...),
    language: Optional[str] = Form(default="th"),
    model: Optional[str] = Form(default=None),
    systemPrompt: Optional[str] = Form(default=None),
    returnAudio: bool = Form(default=False),
    voice: Optional[str] = Form(default=None),
    messages: Optional[str] = Form(default=None),
    options: Optional[str] = Form(default=None),
) -> AIResponse:
    """
    Combined Voice-to-LLM pipeline:
    1. Transcribe uploaded audio using STT (faster-whisper)
    2. Send transcribed text to LLM (Ollama / LM Studio / Cloud)
    3. Optionally synthesize reply into audioBase64 when returnAudio=true.
    """
    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="EMPTY_AUDIO_FILE")

    parsed_messages = None
    if messages:
        try:
            parsed_messages = json.loads(messages)
        except json.JSONDecodeError as exc:
            raise HTTPException(status_code=400, detail=f"INVALID_MESSAGES_JSON: {exc}") from exc

    parsed_options: Dict[str, Any] = {}
    if options:
        try:
            parsed_options = json.loads(options)
        except json.JSONDecodeError as exc:
            raise HTTPException(status_code=400, detail=f"INVALID_OPTIONS_JSON: {exc}") from exc

    if language is not None:
        parsed_options.setdefault("language", language)
    if model:
        parsed_options.setdefault("model", model)
    if systemPrompt:
        parsed_options.setdefault("systemPrompt", systemPrompt)
    if returnAudio:
        parsed_options.setdefault("returnAudio", True)
    if voice:
        parsed_options.setdefault("voice", voice)

    dispatcher = _get_dispatcher(request)
    task_id = f"task-{uuid.uuid4().hex[:10]}"
    return await dispatcher.dispatch_voice(
        task_id=task_id,
        audio_bytes=audio_bytes,
        messages=parsed_messages,
        options=parsed_options,
    )


@router.post("/api/v1/tts/synthesize", response_model=AIResponse, tags=["TTS"], dependencies=auth_dep)
async def tts_synthesize_endpoint(req: AIRequest, request: Request) -> AIResponse:
    """
    Text-to-Speech synthesis returning Base64 MP3 Data URI (Dual Transport compatible with MQTT).
    Input: 'text' (or 'prompt') and optional 'options' (voice, rate, pitch).
    """
    req.module = "tts"
    if not req.action or req.action == "check_quality":
        req.action = "synthesize"
    dispatcher = _get_dispatcher(request)
    return await dispatcher.dispatch(req)


@router.post("/api/v1/tts/speak", tags=["TTS"], dependencies=auth_dep)
async def tts_speak_endpoint(req: TTSSpeakRequest, request: Request) -> StreamingResponse:
    """
    Text-to-Speech synthesis streaming raw audio/mpeg MP3 chunks as they are generated.
    """
    dispatcher = _get_dispatcher(request)
    stream_gen = dispatcher.tts_pipeline.synthesize_stream(
        text=req.text,
        voice=req.voice,
        rate=req.rate,
        pitch=req.pitch,
    )
    try:
        first_chunk = await anext(stream_gen, None)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    if not first_chunk:
        raise HTTPException(status_code=500, detail="TTS_EMPTY_AUDIO")

    async def _chained_stream():
        yield first_chunk
        async for chunk in stream_gen:
            yield chunk

    return StreamingResponse(_chained_stream(), media_type=dispatcher.tts_pipeline.output_media_type)


@router.get("/api/v1/tts/reference", tags=["TTS"], dependencies=auth_dep)
async def tts_get_reference(request: Request) -> Dict[str, Any]:
    """Get current F5-TTS-Thai reference voice status and transcript."""
    dispatcher = _get_dispatcher(request)
    return {"success": True, **dispatcher.tts_pipeline.get_reference_info()}


@router.post("/api/v1/tts/reference", tags=["TTS"], dependencies=auth_dep)
async def tts_save_reference(
    request: Request,
    file: UploadFile = File(...),
    refText: Optional[str] = Form(default=None),
) -> Dict[str, Any]:
    """
    Upload or record a reference voice (webm/mp3/wav/m4a), convert to 24kHz mono WAV,
    and save its transcript (auto-transcribed via STT if refText is omitted).
    """
    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="EMPTY_AUDIO_FILE")

    dispatcher = _get_dispatcher(request)
    final_ref_text = (refText or "").strip()

    if not final_ref_text:
        if not dispatcher.stt_pipeline.is_ready():
            raise HTTPException(status_code=400, detail="MISSING_REF_TEXT: please provide refText")
        loop = asyncio.get_running_loop()
        stt_res = await loop.run_in_executor(
            dispatcher.executor,
            lambda: dispatcher.stt_pipeline.transcribe(audio_bytes, language="th", beam_size=1),
        )
        final_ref_text = (stt_res.get("text") or "").strip()
        if not final_ref_text:
            raise HTTPException(status_code=400, detail="EMPTY_SPEECH_IN_REFERENCE_AUDIO")

    info = await asyncio.to_thread(dispatcher.tts_pipeline.save_reference_audio, audio_bytes, final_ref_text)
    return {"success": True, **info}


@router.get("/api/v1/tts/speak", tags=["TTS"], dependencies=auth_dep)
async def tts_speak_get_endpoint(
    request: Request,
    text: str,
    voice: Optional[str] = None,
    rate: Optional[str] = None,
    pitch: Optional[str] = None,
) -> StreamingResponse:
    """
    GET streaming MP3 endpoint for instant HTML5 <audio> playback without buffering the full file.
    """
    dispatcher = _get_dispatcher(request)
    stream_gen = dispatcher.tts_pipeline.synthesize_stream(
        text=text,
        voice=voice,
        rate=rate,
        pitch=pitch,
    )
    try:
        first_chunk = await anext(stream_gen, None)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    if not first_chunk:
        raise HTTPException(status_code=500, detail="TTS_EMPTY_AUDIO")

    async def _chained_stream():
        yield first_chunk
        async for chunk in stream_gen:
            yield chunk

    return StreamingResponse(_chained_stream(), media_type=dispatcher.tts_pipeline.output_media_type)


@router.get("/api/v1/tts/reference", tags=["TTS"], dependencies=auth_dep)
async def tts_get_reference(request: Request) -> Dict[str, Any]:
    """Get current F5-TTS-Thai reference voice status and transcript."""
    dispatcher = _get_dispatcher(request)
    return {"success": True, **dispatcher.tts_pipeline.get_reference_info()}


@router.post("/api/v1/tts/reference", tags=["TTS"], dependencies=auth_dep)
async def tts_save_reference(
    request: Request,
    file: UploadFile = File(...),
    refText: Optional[str] = Form(default=None),
) -> Dict[str, Any]:
    """
    Upload or record a reference voice (webm/mp3/wav/m4a), convert to 24kHz mono WAV,
    and save its transcript (auto-transcribed via STT if refText is omitted).
    """
    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="EMPTY_AUDIO_FILE")

    dispatcher = _get_dispatcher(request)
    final_ref_text = (refText or "").strip()

    if not final_ref_text:
        if not dispatcher.stt_pipeline.is_ready():
            raise HTTPException(status_code=400, detail="MISSING_REF_TEXT: please provide refText")
        loop = asyncio.get_running_loop()
        stt_res = await loop.run_in_executor(
            dispatcher.executor,
            lambda: dispatcher.stt_pipeline.transcribe(audio_bytes, language="th", beam_size=1),
        )
        final_ref_text = (stt_res.get("text") or "").strip()
        if not final_ref_text:
            raise HTTPException(status_code=400, detail="EMPTY_SPEECH_IN_REFERENCE_AUDIO")

    info = await asyncio.to_thread(dispatcher.tts_pipeline.save_reference_audio, audio_bytes, final_ref_text)
    return {"success": True, **info}


@router.post("/api/v1/process", response_model=AIResponse, tags=["Generic"], dependencies=auth_dep)
async def process_task(req: AIRequest, request: Request) -> AIResponse:
    """Unified legacy endpoint forwarding tasks to dispatcher."""
    dispatcher = _get_dispatcher(request)
    return await dispatcher.dispatch(req)


# --- Real-time RTSP / Video Stream Endpoints ---


@router.post("/api/v1/streams/start", tags=["Streams"], dependencies=auth_dep)
async def start_stream(req: StreamStartRequest, request: Request) -> Dict[str, Any]:
    """Start (or restart) a real-time RTSP/video stream worker that publishes results to MQTT."""
    manager = _get_stream_manager(request)
    status = await manager.start_stream(req)
    return {"success": True, "stream": status}


@router.post("/api/v1/streams/{stream_id}/stop", tags=["Streams"], dependencies=auth_dep)
async def stop_stream(stream_id: str, request: Request) -> Dict[str, Any]:
    """Stop a running stream worker."""
    manager = _get_stream_manager(request)
    stopped = await manager.stop_stream(stream_id)
    if not stopped:
        raise HTTPException(status_code=404, detail=f"Stream '{stream_id}' not found")
    return {"success": True, "streamId": stream_id}


@router.get("/api/v1/streams", tags=["Streams"], dependencies=auth_dep)
async def list_streams(request: Request) -> Dict[str, Any]:
    """List all active RTSP stream workers and their latest results."""
    manager = _get_stream_manager(request)
    return {"streams": manager.list_streams()}


@router.get("/api/v1/streams/{stream_id}", tags=["Streams"], dependencies=auth_dep)
async def get_stream_status(stream_id: str, request: Request) -> Dict[str, Any]:
    """Get status and latest result for a specific stream."""
    manager = _get_stream_manager(request)
    worker = manager.get_stream(stream_id)
    if worker is None:
        raise HTTPException(status_code=404, detail=f"Stream '{stream_id}' not found")
    return worker.status()


@router.get("/api/v1/streams/{stream_id}/preview", tags=["Streams"], dependencies=auth_dep)
async def get_stream_preview(stream_id: str, request: Request) -> Response:
    """Get latest annotated JPEG frame from an active stream."""
    manager = _get_stream_manager(request)
    worker = manager.get_stream(stream_id)
    if worker is None:
        raise HTTPException(status_code=404, detail=f"Stream '{stream_id}' not found")
    jpg = worker.get_preview_jpeg()
    if jpg is None:
        raise HTTPException(status_code=503, detail="No frame available yet")
    return Response(content=jpg, media_type="image/jpeg")


@router.get("/api/v1/streams/{stream_id}/mjpeg", tags=["Streams"], dependencies=auth_dep)
async def stream_mjpeg(stream_id: str, request: Request) -> StreamingResponse:
    """Live MJPEG preview stream (for <img src=...>) of annotated AI output."""
    manager = _get_stream_manager(request)
    worker = manager.get_stream(stream_id)
    if worker is None:
        raise HTTPException(status_code=404, detail=f"Stream '{stream_id}' not found")

    async def _gen():
        while True:
            if await request.is_disconnected():
                break
            w = manager.get_stream(stream_id)
            if w is None:
                break
            jpg = w.get_preview_jpeg(include_placeholder=True)
            if jpg is not None:
                yield (
                    b"--frame\r\n"
                    b"Content-Type: image/jpeg\r\n\r\n" + jpg + b"\r\n"
                )
            await asyncio.sleep(0.2)

    return StreamingResponse(
        _gen(),
        media_type="multipart/x-mixed-replace; boundary=frame",
    )


@router.websocket("/api/v1/streams/{stream_id}/ws")
async def stream_results_ws(websocket: WebSocket, stream_id: str) -> None:
    """Push real-time AI detection coordinates & metrics over WebSocket for SVG overlay."""
    if not is_ws_authorized(websocket):
        await websocket.close(code=4401)
        return
    manager: StreamManager | None = getattr(websocket.app.state, "stream_manager", None)
    worker = manager.get_stream(stream_id) if manager else None
    if worker is None:
        await websocket.close(code=4404)
        return

    await websocket.accept()
    q = worker.subscribe()
    try:
        if worker._latest_result is not None:
            await websocket.send_json(worker._latest_result)
        while True:
            payload = await q.get()
            await websocket.send_json(payload)
    except (WebSocketDisconnect, Exception):
        pass
    finally:
        worker.unsubscribe(q)


@router.post("/api/v1/streams/snapshot", tags=["Streams"], dependencies=auth_dep)
async def grab_rtsp_snapshot(req: StreamSnapshotRequest, request: Request) -> Dict[str, Any]:
    """Grab one snapshot frame from an RTSP/video URL (useful for setting up ROI / parking slots)."""
    manager = _get_stream_manager(request)
    try:
        data_uri = await manager.grab_snapshot(req.rtsp_url)
        return {"success": True, "imageUrl": data_uri}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))

