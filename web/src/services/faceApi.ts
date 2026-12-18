import { getApiBaseUrl, getAuthHeaders } from './client';
// auth headers included
import { 
  ApiResponse, 
  FaceVerificationData, 
  FaceCompareData, 
  FaceQualityOptions, 
  FaceCompareOptions 
} from '../types';

export async function verifyFaceQuality(
  imageUrl: string,
  options: FaceQualityOptions
): Promise<ApiResponse<FaceVerificationData>> {
  const isAligned = options.autoAlign !== undefined ? options.autoAlign : (options.cropType === 'aligned');
  const taskId = `verify-${Date.now()}`;
  
  const payload = {
    // Dual standard identifiers
    taskId: taskId,
    task_id: taskId,
    module: 'face',
    action: 'check_quality',
    imageUrl: imageUrl,
    image_url: imageUrl,
    options: {
      cropFace: options.cropFace,
      crop_face: options.cropFace,
      cropType: isAligned ? 'aligned' : 'bbox',
      crop_type: isAligned ? 'aligned' : 'bbox',
      autoAlign: isAligned,
      auto_align: isAligned,
      cropMargin: options.cropMargin,
      crop_margin: options.cropMargin,
      minFaceSize: options.minFaceSize,
      min_face_size: options.minFaceSize,
      minCropSize: options.minCropSize ?? 400,
      min_crop_size: options.minCropSize ?? 400,
      extractEmbedding: options.extractEmbedding,
      extract_embedding: options.extractEmbedding,
      pitchMin: options.pitchMin ?? 0.40,
      pitch_min: options.pitchMin ?? 0.40,
      pitchMax: options.pitchMax ?? 2.00,
      pitch_max: options.pitchMax ?? 2.00,
      blurThreshold: options.blurThreshold ?? 18.0,
      blur_threshold: options.blurThreshold ?? 18.0,
      maxRoll: options.maxRoll ?? 15.0,
      max_roll: options.maxRoll ?? 15.0,
      minYaw: options.minYaw ?? 0.50,
      min_yaw: options.minYaw ?? 0.50,
    },
  };

  const res = await fetch(`${getApiBaseUrl()}/api/v1/face/verification`, {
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

export async function compareFaces(
  imageUrl1: string,
  imageUrl2: string,
  options: FaceCompareOptions
): Promise<ApiResponse<FaceCompareData>> {
  const taskId = `compare-${Date.now()}`;

  const payload = {
    // Dual standard identifiers
    taskId: taskId,
    task_id: taskId,
    module: 'face',
    action: 'verify_1to1',
    imageUrl1: imageUrl1,
    image_url_1: imageUrl1,
    imageUrl2: imageUrl2,
    image_url_2: imageUrl2,
    options: {
      threshold: options.threshold,
      checkQualityFirst: options.checkQualityFirst,
      check_quality_first: options.checkQualityFirst,
    },
  };

  const res = await fetch(`${getApiBaseUrl()}/api/v1/face/compare`, {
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
