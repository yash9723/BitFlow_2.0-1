/// <reference lib="webworker" />
/** lib/home/painter.worker.ts — the landing page's pictures, off the page's own thread. Fed by components/home/line.tsx. */
import { circuitOf, readLine } from "@/lib/home/line";
import { painter, type Painter } from "@/lib/home/painter";

export type ToPainter = { line: string; t: number; calm: boolean } | { run: boolean };
export interface FromPainter { line: string; picture: Uint8Array; t: number; gates: number }

let now: Painter | null = null, line = "", run = false, timer = 0, due = 0;
const show = () => {
  if (!now) return;
  const picture = now.next(), msg: FromPainter = { line, picture: picture.slice(), t: now.t(), gates: now.gates };
  postMessage(msg, [msg.picture.buffer]);
};
/** The next picture is due a beat after the last one was, not after it got done, or every late timer would slow the whole thing down. */
const loop = () => {
  clearTimeout(timer); if (!run || !now) return;
  show(); const t = performance.now(), beat = 1000 / now.pace(); due = Math.max(due + beat, t - beat);
  timer = setTimeout(loop, Math.max(0, due - t)) as unknown as number;
};
onmessage = (e: MessageEvent<ToPainter>) => {
  if ("run" in e.data) { run = e.data.run; loop(); return; }
  const read = readLine(e.data.line); if (!read.ok) return;
  line = e.data.line; now = painter(circuitOf(read.expr).net, e.data.t, e.data.calm);
  if (run) loop(); else show();
};
