import { HealthResponse } from '../types';

let customBaseUrl = '';
const API_KEY_STORAGE = 'centaccess_api_key';

export function setApiBaseUrl(url: string) {
  customBaseUrl = url.replace(/\/+$/, '');
}

export function getApiBaseUrl(): string {
  if (customBaseUrl) return customBaseUrl;
  if (typeof window !== 'undefined' && window.location.origin) {
    return window.location.origin;
  }
  return 'http://localhost:8000';
}

export function setApiKey(key: string) {
  if (typeof localStorage !== 'undefined') {
    const trimmed = key.trim();
    if (trimmed) localStorage.setItem(API_KEY_STORAGE, trimmed);
    else localStorage.removeItem(API_KEY_STORAGE);
  }
}

export function getApiKey(): string {
  if (typeof localStorage !== 'undefined') {
    return localStorage.getItem(API_KEY_STORAGE) || '';
  }
  return '';
}

export function getAuthHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const key = getApiKey();
  return key ? { ...extra, 'X-API-Key': key } : { ...extra };
}

export function appendAuthToken(url: string): string {
  const key = getApiKey();
  if (!key) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}token=${encodeURIComponent(key)}`;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch(`${getApiBaseUrl()}/health`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
