/**
 * lib/live/check.ts — the judge of a live chip: every cell on its own sites, every pin wired to its net, no two nets touching. It works
 * everything out again from the cells and the wires alone and shares no code with the placer or the router, so a mistake there shows up here.
 * Pure. Used by scripts/live-chip.check.ts on thousands of chips.
 */
import { SHAPES, type Job, type Places } from "./grid";

export function faultsIn(job: Job, at: Places, wires: Map<number, number[]>): string[] {
  const bad: string[] = [], { w, h, core } = job, size = w * h, held = new Map<number, number>();
  job.cells.forEach((c, i) => {
    const x = at.x[i], r = at.row[i];
    if (x < 0 || r < 0 || x + c.w > core.sites || r >= core.rows || x !== Math.floor(x) || r !== Math.floor(r)) return void bad.push(`cell ${i} is off the rows`);
    for (let s = x; s < x + c.w; s++) { const k = r * core.sites + s; if (held.has(k)) bad.push(`cells ${held.get(k)} and ${i} overlap`); held.set(k, i); }
  });
  // what a cell's own metal takes on the first layer, and each pin's ways in
  const point = (i: number, n: number) => { const r = at.row[i], t = n % 8; return (core.y + r * 8 + (r % 2 ? 7 - t : t)) * w + core.x + at.x[i] + Math.floor(n / 8); };
  const taken = new Map<number, number>(), pins: { net: number; name: string; ways: number[] }[] = [];      // -1: nobody's; otherwise the one net that may
  job.cells.forEach((c, i) => {
    const s = SHAPES[c.shape]; for (const n of s.x ?? []) taken.set(point(i, n), -1);
    for (const [pin, net] of c.pins) { for (const n of s.o?.[pin] ?? []) taken.set(point(i, n), net); if (net >= 2) pins.push({ net, name: `${c.shape} ${i}.${pin}`, ways: s.p[pin].map((n) => point(i, n)) }); }
  });
  for (const p of job.ports) pins.push({ net: p.net, name: `port at ${p.x},${p.y}`, ways: [size * 2 + (p.y - (p.y % 2)) * w + p.x, size + p.y * w + p.x] });
  const owner = new Map<number, number>();
  for (const [net, pairs] of wires) for (let k = 0; k < pairs.length; k += 2) {
    const [a, b] = [pairs[k], pairs[k + 1]].sort((p, q) => p - q), la = Math.floor(a / size), lb = Math.floor(b / size), pa = a % size, pb = b % size;
    const along = la === lb && (la % 2 ? pb - pa === w : pb - pa === 1 && pb % w !== 0), up = lb === la + 1 && pa === pb;
    if (a < 0 || b >= size * 4 || !(along || up)) { bad.push(`net ${net} jumps`); continue; }
    for (const n of [a, b]) {
      const o = owner.get(n); if (o !== undefined && o !== net) bad.push(`nets ${o} and ${net} touch`); owner.set(n, net);
      const l = Math.floor(n / size), q = n % size, x = q % w - core.x, y = Math.floor(q / w) - core.y;
      if (l === 0) { const t = taken.get(q); if (t !== undefined && t !== net) bad.push(`net ${net} runs into a cell`); if (x >= 0 && x < core.sites && y >= 0 && y < core.rows * 8 && (y % 8 === 0 || y % 8 === 7)) bad.push(`net ${net} runs into a power rail`); }
      if ((l === 2 && Math.floor(q / w) % 2) || (l === 3 && (q % w) % 2)) bad.push(`net ${net} is between the tracks of layer ${l + 1}`);
    }
  }
  // joined up? Points of a net that a wire joins are one piece, and so are the points where wires meet the same pin.
  const up = new Map<number | string, number | string>(), top = (k: number | string): number | string => { let r = k; while (up.has(r)) r = up.get(r)!; while (k !== r) { const n = up.get(k)!; up.set(k, r); k = n; } return r; };
  const join = (a: number | string, b: number | string) => { const p = top(a), q = top(b); if (p !== q) up.set(p, q); };
  for (const pairs of wires.values()) for (let k = 0; k < pairs.length; k += 2) join(pairs[k], pairs[k + 1]);
  const nets = new Map<number, typeof pins>(); for (const p of pins) nets.set(p.net, [...(nets.get(p.net) ?? []), p]);
  for (const [net, list] of nets) {
    if (list.length < 2) continue;
    for (const p of list) { let met = false; for (const n of p.ways) if (owner.get(n) === net) { join(n, p.name); met = true; } if (!met) bad.push(`${p.name} isn't wired`); }
    const one = top(list[0].name); if (list.some((p) => top(p.name) !== one)) bad.push(`net ${net} is in pieces`);
  }
  return bad;
}
