/**
 * lib/gds/load.ts — load and parse a GDS in a worker (lib/gds/worker.ts). Resolves with the parsed file and how long
 * parsing took; rejects with a message fit to show. The worker is stopped when it answers or the caller aborts.
 */
import type { Gds } from "./parse";

export function loadGds(url: string, signal?: AbortSignal): Promise<{ gds: Gds; ms: number }> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    const stop = () => worker.terminate();
    signal?.addEventListener("abort", () => { stop(); reject(new DOMException("aborted", "AbortError")); }, { once: true });
    worker.onmessage = (e) => { stop(); if (e.data.failed) reject(new Error(e.data.failed)); else resolve(e.data); };
    worker.onerror = () => { stop(); reject(new Error("The layout viewer couldn't start in this browser.")); };
    worker.postMessage({ url: new URL(url, location.href).href });
  });
}
