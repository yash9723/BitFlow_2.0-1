/**
 * lib/live/route.ts — draws every wire. Four layers, as on the real chip: met1 along the rows, met2 up and down, met3 along again on every
 * second track, met4 up and down on every second column. Each point of each layer holds one net. All nets are drawn first and may share points; then sharing gets dearer each round
 * and the nets that share are drawn again, until none do (negotiated congestion, McMurchie and Ebeling 1995).
 * Pure. Self-check: scripts/live-chip.check.ts, with lib/live/check.ts as the judge.
 */
import { SHAPES, SITE, TRACK, pointOf, type Job, type Places } from "./grid";

/** A net's wire: pairs of neighbouring points, each layer × (w × h) + point. */
export interface Route { wires: Map<number, number[]>; /** Nets that couldn't be drawn, or still share a point. */ failed: number[]; rounds: number }
const VIA = 3, LAYERS = 4;

export interface Ground { size: number; /** 0 free, 1 taken by a cell or a rail, otherwise 2 + the net it belongs to. */ use: Int32Array; /** For each net, each pin's ways in. */ pins: Map<number, number[][]> }
/** What the cells leave free, and where each net's pins can be reached. */
export function ground(job: Job, at: Places): Ground {
  const size = job.w * job.h, use = new Int32Array(size * LAYERS), pins = new Map<number, number[][]>(), add = (net: number, ways: number[]) => { if (net < 2) return; const l = pins.get(net); if (l) l.push(ways); else pins.set(net, [ways]); };
  // the power rails run along the top and bottom of every row, on met1
  for (let r = 0; r < job.core.rows; r++) for (const t of [0, 7]) { const y = job.core.y + r * 8 + t; use.fill(1, y * job.w + job.core.x, y * job.w + job.core.x + job.core.sites); }
  // met3 and met4 have half the tracks
  for (let y = 0; y < job.h; y++) if (y & 1) use.fill(1, size * 2 + y * job.w, size * 2 + (y + 1) * job.w);
  for (let n = 0; n < size; n++) if ((n % job.w) & 1) use[size * 3 + n] = 1;
  job.cells.forEach((c, i) => {
    const s = SHAPES[c.shape], x = at.x[i], row = at.row[i]; for (const n of s.x ?? []) use[pointOf(job, x, row, n)] = 1;
    for (const [pin, net] of c.pins) { for (const n of s.o?.[pin] ?? []) use[pointOf(job, x, row, n)] = 2 + net; add(net, s.p[pin].map((n) => pointOf(job, x, row, n))); }
  });
  for (const p of job.ports) { const y = p.y & 1 ? p.y - 1 : p.y; add(p.net, [size * 2 + y * job.w + p.x, size + p.y * job.w + p.x]); }
  return { size, use, pins };
}

export function route(job: Job, at: Places, { rounds = 28 }: { rounds?: number } = {}): Route {
  const { w, h } = job, g = ground(job, at), { size, use, pins } = g, N = size * LAYERS, users = new Uint8Array(N), past = new Float32Array(N), keep = new Int32Array(N), wires = new Map<number, number[]>(), nodes = new Map<number, number[]>();
  const cost = new Float32Array(N), seen = new Int32Array(N), from = new Int32Array(N), goal = new Int32Array(N); let stamp = 0, press = 0.5;
  // a pin with only a way or two in: other nets pay to run over it
  for (const [net, list] of pins) for (const ways of list) if (ways.length <= 3) for (const p of ways) { keep[p] = net; if (p < size * 2) keep[p + size] = net; }
  // a binary heap of points by estimated total
  let hp = new Float32Array(1 << 14), hn = new Int32Array(1 << 14), len = 0;
  const push = (p: number, n: number) => { if (len === hn.length) { const a = new Float32Array(len * 2), b = new Int32Array(len * 2); a.set(hp); b.set(hn); hp = a; hn = b; } let i = len++; while (i) { const q = (i - 1) >> 1; if (hp[q] <= p) break; hp[i] = hp[q]; hn[i] = hn[q]; i = q; } hp[i] = p; hn[i] = n; };
  const pop = () => { const n = hn[0], p = hp[--len], v = hn[len]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= len) break; if (c + 1 < len && hp[c + 1] < hp[c]) c++; if (hp[c] >= p) break; hp[i] = hp[c]; hn[i] = hn[c]; i = c; } hp[i] = p; hn[i] = v; return n; };
  /** What it costs this net to use a point: more if others are there now, or have fought over it before. */
  let mineNow = 0; const price = (n: number) => (1 + past[n] + (keep[n] !== 0 && keep[n] !== mineNow ? 4 : 0)) * (1 + users[n] * press);
  // one search: the net's own mark in `use`, this search's stamp, and the box its goal sits in
  let mine = 0, mark = 0, gx0 = 0, gx1 = 0, gy0 = 0, gy1 = 0;
  const far = (n: number) => { const q = n % size, x = q % w, y = (q / w) | 0; return (x < gx0 ? gx0 - x : x > gx1 ? x - gx1 : 0) * 1.35 + (y < gy0 ? gy0 - y : y > gy1 ? y - gy1 : 0); };
  const go = (n: number, m: number, step: number) => { const u = use[m]; if (u !== 0 && u !== mine) return; const c = cost[n] + step * price(m); if (seen[m] === mark && cost[m] <= c + 1e-6) return; seen[m] = mark; cost[m] = c; from[m] = n; push(c + far(m), m); };
  const draw = (net: number, room: number): boolean => {
    mineNow = net;
    const ways = pins.get(net)!; if (ways.length < 2) { nodes.set(net, []); wires.set(net, []); return true; }
    mine = 2 + net; const own = new Set<number>(), pairs: number[] = [], left = ways.map((_, i) => i);
    // the tree grows from the pin nearest the middle, each time to the pin that's nearest to it so far
    const cx = ways.map((p) => (p[0] % size) % w), cy = ways.map((p) => ((p[0] % size) / w) | 0), mx = cx.reduce((a, b) => a + b) / cx.length, my = cy.reduce((a, b) => a + b) / cy.length;
    // it may leave the box around its pins, but not by far
    let bx0 = w, bx1 = 0, by0 = h, by1 = 0; for (const list of ways) for (const p of list) { const q = p % size, x = q % w, y = (q / w) | 0; if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
    bx0 = Math.max(0, bx0 - room); bx1 = Math.min(w - 1, bx1 + room); by0 = Math.max(0, by0 - room); by1 = Math.min(h - 1, by1 + room);
    left.sort((a, b) => Math.abs(cx[a] - mx) + Math.abs(cy[a] - my) - Math.abs(cx[b] - mx) - Math.abs(cy[b] - my));
    const first = left.shift()!, gap = new Float64Array(ways.length).fill(Infinity), closer = (points: number[]) => { for (const i of left) for (const p of points) { const q = p % size, d = Math.abs((q % w) - cx[i]) * 1.35 + Math.abs(((q / w) | 0) - cy[i]); if (d < gap[i]) gap[i] = d; } };
    let tree: number[] = ways[first].slice(), started = false; closer(tree);
    while (left.length) {
      let next = 0; for (let k = 1; k < left.length; k++) if (gap[left[k]] < gap[left[next]]) next = k;
      const [aim] = left.splice(next, 1); mark = ++stamp; gx0 = w; gx1 = 0; gy0 = h; gy1 = 0;
      for (const p of ways[aim]) { goal[p] = mark; const q = p % size, x = q % w, y = (q / w) | 0; if (x < gx0) gx0 = x; if (x > gx1) gx1 = x; if (y < gy0) gy0 = y; if (y > gy1) gy1 = y; }
      len = 0; for (const p of tree) { if (use[p] !== 0 && use[p] !== mine) continue; seen[p] = mark; cost[p] = started && own.has(p) ? 0 : price(p); from[p] = -1; push(cost[p] + far(p), p); }
      let hit = -1; const done = mark;
      while (len) {
        const top = hp[0], n = pop(); if (top > cost[n] + far(n) + 1e-3) continue; if (goal[n] === done) { hit = n; break; }
        const l = (n / size) | 0, q = n - l * size, x = q % w, y = (q / w) | 0;
        if (l & 1) { if (y > by0) go(n, n - w, 1); if (y < by1) go(n, n + w, 1); } else { if (x > bx0) go(n, n - 1, 1.35); if (x < bx1) go(n, n + 1, 1.35); }      // a site is 1.35 tracks wide
        if (l > 0) go(n, n - size, VIA); if (l < LAYERS - 1) go(n, n + size, VIA);
      }
      if (hit < 0) { nodes.set(net, [...own]); wires.set(net, pairs); return false; }
      const fresh: number[] = []; for (let n = hit; ; n = from[n]) { if (!own.has(n)) { own.add(n); fresh.push(n); } if (from[n] < 0) break; pairs.push(n, from[n]); }
      if (started) tree.push(...fresh); else { started = true; tree = fresh; } closer(fresh);
    }
    nodes.set(net, [...own]); wires.set(net, pairs); return true;
  };
  const span = (net: number) => { let x0 = w, x1 = 0, y0 = h, y1 = 0; for (const p of pins.get(net)!) { const q = p[0] % size, x = q % w, y = (q / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return x1 - x0 + y1 - y0; };
  const all = [...pins.keys()].sort((a, b) => span(a) - span(b)); let todo = all, lost = new Set<number>(), round = 0;
  for (; round < rounds && todo.length; round++) {
    for (const net of todo) { for (const n of nodes.get(net) ?? []) users[n]--; lost.delete(net); if (!draw(net, Math.min(50, 10 + round * 4))) lost.add(net); for (const n of nodes.get(net)!) users[n]++; }
    const again = new Set<number>(lost); for (const net of all) for (const n of nodes.get(net)!) if (users[n] > 1) { past[n] += 0.4 + round * 0.1; again.add(net); }
    // the other way round each time: otherwise one net can go back and forth between two others for ever, and neither sees it there
    const list = all.filter((net) => again.has(net)); todo = round & 1 ? list : list.reverse(); press = Math.min(12, press * 1.6); // not getting anywhere: the caller gives it more room
    if ((lost.size && round > 12) || (round >= 14 && list.length > 8)) break;
  }
  return { wires, failed: todo, rounds: round };
}

/** Wire in µm and the number of contacts between layers. A wire's first contact, down to the cell, isn't counted. */
export function measure(job: Job, r: Route): { wire: number; vias: number } {
  const size = job.w * job.h; let wire = 0, vias = 0;
  for (const p of r.wires.values()) for (let i = 0; i < p.length; i += 2) { const d = Math.abs(p[i] - p[i + 1]); if (d >= size) vias++; else wire += d === 1 ? SITE : TRACK; }
  return { wire, vias };
}
