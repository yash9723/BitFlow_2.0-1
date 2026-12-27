/// <reference lib="webworker" />
/** lib/fab/worker.ts — the wafers of /fab, off the page's own thread (lib/fab/run.ts). It keeps the last chip, so that a new wafer of it comes at once. */
import { HALF, RAIL, floorOf, testerOf, viasOf, type Floor, type Tester } from "./dust";
import { chipOf, run, shareOf, type Answer, type Ask } from "./run";

let floor: Floor | null = null, testers = new Map<number, Tester>();
self.onmessage = (e: MessageEvent<Ask>) => {
  const ask = e.data;
  try {
    if ("design" in ask) {
      const chip = chipOf(ask.design); if (chip.failed.length) throw new Error("There wasn't room for every wire of this chip.");
      floor = floorOf(chip); testers = new Map();
      const metal = floor.strips.map((l, i) => l.flatMap((t) => { const h = t.nodes.length ? HALF[i] : RAIL, a = t.at - h, b = t.at + h, c = t.u0 - (t.nodes.length ? h : 0), d = t.u1 + (t.nodes.length ? h : 0); return i % 2 ? [t.net, a, c, b, d] : [t.net, c, a, d, b]; }));
      self.postMessage({ id: ask.id, picture: { name: ask.design.name, w: floor.w, h: floor.h, cells: chip.tile.cells.length, metal, vias: viasOf(floor), share: shareOf(floor) } } satisfies Answer);
    } else if (floor) {
      const o = ask.order; let test = testers.get(o.cycles); if (!test) testers.set(o.cycles, (test = testerOf(floor, o.cycles)));
      self.postMessage({ id: ask.id, chips: run(floor, o, test) } satisfies Answer);
    }
  } catch (err) { self.postMessage({ id: ask.id, error: err instanceof Error ? err.message : String(err) } satisfies Answer); }
};
