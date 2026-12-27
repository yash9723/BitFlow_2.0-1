/**
 * lib/fab/dust.ts — one speck of dust on a live chip (lib/live/chip.ts): what it does to the wires it lands on, and whether the chip still works.
 * While a metal layer is made, a speck leaves metal where there should be none, or a hole where there should be some. Metal that reaches two wires
 * joins them; a hole as wide as a wire cuts it. Anything else is harmless. Joined wires take the lower of their values (or the power rail's), and what's cut off is stuck
 * at 0 or 1: that's the usual simple model, and a real chip can be odder. Contacts and what's inside the cells are left alone. Pure.
 */
import { CELLS, pinsOf, toNet, type Tile, type TileCell } from "@/lib/chip/tile";
import { compile, type Sim } from "@/lib/core/compile";
import type { BoardNetlist } from "@/lib/gate-sim";
import type { LiveChip } from "@/lib/live/chip";
import { SITE, TRACK, SHAPES, pointOf } from "@/lib/live/grid";

/** Half the width of a wire on each metal, µm, and of a power rail. */
export const HALF = [0.07, 0.07, 0.15, 0.15], RAIL = 0.24, /** Half the width of a contact. */ PLUG = 0.075;
export const GND = 0, PWR = 1;      // the nets that are always 0 and always 1 have those numbers in a tile
export interface Speck { layer: number; x: number; y: number; r: number; kind: "extra" | "missing" }
export type Harm = { joins: number[] } | { cuts: { net: number; /** Points of the net's wire that no longer reach what drives it. */ lost: number[] }[] } | null;
/** A straight piece of one net's metal. `at` is where it runs, across; u0 and u1 its ends, along. Every metal runs one way only: 1 and 3 across, 2 and 4 up. */
export interface Strip { net: number; at: number; u0: number; u1: number; /** Its grid points and where they are along it; none for a power rail. */ nodes: number[]; us: number[] }
export interface Floor { strips: Strip[][]; bins: Map<number, number[]>[]; w: number; h: number; chip: LiveChip; drives: Map<number, number[]>; /** Points with a contact, up, down or into a cell. */ contacts: Set<number> }
const BIN = 1.5, W = 4096, flat = (layer: number) => layer % 2 === 0;

/** The chip's wires as strips of metal, in bins, so that a speck only looks at what's near it. */
export function floorOf(chip: LiveChip): Floor {
  const { job } = chip, size = job.w * job.h, X = (n: number) => ((n % size) % job.w + 0.5) * SITE, Y = (n: number) => (Math.floor((n % size) / job.w) + 0.5) * TRACK, strips: Strip[][] = [[], [], [], []], contacts = new Set<number>(), points = new Map<number, Set<number>>();
  for (const [net, p] of chip.raw) {
    const next = new Map<number, number>(), into = new Set<number>(); points.set(net, new Set(p));
    for (let i = 0; i < p.length; i += 2) { const a = Math.min(p[i], p[i + 1]), b = Math.max(p[i], p[i + 1]); if (b - a >= size) { contacts.add(a); contacts.add(b); } else { next.set(a, b); into.add(b); } }
    for (const a of next.keys()) if (!into.has(a)) { const nodes = [a]; for (let n = next.get(a); n !== undefined; n = next.get(n)) nodes.push(n); const l = Math.floor(a / size), us = nodes.map(flat(l) ? X : Y); strips[l].push({ net, at: (flat(l) ? Y : X)(a), u0: us[0], u1: us[us.length - 1], nodes, us }); }
  }
  for (let r = 0; r <= job.core.rows; r++) strips[0].push({ net: r % 2 ? PWR : GND, at: (job.core.y + r * 8) * TRACK, u0: job.core.x * SITE, u1: (job.core.x + job.core.sites) * SITE, nodes: [], us: [] });
  const bins = strips.map((list, l) => { const m = new Map<number, number[]>(); list.forEach((s, i) => { for (let u = Math.floor((s.u0 - 0.3) / BIN); u <= Math.floor((s.u1 + 0.3) / BIN); u++) for (let v = Math.floor((s.at - 0.3) / BIN); v <= Math.floor((s.at + 0.3) / BIN); v++) { const k = flat(l) ? v * W + u : u * W + v, q = m.get(k); if (q) q.push(i); else m.set(k, [i]); } }); return m; });
  // where each net is driven from: a cell's output pin, or an input port
  const drives = new Map<number, number[]>(), add = (net: number, ways: number[]) => { drives.set(net, [...(drives.get(net) ?? []), ...ways]); };
  job.cells.forEach((c, i) => { const kind = chip.tile.cells[i][0]; for (const [pin, net] of c.pins) { const ways = SHAPES[c.shape].p[pin].map((n) => pointOf(job, chip.at.x[i], chip.at.row[i], n)); for (const n of ways) if (points.get(net)?.has(n)) contacts.add(n); if (pin in CELLS[kind].o) add(net, ways); } });
  const ins = new Set(Object.values(chip.io).filter((p) => p.direction === "input").flatMap((p) => p.bits));
  for (const p of job.ports) if (ins.has(p.net)) add(p.net, [size * 2 + (p.y - (p.y & 1)) * job.w + p.x, size + p.y * job.w + p.x]);
  return { strips, bins, w: job.w * SITE, h: job.h * TRACK, chip, drives, contacts };
}
/** Where the wires go from one metal to the next: net, the lower metal, x, y. */
export function viasOf(f: Floor): number[] {
  const { job, raw } = f.chip, size = job.w * job.h, out: number[] = []; for (const [net, p] of raw) for (let i = 0; i < p.length; i += 2) { const a = Math.min(p[i], p[i + 1]); if (Math.abs(p[i + 1] - p[i]) >= size) out.push(net, Math.floor(a / size), ((a % size) % job.w + 0.5) * SITE, (Math.floor((a % size) / job.w) + 0.5) * TRACK); } return out;
}
export function near(f: Floor, s: Speck): Strip[] {
  const got = new Set<number>(), b = f.bins[s.layer], h = HALF[s.layer], [su, sv] = flat(s.layer) ? [s.x, s.y] : [s.y, s.x];
  for (let u = Math.floor((s.x - s.r) / BIN); u <= Math.floor((s.x + s.r) / BIN); u++) for (let v = Math.floor((s.y - s.r) / BIN); v <= Math.floor((s.y + s.r) / BIN); v++) for (const i of b.get(v * W + u) ?? []) got.add(i);
  return [...got].map((i) => f.strips[s.layer][i]).filter((t) => { const w = t.nodes.length ? h : RAIL, e = t.nodes.length ? h : 0, du = Math.max(t.u0 - e - su, 0, su - t.u1 - e), dv = Math.max(Math.abs(sv - t.at) - w, 0); return du * du + dv * dv < s.r * s.r; });
}
/** What a hole leaves of a strip: the points that are still joined, group by group. The whole strip is one group if it isn't cut. */
export function pieces(f: Floor, t: Strip, s: Speck): number[][] {
  const [su, sv] = flat(s.layer) ? [s.x, s.y] : [s.y, s.x], off = Math.abs(sv - t.at), r2 = s.r * s.r, across = off + HALF[s.layer], cut = across < s.r, h = HALF[s.layer], half = cut ? Math.sqrt(r2 - across * across) : 0;
  const leftIs = t.u0 - h < su - half, rightIs = t.u1 + h > su + half, side = Math.min(PLUG, h), eats = Math.sqrt(Math.max(0, r2 - (off + side) ** 2));      // how far from its middle the hole reaches all across a contact
  const left: number[] = [], right: number[] = [], alone: number[][] = []; let bridged = !cut;
  t.nodes.forEach((n, i) => {
    const u = t.us[i], plug = f.contacts.has(n); if (!plug) { if (cut) (u < su ? left : right).push(n); else left.push(n); return; }
    const l = u - PLUG < su - eats && (!cut || leftIs), r = u + PLUG > su + eats && (!cut || rightIs);
    if (off + side < s.r && !l && !r) alone.push([n]); else if (!cut) left.push(n); else if (l && r) { left.push(n); bridged = true; } else (l ? left : right).push(n);      // a contact that touches both parts still joins them
  });
  return (bridged ? [[...left, ...right], ...alone] : [left, right, ...alone]).filter((g) => g.length);
}

export function harmOf(f: Floor, s: Speck): Harm {
  const hit = near(f, s); if (!hit.length) return null;
  if (s.kind === "extra") { const nets = [...new Set(hit.map((b) => b.net))]; return nets.length > 1 ? { joins: nets.sort((a, b) => a - b) } : null; }
  const cuts: { net: number; lost: number[] }[] = [], torn = new Map<Strip, number[][]>(); for (const t of hit) if (t.nodes.length) { const g = pieces(f, t, s); if (g.length > 1) torn.set(t, g); }      // rails are fed from both ends
  for (const net of new Set([...torn.keys()].map((t) => t.net))) {
    const mine = [...torn].filter(([t]) => t.net === net), gone = new Set(mine.flatMap(([t]) => t.nodes.slice(1).map((b, i) => `${t.nodes[i]},${b}`))), next = new Map<number, number[]>(), link = (a: number, b: number) => { const p = next.get(a), q = next.get(b); if (p) p.push(b); else next.set(a, [b]); if (q) q.push(a); else next.set(b, [a]); };
    const p = f.chip.raw.get(net)!; for (let i = 0; i < p.length; i += 2) { const a = Math.min(p[i], p[i + 1]), b = Math.max(p[i], p[i + 1]); if (!next.has(a)) next.set(a, []); if (!next.has(b)) next.set(b, []); if (!gone.has(`${a},${b}`)) link(a, b); }
    for (const [, groups] of mine) for (const g of groups) for (let i = 1; i < g.length; i++) link(g[i - 1], g[i]);
    const fed = new Set<number>(), todo = (f.drives.get(net) ?? []).filter((n) => next.has(n)); while (todo.length) { const n = todo.pop()!; if (fed.has(n)) continue; fed.add(n); todo.push(...next.get(n)!); }
    const lost = [...next.keys()].filter((n) => !fed.has(n) && f.contacts.has(n)); if (lost.length) cuts.push({ net, lost });
  }
  return cuts.length ? { cuts } : null;
}

// ── Does the chip still work? ─────────────────────────────────────────────────
type Io = LiveChip["io"];
export interface Tester { /** The first cycle in which some output is wrong, -1 if the test sees nothing, or 0 with `why` if it can't even run. */ (harm: NonNullable<Harm>, stuckAt: 0 | 1): { cycle: number; why?: "clock" | "power" | "swings" } }
/** Runs random inputs through the good chip once, and then through each broken one. The same inputs every time. */
export function testerOf(f: Floor, cycles = 1000): Tester {
  const { chip } = f, { tile, io } = chip, clk = tile.ports.clk[0], net = toNet(tile, io), good = compile(net), clocked = tile.cells.some((c) => CELLS[c[0]].ff);
  const ins = Object.entries(io).filter(([, p]) => p.direction === "input" && !(clocked && p.bits[0] === clk)).map(([n]) => n), outs = Object.entries(io).filter(([, p]) => p.direction === "output").map(([n]) => n), reset = ins.find((n) => /^i?_?(a?rst|a?reset|clear|clr)/i.test(n)), low = !!reset && /_?(n|b)$/i.test(reset);
  let seed = 7; const roll = () => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) >>> 8, given = Array.from({ length: cycles }, (_, t) => ins.map((n) => (n === reset ? Number((t < 3 || (t < cycles / 4 && roll() % 97 === 0)) !== low) : roll() & 0x7fffff)));
  const drive = (sim: Sim, t: number) => ins.forEach((n, i) => sim.set[n](given[t][i])), want = given.map((_, t) => { drive(good, t); good.settle(0); const o = outs.map((n) => good.get[n]()); good.clock(); return o; });
  const differs = (sim: Sim, t: number) => outs.some((n, i) => sim.get[n]() !== want[t][i]), skip = clocked ? 2 : 0;
  return (harm, stuckAt) => {
    if ("cuts" in harm) {
      if (harm.cuts.some((c) => c.net === clk)) return { cycle: 0, why: "clock" };
      const lost = new Map(harm.cuts.map((c) => [c.net, new Set(c.lost)])), { job, at } = chip, size = job.w * job.h;
      const cells = tile.cells.map((c, i): TileCell => { const [kind, drive_, x, y, ...nets] = c, pins = pinsOf(kind), sh = SHAPES[`${kind}_${drive_}`]; return [kind, drive_, x, y, ...nets.map((n, k) => { const l = k < CELLS[kind].i.length ? lost.get(n) : undefined; if (!l) return n; const on = sh.p[pins[k]].map((q) => pointOf(job, at.x[i], at.row[i], q)).filter((q) => chip.raw.get(n)!.includes(q)); return on.length && on.every((q) => l.has(q)) ? stuckAt : n; })]; });
      const io2 = Object.fromEntries(Object.entries(io).map(([name, p]) => [name, p.direction === "input" ? p : { ...p, bits: p.bits.map((n) => { const l = lost.get(n); if (!l) return n; const port = job.ports.find((q) => q.net === n && q.x > job.w / 2); if (!port) return n; const ways = [size * 2 + (port.y - (port.y & 1)) * job.w + port.x, size + port.y * job.w + port.x].filter((q) => chip.raw.get(n)!.includes(q)); return ways.length && ways.every((q) => l.has(q)) ? stuckAt : n; }) }])) as Io;
      const sim = compile(toNet({ ...tile, cells } as Tile, io2)); for (let t = 0; t < cycles; t++) { drive(sim, t); sim.settle(0); if (t >= skip && differs(sim, t)) return { cycle: t }; sim.clock(); } return { cycle: -1 };
    }
    if (harm.joins.includes(clk)) return { cycle: 0, why: "clock" };
    if (harm.joins.includes(GND) && harm.joins.includes(PWR)) return { cycle: 0, why: "power" };
    // the joined wires are one wire: everything that read any of them reads S, and S is the lowest of what drives them
    const joined = new Set(harm.joins.filter((n) => n > 1)), S = tile.nets + 100_000, fixed = harm.joins.includes(GND) ? 0 : harm.joins.includes(PWR) ? 1 : null, own = new Map([...joined].map((n, i) => [n, S + 1 + i])), swap = (b: unknown, to: (n: number) => number) => (typeof b === "number" && joined.has(b) ? to(b) : b) as number;
    const broken: BoardNetlist = { ports: {}, cells: net.cells.map((c) => ({ type: c.type, conn: Object.fromEntries(Object.entries(c.conn).map(([pin, bits]) => [pin, bits!.map((b) => swap(b, pin === "Y" || pin === "Q" ? (n) => own.get(n)! : () => S))])) })) } as BoardNetlist;
    for (const [n, p] of Object.entries(net.ports)) broken.ports[n] = { ...p, bits: p.bits.map((b) => swap(b, p.direction === "input" ? (x) => own.get(x)! : () => S)) };
    broken.ports.$s = { direction: "input", bits: [S] }; broken.ports.$d = { direction: "output", bits: [...own.values()] };
    const sim = compile(broken), all = 2 ** own.size - 1, solve = () => fixed ?? (sim.get.$d() === all ? 1 : 0); let s = fixed ?? 1;
    for (let t = 0; t < cycles; t++) {
      drive(sim, t); sim.set.$s(s); sim.settle(0); let to = solve();
      if (to !== s) { s = to; sim.set.$s(s); sim.settle(0); to = solve(); if (to !== s) return { cycle: t, why: "swings" }; }
      if (t >= skip && differs(sim, t)) return { cycle: t }; sim.clock();
    }
    return { cycle: -1 };
  };
}
