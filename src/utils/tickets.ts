import { requestAccessKey } from './accessKey';

let key = "";
export function forgetKey() {
  key = "";
}

export async function ticketRequest(action: string, event: string, payload: string[] | string) {
  if (!key) key = await requestAccessKey('staff');
  if (!key) throw Error("Staff key required.");
  const response = await fetch("/api/tickets/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
    body: JSON.stringify({
      event,
      ...(typeof payload === "string" ? { token: payload } : { ids: payload }),
    }),
  });
  if ([401, 403].includes(response.status)) {
    forgetKey();
    throw Error("Check your staff key and event permissions.");
  }
  if (response.status === 429) throw Error("Too many scans. Wait one minute and retry.");
  if (response.status === 409) throw Error((await response.json()).message || "Ticket conflict. Reissue the pass.");
  if (!response.ok) throw Error("Ticket service unavailable. Retry before continuing.");
  return response.json();
}

export async function issue(event: string, ids: string[], action = "issue") {
  return (await ticketRequest(action, event, ids)) as { token: string; code: string }[];
}
