/// <reference lib="webworker" />
/**
 * lib/live/worker.ts — code in, chip out, off the main thread: Yosys (the build the Synth panel already uses), then lib/live/chip.ts. It keeps
 * the last chip, so the next one starts from it. While one is being made only the newest code waits; anything in between is skipped.
 */
import { YOWASP_YOSYS, type RunYosys } from "@/lib/synth/run";
import { layOut, type LiveChip } from "./chip";
import { toCells } from "./map";

export type LiveAsk = { id: number; design: string; /** The most cells to lay out. */ most?: number; /** Where Yosys is, if not on jsDelivr. */ yosys?: string };
export type LiveAnswer = { id: number; ok: true; chip: Omit<LiveChip, "raw" | "job" | "at">; ms: { cells: number; chip: number } } | { id: number; ok: false; error: string; /** The design is fine, but too big. */ cells?: number };

let run: Promise<RunYosys> | null = null, last: LiveChip | undefined, waiting: LiveAsk | null = null, busy = false;

async function answer({ id, design, most = 1000, yosys }: LiveAsk): Promise<LiveAnswer> {
  run ??= import(/* webpackIgnore: true */ yosys ?? `https://cdn.jsdelivr.net/npm/@yowasp/yosys@${YOWASP_YOSYS}/gen/bundle.js`).then((m) => m.runYosys as RunYosys);
  let yo; try { yo = await run; } catch { run = null; return { id, ok: false, error: "Couldn't load Yosys. Check your connection, then change something to try again." }; }
  const t = performance.now(), m = await toCells(yo, design); if (!m.ok) return { id, ok: false, error: m.error };
  if (m.cells.length > most) return { id, ok: false, error: `This design has ${m.cells.length} cells. The live chip holds up to ${most}.`, cells: m.cells.length };
  const t1 = performance.now(), full = layOut(m, 0.3, last); last = full;
  const { raw: _r, job: _j, at: _a, ...chip } = full;
  return { id, ok: true, chip, ms: { cells: t1 - t, chip: performance.now() - t1 } };
}
self.onmessage = async (e: MessageEvent<LiveAsk>) => {
  waiting = e.data; if (busy) return; busy = true;
  while (waiting) { const ask: LiveAsk = waiting; waiting = null; let a: LiveAnswer; try { a = await answer(ask); } catch (err) { a = { id: ask.id, ok: false, error: String(err instanceof Error ? err.message : err) }; } self.postMessage(a); }
  busy = false;
};
