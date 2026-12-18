export type ParkingPoint = [number, number];

export interface ParkingSlotDef {
  id: string;
  name?: string;
  /** Normalized 0..1 coordinates (resolution independent) */
  polygon: ParkingPoint[];
}

export interface ParkingOccupancyOptions {
  slots: ParkingSlotDef[];
  normalized?: boolean;
  confidenceThreshold?: number;
  overlapThreshold?: number;
  drawVisual?: boolean;
}

export interface ParkingSlotStatus {
  id: string;
  name?: string | null;
  occupied: boolean;
  overlap: number;
  confidence?: number | null;
  vehicleClass?: string | null;
}

export interface ParkingOccupancyData {
  total: number;
  occupied: number;
  free: number;
  slots: ParkingSlotStatus[];
  vehiclesDetected?: number;
  annotatedImage?: string | null;
  model?: string;
}
