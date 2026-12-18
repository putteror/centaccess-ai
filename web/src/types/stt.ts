export interface STTSegment {
  id: number;
  start: number;
  end: number;
  text: string;
}

export interface STTData {
  text: string;
  language: string;
  languageProbability: number;
  durationSec: number;
  segments: STTSegment[];
  inferenceTimeMs: number;
}

export interface STTOptions {
  language?: string;
  task?: 'transcribe' | 'translate';
  vadFilter?: boolean;
}
