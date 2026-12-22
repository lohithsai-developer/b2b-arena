import { requestAccessKey } from './accessKey';
import { demoMode } from './workspace';

let key = '';
export function forgetEmailKey() {
  key = '';
}

export function emailStatus() {
  return fetch('/api/oauth/status', { headers: key ? { Authorization: 'Bearer ' + key } : {} });
}

export async function emailRequest(path: string, options: RequestInit = {}) {
  if (demoMode && !key) key = await requestAccessKey('email');
  if (demoMode && !key) throw Error('Email relay key required.');
  const response = await fetch(path, {
    ...options,
    headers: { ...options.headers, ...(demoMode ? { Authorization: 'Bearer ' + key } : {}), 'Content-Type': 'application/json' },
  });
  const data = await response.json();
  if (response.status === 401) forgetEmailKey();
  if (!response.ok) throw Error(data.error || 'Email relay unavailable.');
  return data;
}
