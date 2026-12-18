import base64
from typing import Optional
import cv2
import httpx
import numpy as np


_http_client: Optional[httpx.AsyncClient] = None


def get_http_client() -> httpx.AsyncClient:
    """Return a persistent httpx.AsyncClient instance for connection pooling."""
    global _http_client
    if _http_client is None or _http_client.is_closed:
        _http_client = httpx.AsyncClient(timeout=10.0, follow_redirects=True)
    return _http_client


async def close_http_client() -> None:
    """Close the persistent httpx.AsyncClient on application shutdown."""
    global _http_client
    if _http_client is not None and not _http_client.is_closed:
        await _http_client.aclose()
        _http_client = None


async def load_image(source: str) -> np.ndarray:
    """
    Fetch image from HTTP/HTTPS/S3/SeaweedFS URL or decode from raw/data-URI Base64 string,
    returning a BGR numpy ndarray.
    """
    if not source or not source.strip():
        raise ValueError("EMPTY_IMAGE_SOURCE")

    source = source.strip()

    if source.startswith(("http://", "https://")):
        client = get_http_client()
        response = await client.get(source)
        response.raise_for_status()
        img_bytes = response.content
    else:
        if source.startswith("data:") and "," in source:
            _, b64_data = source.split(",", 1)
        else:
            b64_data = source
        try:
            img_bytes = base64.b64decode(b64_data)
        except Exception as exc:
            raise ValueError(f"INVALID_BASE64_IMAGE: {exc}") from exc

    img_array = np.frombuffer(img_bytes, np.uint8)
    img = cv2.imdecode(img_array, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("FAILED_TO_DECODE_IMAGE")

    return img

