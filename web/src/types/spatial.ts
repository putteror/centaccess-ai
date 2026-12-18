export interface SpatialDetection {
  bbox: [number, number, number, number]; // [x, y, w, h]
  confidence: number;
  classId?: number;
  class_id?: number;
  className?: string;
  class_name?: string;
  inRoi: boolean;
  in_roi?: boolean;
}

export interface SpatialCountData {
  totalCount: number;
  total_count?: number;
  inRoiCount: number;
  in_roi_count?: number;
  hasRoi?: boolean;
  has_roi?: boolean;
  classCounts?: Record<string, number>;
  class_counts?: Record<string, number>;
  detections: SpatialDetection[];
  annotatedImage?: string; // Base64 data URL
  annotated_image?: string;
  model?: string;
}

export interface SpatialCountOptions {
  confidenceThreshold: number;
  targetClass?: string;
  roiPolygon?: [number, number][]; // [[x, y], [x, y], ...]
  roiMode?: 'feet' | 'center';
  drawVisual?: boolean;
}

