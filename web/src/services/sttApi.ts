import { ApiResponse, STTData, STTOptions } from '../types';
import { getApiBaseUrl, getAuthHeaders } from './client';

export async function transcribeAudioUrl(
  audioUrl: string,
  options: STTOptions = {}
): Promise<ApiResponse<STTData>> {
  const res = await fetch(`${getApiBaseUrl()}/api/v1/stt/transcribe`, {
    method: 'POST',
    headers: getAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      module: 'stt',
      action: options.task || 'transcribe',
      audioUrl,
      options: {
        language: options.language ?? 'th',
        task: options.task ?? 'transcribe',
        vadFilter: options.vadFilter ?? true,
      },
    }),
  });
  return res.json();
}

export async function uploadAndTranscribeAudio(
  file: Blob | File,
  filename: string,
  options: STTOptions = {}
): Promise<ApiResponse<STTData>> {
  const formData = new FormData();
  formData.append('file', file, filename);
  formData.append('language', options.language ?? 'th');
  formData.append('task', options.task ?? 'transcribe');
  formData.append('vadFilter', String(options.vadFilter ?? true));

  const res = await fetch(`${getApiBaseUrl()}/api/v1/stt/upload`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: formData,
  });
  return res.json();
}
