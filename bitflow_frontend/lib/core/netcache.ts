/** lib/core/netcache.ts — a learner's parts as gates, kept in this browser so that the next visit starts on them at once (/core and /firmware). */
import type { BoardNetlist } from "@/lib/gate-sim";

/** Netlists kept by the code they came from, so a changed solution is synthesised again. */
async function cacheKey(code: string): Promise<string | null> {
  if (!("caches" in window) || !crypto.subtle) return null;
  const sum = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code));
  return `/core-netlist/${[...new Uint8Array(sum)].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}
const CACHE = "bitflow-core-1";
export async function cached(code: string): Promise<BoardNetlist | null> {
  try { const key = await cacheKey(code); return key ? (await (await caches.open(CACHE)).match(key))?.json() ?? null : null; } catch { return null; }
}
export async function keep(code: string, net: BoardNetlist) {
  try { const key = await cacheKey(code); if (key) await (await caches.open(CACHE)).put(key, new Response(JSON.stringify(net))); } catch { /* full or off: build it again next time */ }
}
