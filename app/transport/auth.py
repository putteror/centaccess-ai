import hmac
from typing import Optional

from fastapi import HTTPException, Request, WebSocket

from app.config import settings


def verify_api_key(candidate: Optional[str]) -> bool:
    """
    Validate an API key against settings.API_KEY using constant-time comparison.
    When settings.API_KEY is unset or empty, auth is disabled (open mode).
    """
    expected = (settings.API_KEY or "").strip()
    if not expected:
        return True
    if not candidate:
        return False
    return hmac.compare_digest(candidate.strip(), expected)


def _extract_token(headers, query_params) -> Optional[str]:
    x_key = headers.get("x-api-key")
    if x_key:
        return x_key
    auth = headers.get("authorization", "")
    if auth.lower().startswith("bearer "):
        return auth[7:].strip()
    return query_params.get("token") or query_params.get("apiKey")


async def require_api_key(request: Request) -> None:
    """FastAPI dependency enforcing API_KEY on protected HTTP endpoints."""
    if not (settings.API_KEY or "").strip():
        return
    token = _extract_token(request.headers, request.query_params)
    if not verify_api_key(token):
        raise HTTPException(status_code=401, detail="UNAUTHORIZED: Invalid or missing API key")


def is_ws_authorized(websocket: WebSocket) -> bool:
    """Check API_KEY for WebSocket connections (via query ?token=... or X-API-Key header)."""
    if not (settings.API_KEY or "").strip():
        return True
    token = _extract_token(websocket.headers, websocket.query_params)
    return verify_api_key(token)
