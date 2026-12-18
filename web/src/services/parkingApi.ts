import { getApiBaseUrl, getAuthHeaders } from './client';
// auth headers included
import { ApiResponse, ParkingOccupancyData, ParkingOccupancyOptions } from '../types';

export async function checkParkingOccupancy(
  imageUrl: string,
  options: ParkingOccupancyOptions
): Promise<ApiResponse<ParkingOccupancyData>> {
  const taskId = `parking-${Date.now()}`;

  const payload = {
    taskId,
    task_id: taskId,
    module: 'parking',
    action: 'occupancy',
    imageUrl,
    image_url: imageUrl,
    options: {
      slots: options.slots,
      normalized: options.normalized ?? true,
      confidenceThreshold: options.confidenceThreshold ?? 0.4,
      confidence_threshold: options.confidenceThreshold ?? 0.4,
      overlapThreshold: options.overlapThreshold ?? 0.3,
      overlap_threshold: options.overlapThreshold ?? 0.3,
      drawVisual: options.drawVisual ?? true,
      draw_visual: options.drawVisual ?? true,
    },
  };

  const res = await fetch(`${getApiBaseUrl()}/api/v1/parking/occupancy`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errorJson = await res.json().catch(() => ({}));
    throw new Error(errorJson.error || errorJson.detail || `HTTP ${res.status}`);
  }

  return res.json();
}

export async function grabRtspSnapshot(rtspUrl: string): Promise<{ success: boolean; imageUrl: string }> {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/streams/snapshot`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ rtspUrl }),
  });
  if (!res.ok) {
    const errorJson = await res.json().catch(() => ({}));
    throw new Error(errorJson.detail || `HTTP ${res.status}`);
  }
  return res.json();
}

export async function startParkingStream(
  streamId: string,
  rtspUrl: string,
  intervalSec: number,
  options: ParkingOccupancyOptions
): Promise<unknown> {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/streams/start`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      streamId,
      rtspUrl,
      module: 'parking',
      action: 'occupancy',
      intervalSec,
      options: {
        slots: options.slots,
        normalized: options.normalized ?? true,
        confidenceThreshold: options.confidenceThreshold ?? 0.4,
        overlapThreshold: options.overlapThreshold ?? 0.3,
        drawVisual: true,
      },
    }),
  });
  if (!res.ok) {
    const errorJson = await res.json().catch(() => ({}));
    throw new Error(errorJson.detail || `HTTP ${res.status}`);
  }
  return res.json();
}

export async function stopStream(streamId: string): Promise<void> {
  await fetch(`${getApiBaseUrl()}/api/v1/streams/${encodeURIComponent(streamId)}/stop`, {
    method: 'POST',
  });
}
