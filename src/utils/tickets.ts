import { requestAccessKey } from './accessKey';

let key = "";
const demo = import.meta.env.DEV && import.meta.env.VITE_WORKSPACE_MODE !== 'server';
export function forgetKey() {
  key = "";
}

export async function ticketRequest(action: string, event: string, payload?: string[] | string | boolean) {
  if (demo && !key) key = await requestAccessKey('staff');
  if (demo && !key) throw Error("Staff key required.");
  const response = await fetch("/api/tickets/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(demo ? { Authorization: "Bearer " + key } : {}) },
    body: JSON.stringify({
      event,
      ...(typeof payload === "string" ? { token: payload } :
        typeof payload === "boolean" ? { enabled: payload } : { ids: payload }),
    }),
  });
  if ([401, 403].includes(response.status)) {
    const data = await response.json().catch(() => null);
    if (data?.result === "scan_disabled") throw Error("Scanning is disabled for this event. Ask an organizer to enable it.");
    forgetKey();
    throw Error(demo ? "Check your staff key and event permissions." : "Sign in again or check your event permissions.");
  }
  if (response.status === 429) throw Error("Too many scans. Wait one minute and retry.");
  if (response.status === 409) throw Error((await response.json()).message || "Ticket conflict. Reissue the pass.");
  if (!response.ok) throw Error("Ticket service unavailable. Retry before continuing.");
  return response.json();
}

export async function setScanPolicy(event: string, enabled: boolean) {
  return (await ticketRequest('scan-policy', event, enabled)) as { event: string; enabled: boolean };
}

export async function issue(event: string, ids: string[], action = "issue") {
  return (await ticketRequest(action, event, ids)) as { token: string; code: string }[];
}
