export const demoMode = import.meta.env.DEV && import.meta.env.VITE_WORKSPACE_MODE !== 'server';

export class WorkspaceError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export async function workspaceRequest<T>(path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch('/api/workspace/' + path, {
      method: body === undefined ? 'GET' : 'POST',
      credentials: 'same-origin',
      ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new WorkspaceError('The workspace is unavailable. Check your connection and retry.', 0);
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new WorkspaceError(data?.error || 'The workspace is unavailable. Please retry.', response.status);
  }
  return data as T;
}
