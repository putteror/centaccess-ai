from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class LLMMessage(BaseModel):
    role: Literal["system", "user", "assistant", "tool"]
    content: str
    name: Optional[str] = None
    tool_call_id: Optional[str] = Field(default=None, alias="toolCallId")

    model_config = {
        "populate_by_name": True,
    }


class LLMOptions(BaseModel):
    model: Optional[str] = None
    system_prompt: Optional[str] = Field(default=None, alias="systemPrompt")
    temperature: float = 0.7
    max_tokens: Optional[int] = Field(default=None, alias="maxTokens")
    base_url: Optional[str] = Field(default=None, alias="baseUrl")
    response_format: Optional[Dict[str, Any]] = Field(default=None, alias="responseFormat")
    tools: Optional[List[Dict[str, Any]]] = None
    think: Optional[bool] = None
    strip_think: bool = Field(default=False, alias="stripThink")
    plain_text: bool = Field(default=False, alias="plainText")
    keep_alive: Optional[Any] = Field(default=None, alias="keepAlive")
    api_mode: Optional[Literal["auto", "ollama", "openai"]] = Field(default="auto", alias="apiMode")

    model_config = {
        "populate_by_name": True,
    }


class LLMData(BaseModel):
    content: str
    model: str
    finish_reason: Optional[str] = Field(default=None, alias="finishReason")
    tool_calls: Optional[List[Dict[str, Any]]] = Field(default=None, alias="toolCalls")
    usage: Dict[str, Any] = Field(default_factory=dict)
    inference_time_ms: float = Field(alias="inferenceTimeMs")

    model_config = {
        "populate_by_name": True,
    }
