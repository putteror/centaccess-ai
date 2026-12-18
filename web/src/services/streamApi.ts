import { getApiBaseUrl, getAuthHeaders } from './client';
// auth headers included
import { StreamStartPayload, StreamStatus } from '../types';

export async function startStream(
  payload: StreamStartPayload
): Promise<{ success: boolean; stream: StreamStatus }> {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/streams/start`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
  return res.json();
}

export async function stopStreamById(streamId: string): Promise<void> {
  const res = await fetch(
    `${getApiBaseUrl()}/api/v1/streams/${encodeURIComponent(streamId)}/stop`,
    { method: 'POST', headers: getAuthHeaders() }
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
}

export async function listStreams(): Promise<StreamStatus[]> {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/streams`, { headers: getAuthHeaders() });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return data.streams || [];
}

export async function getStreamStatus(streamId: string): Promise<StreamStatus> {
  const res = await fetch(
    `${getApiBaseUrl()}/api/v1/streams/${encodeURIComponent(streamId)}`,
    { headers: getAuthHeaders() }
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
