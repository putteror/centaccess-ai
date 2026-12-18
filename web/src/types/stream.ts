export type StreamModule = 'spatial' | 'face' | 'parking';

export interface StreamStartPayload {
  streamId: string;
  rtspUrl: string;
  webrtcUrl?: string;
  module: StreamModule;
  action: string;
  intervalSec: number;
  mqttTopic?: string;
  publishVisual?: boolean;
  options?: Record<string, unknown>;
}

export interface StreamStatus {
  streamId: string;
  rtspUrl: string;
  webrtcUrl?: string | null;
  module: StreamModule;
  action: string;
  intervalSec: number;
  mqttTopic: string;
  connected: boolean;
  framesProcessed: number;
  lastProcessedAt?: number | null;
  lastError?: string | null;
  latestResult?: Record<string, unknown> | null;
}
