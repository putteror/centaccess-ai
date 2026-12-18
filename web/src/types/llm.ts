export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMOptions {
  model?: string;
  systemPrompt?: string;
  temperature?: number;
  baseUrl?: string;
  think?: boolean;
  plainText?: boolean;
  keepAlive?: number | string;
}

export interface VoiceLlmData {
  transcript: string;
  reply: string;
  content: string;
  language: string;
  durationSec: number;
  model: string;
  sttTimeMs: number;
  llmTimeMs: number;
  totalTimeMs: number;
}

export interface LLMData {
  content: string;
  model: string;
  finishReason?: string;
  usage?: Record<string, any>;
  inferenceTimeMs: number;
}

export interface LLMModelsResponse {
  success: boolean;
  baseUrl: string;
  defaultModel: string;
  models: Array<{ id: string; [key: string]: any }>;
  error?: string;
}
