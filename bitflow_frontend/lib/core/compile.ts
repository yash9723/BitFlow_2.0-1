/**
 * lib/core/compile.ts — a gate-level netlist (lib/gate-sim.ts BoardNetlist) as straight-line JavaScript: the same answers
 * as GateSim, more than ten times as fast, which is what lets a learner's CPU run a game. Runs in lib/core/worker.ts.
 *
 *   compile(net, order)   order: input ports by when they arrive within a clock cycle, e.g. [["imem_data"], ["dmem_rdata"]]
 *   .set.<port>(value)    drive an input (up to 32 bits, as a number)
 *   .settle(k)            work out everything that depends on the inputs of group k and nothing later
 *                         (0: only on registers and on inputs that aren't in `order`)
 *   .get.<port>()         read an output
 *   .clock()              one rising edge of `clk`
 *   .reset()              as it was before anything happened: registers and inputs at 0
 *
 * Evaluating group by group means every gate runs exactly once a cycle, although a CPU's inputs depend on its outputs.
 * Only designs whose registers all use the rising edge of `clk` compile; compile() returns the same thing on top of
 * GateSim for the others (`slow`). Nothing from the netlist reaches the generated code but known cell types and whole
 * numbers. Self-check: scripts/core.check.ts.
 */
import { GateSim, elaborate, slot, type BoardNetlist, type Gate } from "@/lib/gate-sim";

export interface Sim {
  set: Record<string, (value: number) => void>;
  get: Record<string, () => number>;
  settle(group: number): void;
  clock(): void;
  reset(): void;
  gates: number; ffs: number;
  /** Runs on GateSim: right, but far slower. */
  slow: boolean;
}

/** Gates per generated function: small enough for the browser to optimise, large enough that most wires stay inside one. */
const CHUNK = 350;
const CODE: Record<string, (a: string, b: string, s: string) => string> = {
  $_BUF_:    (a) => a,
  $_NOT_:    (a) => `${a}^1`,
  $_AND_:    (a, b) => `${a}&${b}`,
  $_NAND_:   (a, b) => `${a}&${b}^1`,
  $_OR_:     (a, b) => `${a}|${b}`,
  $_NOR_:    (a, b) => `(${a}|${b})^1`,
  $_XOR_:    (a, b) => `${a}^${b}`,
  $_XNOR_:   (a, b) => `${a}^${b}^1`,
  $_ANDNOT_: (a, b) => `${a}&(${b}^1)`,
  $_ORNOT_:  (a, b) => `${a}|${b}^1`,
  $_MUX_:    (a, b, s) => `${a}^(${a}^${b})&${s}`,
  $_NMUX_:   (a, b, s) => `${a}^(${a}^${b})&${s}^1`,
};

/** Every bit must be a small whole number or a constant before it may become part of the program. */
function checkBits(net: BoardNetlist) {
  const ok = (b: unknown) => (typeof b === "number" ? Number.isInteger(b) && b >= 0 && b < 10_000_000 : b === "0" || b === "1" || b === "x" || b === "z");
  const lists = [...Object.values(net.ports).map((p) => p.bits), ...net.cells.flatMap((c) => Object.values(c.conn))];
  if (!lists.every((l) => Array.isArray(l) && l.every(ok))) throw new Error("This netlist isn't one from Yosys.");
}

export function compile(net: BoardNetlist, order: string[][] = [], clock = "clk"): Sim {
  checkBits(net);
  const { gates, ffs, slots } = elaborate(net);
  const clk = net.ports[clock]?.bits[0];
  const inputs = new Set(Object.values(net.ports).filter((p) => p.direction === "input").flatMap((p) => p.bits.map(slot)));
  const plain = ffs.every((f) => !f.neg && f.c === slot(clk) && (f.r < 0 || inputs.has(f.r)) && (f.s < 0 || inputs.has(f.s)))
    && !gates.some((g) => clk !== undefined && [g.a, g.b, g.s].includes(slot(clk)));
  return plain ? fast(net, gates, ffs, slots, order) : careful(net, clock, gates.length, ffs.length);
}

function fast(net: BoardNetlist, gates: Gate[], ffs: ReturnType<typeof elaborate>["ffs"], slots: number, order: string[][]): Sim {
  const v = new Uint8Array(slots);
  v[1] = 1;

  // When each net is known: with the registers (0), or once the inputs of group k have arrived.
  const group = new Uint8Array(slots);
  order.forEach((names, k) => names.forEach((n) => net.ports[n]?.bits.forEach((b) => { if (typeof b === "number") group[b] = k + 1; })));
  const groups: Gate[][] = Array.from({ length: order.length + 1 }, () => []);
  for (const g of gates) {
    group[g.y] = Math.max(group[g.a], group[g.b], group[g.s]);
    groups[group[g.y]].push(g);
  }

  // A wire only needs a place in `v` if something outside its own function reads it.
  const chunks = groups.map((list) => Array.from({ length: Math.ceil(list.length / CHUNK) }, (_, i) => list.slice(i * CHUNK, (i + 1) * CHUNK)));
  const home = new Int32Array(slots).fill(-1), shared = new Uint8Array(slots);
  let n = 0;
  for (const c of chunks.flat()) { for (const g of c) home[g.y] = n; n++; }
  n = 0;
  for (const c of chunks.flat()) { for (const g of c) for (const i of [g.a, g.b, g.s]) if (home[i] !== n) shared[i] = 1; n++; }
  for (const f of ffs) for (const i of [f.d, f.r, f.s]) if (i >= 0) shared[i] = 1;
  for (const p of Object.values(net.ports)) for (const b of p.bits) shared[slot(b)] = 1;

  n = 0;
  const settle = chunks.map((list) => list.map((c) => {
    const here = n++, ref = (i: number) => (i < 2 ? String(i) : home[i] === here ? `w${i}` : `v[${i}]`);
    const lines = c.map((g) => `const w${g.y}=${CODE[g.type](ref(g.a), ref(g.b), ref(g.s))};${shared[g.y] ? `v[${g.y}]=w${g.y};` : ""}`);
    return new Function("v", `"use strict";return function(){${lines.join("")}}`)(v) as () => void;
  }));

  const set: Sim["set"] = {}, get: Sim["get"] = {};
  for (const [name, p] of Object.entries(net.ports)) {
    const bits = p.bits.slice(0, 32).map(slot);
    get[name] = new Function("v", `"use strict";return function(){return (${bits.map((b, i) => `v[${b}]<<${i}`).join("|") || "0"})>>>0}`)(v) as () => number;
    if (p.direction === "input") {
      const body = bits.map((b, i) => (b > 1 ? `v[${b}]=x>>>${i}&1;` : "")).join("");
      set[name] = new Function("v", `"use strict";let last=0;return function(x){x>>>=0;if(x===last)return;last=x;${body}}`)(v) as (x: number) => void;
    }
  }

  const D = Int32Array.from(ffs, (f) => f.d), Q = Int32Array.from(ffs, (f) => f.q), next = new Uint8Array(ffs.length);
  const forced = ffs.map((f, i) => ({ ...f, i })).filter((f) => f.r >= 0 || f.s >= 0);
  /** What an active reset or set holds a flip-flop at, or -1. Reset wins. */
  const held = (f: (typeof forced)[number]) => (f.r >= 0 && v[f.r] === f.rOn ? f.rVal : f.s >= 0 && v[f.s] === f.sOn ? 1 : -1);
  return {
    set, get, gates: gates.length, ffs: ffs.length, slow: false,
    settle(k) {
      if (k === 0) for (const f of forced) { const to = held(f); if (to >= 0) v[f.q] = to; }     // asynchronous: no clock needed
      const fns = settle[k];
      for (let i = 0; i < fns.length; i++) fns[i]();
    },
    clock() {
      for (let i = 0; i < D.length; i++) next[i] = v[D[i]];
      for (const f of forced) { const to = held(f); if (to >= 0) next[f.i] = to; }
      for (let i = 0; i < Q.length; i++) v[Q[i]] = next[i];
    },
    reset() {
      for (const s of Object.values(set)) s(0);      // each setter remembers what it last wrote
      v.fill(0); v[1] = 1;
    },
  };
}

/** The same interface on GateSim, which settles everything after every change. */
function careful(net: BoardNetlist, clock: string, gates: number, ffs: number): Sim {
  let sim = new GateSim(net);
  const set: Sim["set"] = {}, get: Sim["get"] = {};
  for (const [name, p] of Object.entries(net.ports)) {
    let last = 0;
    get[name] = () => sim.get(name).slice(0, 32).reduce((n, b, i) => (n | (b << i)) >>> 0, 0);
    if (p.direction === "input") set[name] = (x) => { x >>>= 0; if (x !== last) { last = x; sim.set(name, p.bits.map((_, i) => (x >>> i) & 1)); } };
  }
  return { set, get, gates, ffs, slow: true, settle() {}, clock() { sim.set(clock, [1]); sim.set(clock, [0]); }, reset() { for (const s of Object.values(set)) s(0); sim = new GateSim(net); } };
}

/** The netlist with one gate's output stuck at 0 or 1, as a flaw in a real chip would leave it. */
export function breakGate(net: BoardNetlist, pick: number, value: 0 | 1): BoardNetlist {
  const logic = net.cells.map((c, i) => [c, i] as const).filter(([c]) => c.type in CODE);
  const at = logic[pick % logic.length]?.[1];
  return { ...net, cells: net.cells.map((c, i) => (i === at ? { type: "$_BUF_", conn: { A: [String(value)], Y: c.conn.Y } } : c)) };
}
