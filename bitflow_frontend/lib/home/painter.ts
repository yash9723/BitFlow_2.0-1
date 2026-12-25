/**
 * lib/home/painter.ts — paints pictures with a circuit from lib/home/line.ts, one pixel per clock tick, and decides how fast they may
 * follow each other. Anyone can type a line that flashes, so a line's pictures only speed up while they stay calm. Pure; runs in
 * lib/home/painter.worker.ts. Self-check: scripts/home-line.check.ts.
 *
 * What counts (WCAG 2.3.1): a quarter of the picture getting brighter, or darker, by a tenth or more at once. Two of those make a
 * flash and three flashes a second is the limit. At SLOW pictures a second no line can pass it.
 */
import { compile, type Sim } from "@/lib/core/compile";
import { H, W } from "@/lib/home/line";
import { LIGHT } from "@/lib/home/palette";
import type { BoardNetlist } from "@/lib/gate-sim";

export const PIXELS = W * H, FAST = 24, SLOW = 5;
/** Changes of light in the last second before a line has to slow down: the sixth would end a third flash. */
const LIMIT = 5;

/** Whether a quarter of the picture changed its light at once between two pictures. */
export function jumped(was: Uint8Array, is: Uint8Array): boolean {
  let up = 0, down = 0;
  for (let i = 0; i < is.length; i++) { const d = LIGHT[is[i] >> 4] - LIGHT[was[i] >> 4]; if (d >= 0.1) up++; else if (d <= -0.1) down++; }
  return Math.max(up, down) >= is.length / 4;
}

export interface Painter {
  /** The next picture: every pixel's `out`, row by row. */
  next(): Uint8Array;
  /** Pictures a second it may be shown at now. */
  pace(): number;
  /** t in the picture `next` made last. */
  t(): number;
  gates: number;
}

/** `calm`: a line known not to flash (the taps, which scripts/home-line.check.ts goes through picture by picture) starts at full speed. */
export function painter(net: BoardNetlist, start: number, calm = false): Painter {
  const s: Sim = compile(net), jumps: boolean[] = []; let last: Uint8Array | null = null, t = start;
  const tick = () => { s.settle(0); s.clock(); };
  s.set.rst(1); tick(); s.set.rst(0);
  // t starts at 0, so one picture nobody sees carries it to where the last line's was.
  if (start) { s.set.in(start); for (let i = 0; i < PIXELS; i++) tick(); }
  s.set.in(1);
  let first = true;
  return {
    gates: s.gates,
    next() {
      const picture = new Uint8Array(PIXELS);
      for (let i = 0; i < PIXELS; i++) { tick(); picture[i] = s.get.out(); }
      if (last) { jumps.push(jumped(last, picture)); if (jumps.length > FAST) jumps.shift(); }
      if (!first) t = t + 1 & 255; first = false;
      return last = picture;
    },
    pace: () => (jumps.filter(Boolean).length >= LIMIT ? SLOW : calm || jumps.length >= FAST ? FAST : SLOW + Math.round((FAST - SLOW) * jumps.length / FAST)),
    t: () => t,
  };
}
