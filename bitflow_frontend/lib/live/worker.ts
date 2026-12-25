/// <reference lib="webworker" />
/**
 * lib/live/worker.ts — code in, chip out, off the main thread: Yosys (the build the Synth panel already uses), then lib/live/chip.ts. It keeps
 * the last chip, so the next one starts from it. While one is being made only the newest code waits; anything in between is skipped.
 */
import { YOWASP_YOSYS, type RunYosys } from "@/lib/synth/run";
import { layOut, type LiveChip } from "./chip";
import { toCells } from "./map";

export type LiveAsk = { id: number; /** Only fetch Yosys and lay out `start`; there's no answer. */ warm?: boolean; design: string; /** The most cells to lay out. */ most?: number; /** The code of the chip the page is already showing. */ start?: string; /** Where Yosys is, if not on jsDelivr. */ yosys?: string };
/** What the page gets of a chip: enough to draw it and run it. */
export type Shown = Omit<LiveChip, "raw" | "job" | "at" | "names" | "failed"> & { /** The top module. */ name: string };
export type LiveAnswer = { id: number; ok: true; chip: Shown; ms: { cells: number; chip: number } } | { id: number; ok: false; error: string; /** The design is fine, but too big. */ cells?: number };
/** The code has been read and it does end: what's left takes a while on a slow computer, but not for ever. */
export type LiveRead = { read: number };

let run: Promise<RunYosys> | null = null, last: LiveChip | undefined, waiting: LiveAsk | null = null, busy = false;

async function answer({ id, design, warm, most = 1000, start, yosys }: LiveAsk): Promise<LiveAnswer | null> {
  run ??= import(/* webpackIgnore: true */ yosys ?? `https://cdn.jsdelivr.net/npm/@yowasp/yosys@${YOWASP_YOSYS}/gen/bundle.js`).then((m) => m.runYosys as RunYosys);
  let yo; try { yo = await run; } catch { run = null; return { id, ok: false, error: "Couldn't load Yosys. Check your connection, then change something to try again." }; }
  if (start && !last) { const m = await toCells(yo, start); if (m.ok) last = layOut(m); }      // the same code always gives the same chip
  if (warm) return null;
  const t = performance.now(), m = await toCells(yo, design); if (!m.ok) return { id, ok: false, error: m.error };
  if (m.cells.length > most) return { id, ok: false, error: `This design has ${m.cells.length} cells. The live chip holds up to ${most}.`, cells: m.cells.length };
  self.postMessage({ read: id } satisfies LiveRead);
  const t1 = performance.now(), full = layOut(m, 0.3, last); if (!full.failed.length) last = full;
  if (full.failed.length) return { id, ok: false, error: "There wasn't room for every wire of this design. Try a smaller one." };
  const { tile, io, wires, from } = full, chip: Shown = { tile, io, wires, from, name: m.top };
  return { id, ok: true, chip, ms: { cells: t1 - t, chip: performance.now() - t1 } };
}
self.onmessage = async (e: MessageEvent<LiveAsk>) => {
  waiting = e.data; if (busy) return; busy = true;
  while (waiting) { const ask: LiveAsk = waiting; waiting = null; let a: LiveAnswer | null; try { a = await answer(ask); } catch (err) { a = { id: ask.id, ok: false, error: String(err instanceof Error ? err.message : err) }; } if (a) self.postMessage(a); }
  busy = false;
};
