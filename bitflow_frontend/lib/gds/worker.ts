/// <reference lib="webworker" />
/**
 * lib/gds/worker.ts — fetch a GDS and parse it (lib/gds/parse.ts) off the main thread, so a big chip doesn't freeze
 * the page. Started by loadGds() in lib/gds/load.ts, one worker per file; the parsed arrays are transferred, not copied.
 */
import { MAX_GDS_BYTES, parseGds, transferables } from "./parse";

self.onmessage = async (e: MessageEvent<{ url: string }>) => {
  try {
    const res = await fetch(e.data.url);
    if (!res.ok) throw new Error(res.status === 404 ? "This layout's files have expired (they're kept for 7 days). Run it again." : `Couldn't fetch the GDS (${res.status}).`);
    const size = Number(res.headers.get("content-length") ?? 0);
    if (size > MAX_GDS_BYTES) throw new Error(`The GDS is ${(size / 1048576).toFixed(0)} MB; the viewer opens files up to 40 MB. Download it and open it in KLayout.`);
    const t = performance.now();
    const gds = parseGds(await res.arrayBuffer());
    self.postMessage({ gds, ms: Math.round(performance.now() - t) }, transferables(gds));
  } catch (err) {
    self.postMessage({ failed: err instanceof Error ? err.message : String(err) });
  }
};
