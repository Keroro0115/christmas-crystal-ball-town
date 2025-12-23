
export interface PerformanceStats {
  fps: number;
  memory: number; // in MB
  drawCalls: number;
  triangles: number;
}

export enum EngineStatus {
  INITIALIZING = 'INITIALIZING',
  RUNNING = 'RUNNING',
  ERROR = 'ERROR',
  LOST = 'CONTEXT_LOST'
}

export interface EngineError {
  message: string;
  code: string;
  isFatal: boolean;
}
