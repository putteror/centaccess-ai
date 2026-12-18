export interface ApiResponse<T> {
  taskId?: string;
  task_id?: string;
  success: boolean;
  data?: T;
  error?: string;
  errorCode?: string;
  error_code?: string;
}

export interface HealthResponse {
  status: string;
  pipelines?: {
    face?: {
      ready: boolean;
      yunet?: string;
      sface?: string;
    };
    ocr?: {
      ready: boolean;
    };
  };
}
