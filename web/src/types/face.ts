export interface QualityMetrics {
  // camelCase (Standard)
  blurScore?: number;
  rollDeg?: number;
  pitchRatio?: number;
  yawRatio?: number;
  areaRatio?: number;
  detScore?: number;

  // snake_case (Backwards compatibility)
  blur_score?: number;
  roll_deg?: number;
  pitch_ratio?: number;
  yaw_ratio?: number;
  area_ratio?: number;
  det_score?: number;

  cropSize?: [number, number];
  crop_size?: [number, number];

  bbox?: [number, number, number, number];
  landmarks?: number[][];
}

export interface FaceVerificationData {
  passed: boolean;
  reason: string;
  metrics?: QualityMetrics;
  croppedFace?: string;
  cropped_face?: string;
  cropSize?: [number, number];
  crop_size?: [number, number];
  embedding?: number[];
}

export interface FaceCompareData {
  verified: boolean;
  similarity: number;
  threshold: number;
  distanceL2?: number;
  distance_l2?: number;
  reason: string;
}

export interface FaceQualityOptions {
  cropFace: boolean;
  cropType?: string;
  autoAlign?: boolean;
  cropMargin: number;
  minFaceSize: number;
  minCropSize?: number;
  extractEmbedding: boolean;
  pitchMin?: number;
  pitchMax?: number;
  blurThreshold?: number;
  maxRoll?: number;
  minYaw?: number;
}

export interface FaceCompareOptions {
  threshold: number;
  checkQualityFirst: boolean;
}
