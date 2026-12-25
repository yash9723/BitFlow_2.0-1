/**
 * lib/live/client.ts — the page's side of lib/live/worker.ts: sends the code, hears the chips. A run that takes too long is stopped for good,
 * because code can ask for that: `for (i = 0; i < 8; i = i - 1)` never ends, and Yosys unrolls it for ever. Only the reading is timed that
 * strictly. Placing and wiring always end, but a big design on a slow computer needs its time.
 */
import type { LiveAnswer, LiveAsk, LiveRead } from "./worker";

const FIRST_MS = 90_000, RUN_MS = 10_000, LAY_MS = 90_000;      // the first run also downloads Yosys, about 6 MB
export interface LiveClient { /** Someone is about to type: fetch Yosys now. */ warm(): void; ask(design: string, most: number): void; stop(): void }

/** `start`: the code of a chip the page already shows, so the first change starts from that chip. */
export function liveClient(hear: (a: LiveAnswer, newest: boolean) => void, start?: string): LiveClient {
  let worker: Worker | null = null, id = 0, late = 0, warm = false;
  const wait = (ms = warm ? RUN_MS : FIRST_MS, laying = false) => { window.clearTimeout(late); late = window.setTimeout(() => { const was = warm; quit(); hear({ id, ok: false, error: laying ? "This design takes too long to lay out on this computer. Try a smaller one." : was ? "Stopped after 10 seconds. Is there a loop that never ends?" : "Loading Yosys took too long. Check your connection, then change something to try again." }, true); }, ms); };
  const quit = () => { window.clearTimeout(late); late = 0; worker?.terminate(); worker = null; warm = false; };
  const make = () => {
    const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    w.onmessage = ({ data }: MessageEvent<LiveAnswer | LiveRead>) => {
      warm = true; if ("read" in data) return wait(LAY_MS, true);
      window.clearTimeout(late); late = 0; if (data.id < id) wait(); hear(data, data.id === id);
    };
    w.onerror = () => { quit(); hear({ id, ok: false, error: "The live chip stopped working in this browser. Reload the page to try again." }, true); };
    return w;
  };
  return {
    warm() { if (worker) return; worker = make(); worker.postMessage({ id: 0, warm: true, design: "", start } satisfies LiveAsk); },
    ask(design, most) { const fresh = !worker; worker ??= make(); const m: LiveAsk = { id: ++id, design, most, ...(fresh && start ? { start } : {}) }; if (!late) wait(); worker.postMessage(m); },
    stop: quit,
  };
}
