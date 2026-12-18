import { ApiResponse, LLMData, LLMMessage, LLMModelsResponse, LLMOptions, VoiceLlmData } from '../types';
import { getApiBaseUrl, getAuthHeaders, appendAuthToken } from './client';

export async function fetchLlmModels(baseUrl?: string): Promise<LLMModelsResponse> {
  const query = baseUrl ? `?baseUrl=${encodeURIComponent(baseUrl)}` : '';
  const res = await fetch(`${getApiBaseUrl()}/api/v1/llm/models${query}`, {
    headers: getAuthHeaders(),
  });
  return res.json();
}

export async function sendLlmChat(
  messages: LLMMessage[],
  options: LLMOptions = {}
): Promise<ApiResponse<LLMData>> {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/llm/chat`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      module: 'llm',
      action: 'chat',
      messages,
      options,
    }),
  });
  return res.json();
}

export async function streamLlmChat(
  messages: LLMMessage[],
  options: LLMOptions = {},
  onDelta: (token: string) => void
): Promise<void> {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/llm/chat/stream`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      module: 'llm',
      action: 'chat',
      messages,
      options,
    }),
  });

  if (!res.ok || !res.body) {
    throw new Error(`HTTP ${res.status}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const dataStr = trimmed.slice(5).trim();
      if (dataStr === '[DONE]') return;
      try {
        const parsed = JSON.parse(dataStr);
        const delta = parsed?.choices?.[0]?.delta?.content;
        if (typeof delta === 'string') {
          onDelta(delta);
        }
      } catch {
        // ignore partial non-JSON lines
      }
    }
  }
}

export async function sendVoiceChat(
  audioBlob: Blob,
  messages: LLMMessage[],
  options: LLMOptions & { language?: string } = {}
): Promise<ApiResponse<VoiceLlmData>> {
  const formData = new FormData();
  formData.append('file', audioBlob, 'voice.webm');
  formData.append('language', options.language ?? 'th');
  if (messages.length > 0) {
    formData.append('messages', JSON.stringify(messages));
  }
  formData.append(
    'options',
    JSON.stringify({
      model: options.model,
      systemPrompt: options.systemPrompt,
      temperature: options.temperature ?? 0.7,
      baseUrl: options.baseUrl,
      think: options.think,
      plainText: options.plainText ?? true,
      keepAlive: options.keepAlive ?? -1,
    })
  );

  const res = await fetch(`${getApiBaseUrl()}/api/v1/llm/voice`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: formData,
  });
  return res.json();
}

export function getTtsStreamUrl(
  text: string,
  voice: string = 'th-TH-PremwadeeNeural'
): string {
  const params = new URLSearchParams({ text, voice });
  return appendAuthToken(`${getApiBaseUrl()}/api/v1/tts/speak?${params.toString()}`);
}

export async function fetchTtsAudioBlob(
  text: string,
  voice: string = 'th-TH-PremwadeeNeural'
): Promise<Blob> {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/tts/speak`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ text, voice }),
  });
  if (!res.ok) {
    let detail = `TTS HTTP ${res.status}`;
    try {
      const errJson = await res.json();
      if (errJson?.detail) detail = errJson.detail;
    } catch {
      // ignore non-JSON error
    }
    throw new Error(detail);
  }
  return res.blob();
}

export async function fetchTtsReference(): Promise<{
  success: boolean;
  exists: boolean;
  refAudio: string;
  refText: string;
}> {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/tts/reference`, {
    headers: getAuthHeaders(),
  });
  return res.json();
}

export async function saveTtsReference(
  file: Blob | File,
  filename: string,
  refText?: string
): Promise<{
  success: boolean;
  exists: boolean;
  refAudio: string;
  refText: string;
  durationSec?: number;
  detail?: string;
}> {
  const formData = new FormData();
  formData.append('file', file, filename);
  if (refText && refText.trim()) {
    formData.append('refText', refText.trim());
  }
  const res = await fetch(`${getApiBaseUrl()}/api/v1/tts/reference`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: formData,
  });
  return res.json();
}
