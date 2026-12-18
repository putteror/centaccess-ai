import json
import logging
import re
import time
from typing import Any, AsyncIterator, Dict, List, Optional
import httpx

from app.config import settings
from app.pipelines.base import BasePipeline

logger = logging.getLogger(__name__)
_THINK_TAG_RE = re.compile(r"<think>[\s\S]*?</think>\s*", re.IGNORECASE)


def strip_markdown(text: str) -> str:
    """Remove common Markdown formatting (*, **, #, `, bullet markers) for TTS-friendly plain text."""
    text = re.sub(r"```[\s\S]*?```", "", text)
    text = re.sub(r"`([^`]*)`", r"\1", text)
    text = re.sub(r"\*\*([^*]+)\*\*", r"\1", text)
    text = re.sub(r"__([^_]+)__", r"\1", text)
    text = re.sub(r"(?m)^\s{0,3}#{1,6}\s+", "", text)
    text = re.sub(r"(?m)^\s*[\*\-\+]\s+", "", text)
    text = text.replace("*", "")
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


class LLMPipeline(BasePipeline):
    """
    LLM Gateway pipeline supporting both Ollama Native API (/api/chat)
    and OpenAI-compatible APIs (LM Studio, vLLM, OpenAI, Gemini, OpenRouter).
    """

    def __init__(self) -> None:
        self._base_url = settings.LLM_BASE_URL.rstrip("/")
        self._api_key = settings.LLM_API_KEY
        self._default_model = settings.LLM_MODEL
        self._timeout = settings.LLM_TIMEOUT
        self._client: Optional[httpx.AsyncClient] = None

    def _get_client(self) -> httpx.AsyncClient:
        if self._client is None or self._client.is_closed:
            self._client = httpx.AsyncClient(timeout=self._timeout)
        return self._client

    @property
    def name(self) -> str:
        return "llm"

    def is_ready(self) -> bool:
        return bool(self._base_url)

    def info(self) -> Dict[str, Any]:
        return {
            "name": self.name,
            "ready": self.is_ready(),
            "baseUrl": self._base_url,
            "model": self._default_model,
            "mode": "ollama" if self._is_ollama_mode(self._base_url, "auto") else "openai",
        }

    def _build_headers(self, api_key: Optional[str] = None) -> Dict[str, str]:
        headers = {"Content-Type": "application/json"}
        key = api_key or self._api_key
        if key:
            headers["Authorization"] = f"Bearer {key}"
        return headers

    def _resolve_base_url(self, base_url: Optional[str] = None) -> str:
        return (base_url or self._base_url).rstrip("/")

    @staticmethod
    def _is_ollama_mode(resolved_base_url: str, api_mode: Optional[str] = "auto") -> bool:
        if api_mode == "ollama":
            return True
        if api_mode == "openai":
            return False
        lower = resolved_base_url.lower()
        return ":11434" in lower or "/api" in lower

    @staticmethod
    def _ollama_root(resolved_base_url: str) -> str:
        root = resolved_base_url.rstrip("/")
        if root.endswith("/v1"):
            return root[:-3]
        if root.endswith("/api"):
            return root[:-4]
        return root

    async def list_models(
        self,
        base_url: Optional[str] = None,
        api_key: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """Query /v1/models on the configured Ollama / LM Studio / OpenAI server."""
        resolved = self._resolve_base_url(base_url)
        v1_base = resolved if resolved.endswith("/v1") else f"{self._ollama_root(resolved)}/v1"
        url = f"{v1_base}/models"
        client = self._get_client()
        resp = await client.get(url, headers=self._build_headers(api_key), timeout=10.0)
        resp.raise_for_status()
        payload = resp.json()
        return payload.get("data", [])

    async def chat(
        self,
        messages: List[Dict[str, Any]],
        model: Optional[str] = None,
        temperature: float = 0.7,
        max_tokens: Optional[int] = None,
        response_format: Optional[Dict[str, Any]] = None,
        tools: Optional[List[Dict[str, Any]]] = None,
        think: Optional[bool] = None,
        strip_think: bool = False,
        plain_text: bool = False,
        keep_alive: Optional[Any] = None,
        api_mode: Optional[str] = "auto",
        base_url: Optional[str] = None,
        api_key: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Send a non-streaming chat completion request and return unified result."""
        start_ts = time.perf_counter()
        target_model = model or self._default_model
        resolved = self._resolve_base_url(base_url)
        use_ollama = self._is_ollama_mode(resolved, api_mode)
        client = self._get_client()

        if use_ollama:
            url = f"{self._ollama_root(resolved)}/api/chat"
            body: Dict[str, Any] = {
                "model": target_model,
                "messages": messages,
                "stream": False,
                "options": {"temperature": temperature},
            }
            if max_tokens is not None:
                body["options"]["num_predict"] = max_tokens
            if response_format is not None:
                body["format"] = "json" if response_format.get("type") == "json_object" else response_format
            if tools:
                body["tools"] = tools
            if think is not None:
                body["think"] = think
            if keep_alive is not None:
                body["keep_alive"] = keep_alive

            resp = await client.post(url, headers=self._build_headers(api_key), json=body)
            resp.raise_for_status()
            payload = resp.json()

            message = payload.get("message") or {}
            content = message.get("content") or ""
            if strip_think and content:
                content = _THINK_TAG_RE.sub("", content).strip()
            if plain_text and content:
                content = strip_markdown(content)
            finish_reason = payload.get("done_reason") or ("stop" if payload.get("done") else None)
            tool_calls = message.get("tool_calls")
            usage = {
                "prompt_tokens": payload.get("prompt_eval_count", 0),
                "completion_tokens": payload.get("eval_count", 0),
                "total_tokens": payload.get("prompt_eval_count", 0) + payload.get("eval_count", 0),
            }
            used_model = payload.get("model") or target_model
        else:
            url = f"{resolved}/chat/completions"
            body = {
                "model": target_model,
                "messages": messages,
                "temperature": temperature,
                "stream": False,
            }
            if max_tokens is not None:
                body["max_tokens"] = max_tokens
            if response_format is not None:
                body["response_format"] = response_format
            if tools:
                body["tools"] = tools
            if think is not None:
                body["think"] = think

            resp = await client.post(url, headers=self._build_headers(api_key), json=body)
            resp.raise_for_status()
            payload = resp.json()

            choices = payload.get("choices") or []
            first = choices[0] if choices else {}
            message = first.get("message") or {}
            content = message.get("content") or ""
            if strip_think and content:
                content = _THINK_TAG_RE.sub("", content).strip()
            if plain_text and content:
                content = strip_markdown(content)
            finish_reason = first.get("finish_reason")
            tool_calls = message.get("tool_calls")
            usage = payload.get("usage") or {}
            used_model = payload.get("model") or target_model

        elapsed_ms = round((time.perf_counter() - start_ts) * 1000.0, 2)

        return {
            "content": content,
            "model": used_model,
            "finishReason": finish_reason,
            "finish_reason": finish_reason,
            "toolCalls": tool_calls,
            "tool_calls": tool_calls,
            "usage": usage,
            "inferenceTimeMs": elapsed_ms,
            "inference_time_ms": elapsed_ms,
        }

    async def chat_stream(
        self,
        messages: List[Dict[str, Any]],
        model: Optional[str] = None,
        temperature: float = 0.7,
        max_tokens: Optional[int] = None,
        think: Optional[bool] = None,
        keep_alive: Optional[Any] = None,
        api_mode: Optional[str] = "auto",
        base_url: Optional[str] = None,
        api_key: Optional[str] = None,
    ) -> AsyncIterator[str]:
        """Stream SSE tokens from Ollama (/api/chat) or OpenAI-compatible (/chat/completions)."""
        target_model = model or self._default_model
        resolved = self._resolve_base_url(base_url)
        use_ollama = self._is_ollama_mode(resolved, api_mode)
        client = self._get_client()

        if use_ollama:
            url = f"{self._ollama_root(resolved)}/api/chat"
            body: Dict[str, Any] = {
                "model": target_model,
                "messages": messages,
                "stream": True,
                "options": {"temperature": temperature},
            }
            if max_tokens is not None:
                body["options"]["num_predict"] = max_tokens
            if think is not None:
                body["think"] = think
            if keep_alive is not None:
                body["keep_alive"] = keep_alive

            async with client.stream(
                "POST",
                url,
                headers=self._build_headers(api_key),
                json=body,
            ) as resp:
                resp.raise_for_status()
                async for line in resp.aiter_lines():
                    if not line:
                        continue
                    try:
                        chunk = json.loads(line)
                    except json.JSONDecodeError:
                        continue
                    delta_text = (chunk.get("message") or {}).get("content", "")
                    if delta_text:
                        sse_payload = {"choices": [{"delta": {"content": delta_text}}]}
                        yield f"data: {json.dumps(sse_payload, ensure_ascii=False)}\n\n"
                    if chunk.get("done"):
                        yield "data: [DONE]\n\n"
                        break
        else:
            url = f"{resolved}/chat/completions"
            body = {
                "model": target_model,
                "messages": messages,
                "temperature": temperature,
                "stream": True,
            }
            if max_tokens is not None:
                body["max_tokens"] = max_tokens
            if think is not None:
                body["think"] = think

            async with client.stream(
                "POST",
                url,
                headers=self._build_headers(api_key),
                json=body,
            ) as resp:
                resp.raise_for_status()
                async for line in resp.aiter_lines():
                    if line:
                        yield f"{line}\n\n"
