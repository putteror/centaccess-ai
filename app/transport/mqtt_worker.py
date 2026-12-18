import asyncio
import logging
import time
import uuid
from typing import Any, Dict, Optional
import aiomqtt
import orjson

from app.config import settings
from app.dispatcher import Dispatcher
from app.schemas import AIRequest

logger = logging.getLogger(__name__)
_active_client: Optional[aiomqtt.Client] = None


async def publish_mqtt(topic: str, payload: Dict[str, Any]) -> bool:
    """Publish JSON payload to MQTT if the worker is currently connected."""
    client = _active_client
    if client is None:
        return False
    try:
        await client.publish(topic, payload=orjson.dumps(payload), qos=1)
        return True
    except Exception as exc:
        logger.warning("Failed to publish stream result to '%s': %s", topic, exc)
        return False


async def handle_mqtt_message(
    client: aiomqtt.Client,
    message: aiomqtt.Message,
    dispatcher: Dispatcher,
) -> None:
    """
    Process a single MQTT message asynchronously without blocking the subscriber loop.
    Supports dedicated endpoints:
    - ai/face-compare       -> defaults to module: face, action: verify_1to1
    - ai/face-verification  -> defaults to module: face, action: check_quality
    """
    topic_str = str(message.topic)

    # Avoid processing our own result messages if wildcard subscription is used
    if "/results" in topic_str:
        return

    start_time = time.perf_counter()

    try:
        payload_data = orjson.loads(message.payload)
    except Exception as exc:
        logger.error("Invalid JSON payload on topic '%s': %s", topic_str, exc)
        return

    if not isinstance(payload_data, dict):
        logger.error("Payload on topic '%s' must be a JSON object", topic_str)
        return

    # Auto-infer module and action from topic path (e.g. ai/face/verification, ai/face/compare, ai/ocr/extract)
    if "face/compare" in topic_str or "face-compare" in topic_str:
        payload_data.setdefault("module", "face")
        payload_data.setdefault("action", "verify_1to1")
    elif "face/verification" in topic_str or "face-verification" in topic_str:
        payload_data.setdefault("module", "face")
        payload_data.setdefault("action", "check_quality")
    elif "ocr/extract" in topic_str or "/ocr" in topic_str:
        payload_data.setdefault("module", "ocr")
        payload_data.setdefault("action", "extract_text")
    elif "parking" in topic_str:
        payload_data.setdefault("module", "parking")
        payload_data.setdefault("action", "occupancy")
    elif "spatial" in topic_str:
        payload_data.setdefault("module", "spatial")
        if "vehicle" in topic_str:
            payload_data.setdefault("action", "count_vehicles")
        else:
            payload_data.setdefault("action", "count_people")

    # Auto-generate task_id if not provided
    if not payload_data.get("task_id") and not payload_data.get("taskId"):
        tid = f"task-{uuid.uuid4().hex[:10]}"
        payload_data["task_id"] = tid
        payload_data["taskId"] = tid

    try:
        req = AIRequest.model_validate(payload_data)
    except Exception as exc:
        logger.error("Invalid AIRequest on topic '%s': %s", topic_str, exc)
        return

    logger.info(
        "📥 [MQTT IN]  topic: %s | task: %s | action: %s.%s",
        topic_str,
        req.task_id,
        req.module,
        req.action,
    )

    resp = await dispatcher.dispatch(req)

    # Default response topic matching request path
    if req.target_response_topic:
        target_topic = req.target_response_topic
    elif "face/compare" in topic_str or "face-compare" in topic_str:
        target_topic = f"ai/face/compare/results/{req.task_id}"
    elif "face/verification" in topic_str or "face-verification" in topic_str:
        target_topic = f"ai/face/verification/results/{req.task_id}"
    elif "ocr" in topic_str:
        target_topic = f"ai/ocr/extract/results/{req.task_id}"
    elif "parking" in topic_str:
        target_topic = f"ai/parking/occupancy/results/{req.task_id}"
    elif "spatial" in topic_str:
        target_topic = f"ai/spatial/people-count/results/{req.task_id}"
    else:
        target_topic = f"ai/results/{req.task_id}"

    elapsed_ms = (time.perf_counter() - start_time) * 1000.0
    if resp.success:
        if isinstance(resp.data, dict) and "passed" in resp.data:
            status_str = "PASS" if resp.data["passed"] else f"FAIL ({resp.data.get('reason', 'rejected')})"
        elif isinstance(resp.data, dict) and "matched" in resp.data:
            status_str = "MATCH" if resp.data["matched"] else "NOT_MATCH"
        else:
            status_str = "OK"
    else:
        status_str = f"ERROR ({resp.error or 'unknown'})"

    try:
        out_bytes = orjson.dumps(resp.model_dump())
        await client.publish(target_topic, payload=out_bytes, qos=1)
        logger.info(
            "📤 [MQTT OUT] topic: %s | task: %s | result: %s | took: %.1fms",
            target_topic,
            req.task_id,
            status_str,
            elapsed_ms,
        )
    except Exception as exc:
        logger.error(
            "❌ [MQTT OUT ERROR] Failed to publish for task_id=%s to topic '%s': %s",
            req.task_id,
            target_topic,
            exc,
        )


DEFAULT_SUBSCRIBE_TOPICS = [
    "$share/ai_workers/ai/face/compare",
    "$share/ai_workers/ai/face/verification",
    "$share/ai_workers/ai/ocr/#",
    "$share/ai_workers/ai/spatial/#",
    "$share/ai_workers/ai/parking/#",
    "$share/ai_workers/ai/tasks/#",
]


async def mqtt_worker(dispatcher: Dispatcher) -> None:
    """
    Persistent MQTT v5 subscriber & publisher loop with automatic 3-second backoff reconnect.
    """
    background_tasks: set[asyncio.Task] = set()

    while True:
        try:
            client_id = settings.MQTT_CLIENT_ID or f"centaccess-ai-{uuid.uuid4().hex[:8]}"
            logger.info(
                "Connecting to MQTT v5 broker at %s:%s (client_id: %s)...",
                settings.MQTT_BROKER_HOST,
                settings.MQTT_BROKER_PORT,
                client_id,
            )
            username = settings.MQTT_USERNAME if settings.MQTT_USERNAME else None
            password = settings.MQTT_PASSWORD if settings.MQTT_PASSWORD else None
            proto = (
                aiomqtt.ProtocolVersion.V5
                if settings.MQTT_PROTOCOL_VERSION.lower() == "v5"
                else aiomqtt.ProtocolVersion.V311
            )

            async with aiomqtt.Client(
                hostname=settings.MQTT_BROKER_HOST,
                port=settings.MQTT_BROKER_PORT,
                username=username,
                password=password,
                identifier=client_id,
                protocol=proto,
            ) as client:
                global _active_client
                _active_client = client
                try:
                    # Use DEFAULT_SUBSCRIBE_TOPICS built into code; only override if explicitly provided in env
                    if settings.MQTT_SUBSCRIBE_TOPIC:
                        raw_topics = [
                            t.strip()
                            for t in settings.MQTT_SUBSCRIBE_TOPIC.split(",")
                            if t.strip()
                        ]
                        topics = []
                        for t in raw_topics:
                            # Auto-heal: If Docker compose stripped $share (e.g. /ai_workers/...) restore $share
                            if t.startswith("/ai_workers/"):
                                t = "$share" + t
                            topics.append(t)
                    else:
                        topics = DEFAULT_SUBSCRIBE_TOPICS

                    for topic in topics:
                        await client.subscribe(topic, qos=1)
                        logger.info("Subscribed to MQTT topic: %s", topic)

                    async for message in client.messages:
                        task = asyncio.create_task(
                            handle_mqtt_message(client, message, dispatcher)
                        )
                        background_tasks.add(task)
                        task.add_done_callback(background_tasks.discard)
                finally:
                    _active_client = None

        except asyncio.CancelledError:
            logger.info("MQTT worker cancelled; cleaning up background tasks...")
            for task in list(background_tasks):
                task.cancel()
            if background_tasks:
                await asyncio.gather(*background_tasks, return_exceptions=True)
            raise
        except aiomqtt.MqttError as exc:
            logger.warning(
                "MQTT connection error (%s). Reconnecting in 3 seconds...", exc
            )
            await asyncio.sleep(3)
        except Exception as exc:
            logger.exception(
                "Unexpected error in MQTT worker (%s). Retrying in 3 seconds...", exc
            )
            await asyncio.sleep(3)

