import { requestAccessKey } from './accessKey';

let key = '';
export function forgetEmailKey() {
  key = '';
}

export function emailStatus() {
  return fetch('/api/oauth/status', { headers: key ? { Authorization: 'Bearer ' + key } : {} });
}

export async function emailRequest(path: string, options: RequestInit = {}) {
  if (!key) key = await requestAccessKey('email');
  if (!key) throw Error('Email relay key required.');
  const response = await fetch(path, {
    ...options,
    headers: { ...options.headers, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
  });
  const data = await response.json();
  if (response.status === 401) forgetEmailKey();
  if (!response.ok) throw Error(data.error || 'Email relay unavailable.');
  return data;
}
