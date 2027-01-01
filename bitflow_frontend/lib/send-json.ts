/** lib/send-json.ts — one small request helper for pages that talk to our own routes. Kept apart from lib/api.ts, which brings the simulator client along. */
/** JSON there and back; a refusal throws the route's own message, with its status. */
export async function sendJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json" } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error ?? `Request failed (${res.status})`), { status: res.status });
  return data as T;
}
