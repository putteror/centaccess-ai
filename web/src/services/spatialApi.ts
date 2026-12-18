import { getApiBaseUrl, getAuthHeaders } from './client';
// auth headers included
import { ApiResponse, SpatialCountData, SpatialCountOptions } from '../types';

export async function countPeople(
  imageUrl: string,
  options: SpatialCountOptions
): Promise<ApiResponse<SpatialCountData>> {
  const taskId = `spatial-${Date.now()}`;

  const payload = {
    taskId: taskId,
    task_id: taskId,
    module: 'spatial',
    action: 'count_people',
    imageUrl: imageUrl,
    image_url: imageUrl,
    options: {
      confidenceThreshold: options.confidenceThreshold,
      confidence_threshold: options.confidenceThreshold,
      targetClass: options.targetClass ?? 'person',
      target_class: options.targetClass ?? 'person',
      roiPolygon: options.roiPolygon,
      roi_polygon: options.roiPolygon,
      roiMode: options.roiMode ?? 'feet',
      roi_mode: options.roiMode ?? 'feet',
      drawVisual: options.drawVisual ?? true,
      draw_visual: options.drawVisual ?? true,
    },
  };

  const res = await fetch(`${getApiBaseUrl()}/api/v1/spatial/people-count`, {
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

export async function countVehicles(
  imageUrl: string,
  options: SpatialCountOptions
): Promise<ApiResponse<SpatialCountData>> {
  const taskId = `spatial-v-${Date.now()}`;

  const payload = {
    taskId: taskId,
    task_id: taskId,
    module: 'spatial',
    action: 'count_vehicles',
    imageUrl: imageUrl,
    image_url: imageUrl,
    options: {
      confidenceThreshold: options.confidenceThreshold,
      confidence_threshold: options.confidenceThreshold,
      targetClass: options.targetClass ?? 'vehicle',
      target_class: options.targetClass ?? 'vehicle',
      roiPolygon: options.roiPolygon,
      roi_polygon: options.roiPolygon,
      roiMode: options.roiMode ?? 'center',
      roi_mode: options.roiMode ?? 'center',
      drawVisual: options.drawVisual ?? true,
      draw_visual: options.drawVisual ?? true,
    },
  };

  const res = await fetch(`${getApiBaseUrl()}/api/v1/spatial/vehicle-count`, {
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

export async function countObjects(
  imageUrl: string,
  options: SpatialCountOptions
): Promise<ApiResponse<SpatialCountData>> {
  const taskId = `spatial-obj-${Date.now()}`;

  const payload = {
    taskId: taskId,
    task_id: taskId,
    module: 'spatial',
    action: 'count_objects',
    imageUrl: imageUrl,
    image_url: imageUrl,
    options: {
      confidenceThreshold: options.confidenceThreshold,
      confidence_threshold: options.confidenceThreshold,
      targetClass: options.targetClass ?? 'all',
      target_class: options.targetClass ?? 'all',
      roiPolygon: options.roiPolygon,
      roi_polygon: options.roiPolygon,
      roiMode: options.roiMode ?? 'center',
      roi_mode: options.roiMode ?? 'center',
      drawVisual: options.drawVisual ?? true,
      draw_visual: options.drawVisual ?? true,
    },
  };

  const res = await fetch(`${getApiBaseUrl()}/api/v1/spatial/count`, {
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

