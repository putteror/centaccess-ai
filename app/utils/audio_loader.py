import base64
from app.utils.image_loader import get_http_client


async def load_audio(source: str) -> bytes:
    """
    Fetch audio bytes from HTTP/HTTPS URL or decode from raw/data-URI Base64 string.
    """
    if not source or not source.strip():
        raise ValueError("EMPTY_AUDIO_SOURCE")

    source = source.strip()

    if source.startswith(("http://", "https://")):
        client = get_http_client()
        response = await client.get(source, timeout=30.0)
        response.raise_for_status()
        if not response.content:
            raise ValueError("EMPTY_AUDIO_RESPONSE")
        return response.content

    if source.startswith("data:") and "," in source:
        _, b64_data = source.split(",", 1)
    else:
        b64_data = source

    try:
        audio_bytes = base64.b64decode(b64_data)
    except Exception as exc:
        raise ValueError(f"INVALID_BASE64_AUDIO: {exc}") from exc

    if not audio_bytes:
        raise ValueError("EMPTY_AUDIO_BYTES")

    return audio_bytes
