/**
 * lib/figures/gantry.ts — the model behind Fig 25.1 (lib/figures/gantry-rig.ts): a small real design taken through
 * the back half of the RTL-to-GDS flow. The design is the counters chapter's 2-bit counter in SkyWater 130 nm cells:
 * two flip-flops, an inverter (bit 0 toggles), an XOR (bit 1 toggles when bit 0 is 1) and a clock buffer. They sit
 * legally in three standard-cell rows; every net is routed with horizontal metal 1 on tracks and vertical metal 2,
 * joined by vias. drc() and lvs() are the figure's signoff, checked by scripts/figures.check.ts.
 *
 * Units: world units on the drawing. One placement site (0.46 µm in sky130_fd_sc_hd) is SW units; a row (2.72 µm) is RH.
 */

export const SITE_UM = 0.46, ROW_UM = 2.72;
export const SW = 2.2, RH = (ROW_UM / SITE_UM) * SW;
export const ROWS = 3, SITES = 28;
export const CORE = { w: SITES * SW, h: ROWS * RH };
export const UM_PER_UNIT = SITE_UM / SW;

/** sky130_fd_sc_hd cells: width in sites (1.38 µm = 3 sites ...) and pin positions in sites from the left edge. */
export const LIBRARY = {
  dfxtp_1: { sites: 19, pins: { CLK: 1, D: 4, Q: 17 } },
  xor2_1: { sites: 7, pins: { A: 1, B: 3, X: 5 } },
  inv_1: { sites: 3, pins: { A: 1, Y: 2 } },
  clkbuf_1: { sites: 3, pins: { A: 1, X: 2 } },
} as const;
export type CellType = keyof typeof LIBRARY;

export interface Cell { id: string; type: CellType; row: number; site: number }
/** The placement: rows count from the back (y = 0). */
export const CELLS: Cell[] = [
  { id: "ff0", type: "dfxtp_1", row: 0, site: 0 },
  { id: "ff1", type: "dfxtp_1", row: 2, site: 2 },
  { id: "inv", type: "inv_1", row: 0, site: 22 },
  { id: "xor", type: "xor2_1", row: 1, site: 17 },
  { id: "clkbuf", type: "clkbuf_1", row: 1, site: 4 },
];
/** The order the flow handles them: placement first, then the clock tree places its buffer. */
export const PLACE_ORDER = ["ff0", "ff1", "inv", "xor"], CTS_CELLS = ["clkbuf"];

export interface Net { id: string; from: string; to: string[]; clock?: boolean }
/** "cell.PIN"; "clk" alone is the input port on the core's left edge. */
export const NETS: Net[] = [
  { id: "clk", from: "clk", to: ["clkbuf.A"], clock: true },
  { id: "clk_buf", from: "clkbuf.X", to: ["ff0.CLK", "ff1.CLK"], clock: true },
  { id: "q0", from: "ff0.Q", to: ["inv.A", "xor.A"] },
  { id: "d0", from: "inv.Y", to: ["ff0.D"] },
  { id: "q1", from: "ff1.Q", to: ["xor.B"] },
  { id: "d1", from: "xor.X", to: ["ff1.D"] },
];

export const rowY = (r: number) => (r + 0.5) * RH;
const cellOf = (id: string) => { const c = CELLS.find((x) => x.id === id); if (!c) throw new Error(`no cell ${id}`); return c; };
export const cellBox = (c: Cell) => ({ x: c.site * SW, y: c.row * RH, w: LIBRARY[c.type].sites * SW, d: RH });
export function pinAt(ref: string): [number, number] {
  if (ref === "clk") return [0, rowY(1)];
  const [id, pin] = ref.split("."), c = cellOf(id);
  const at = (LIBRARY[c.type].pins as Record<string, number>)[pin];
  if (at === undefined) throw new Error(`no pin ${ref}`);
  return [(c.site + at + 0.5) * SW, rowY(c.row)];
}

export const utilization = () => CELLS.reduce((a, c) => a + LIBRARY[c.type].sites, 0) / (ROWS * SITES);

// ── routing ──────────────────────────────────────────────────────────────────
export type MetalLayer = "m1" | "m2";
export interface Seg { net: string; layer: MetalLayer; a: [number, number]; b: [number, number] }
/** Track offsets from a row's centre line, in the order tried (the centre line is the cells' pins). */
const TRACKS = [-3.6, 3.6, -5.2, 5.2];
const SPACE = 1.2;

const overlaps = (a0: number, a1: number, b0: number, b1: number, gap: number) => Math.min(a1, b1) + gap > Math.max(a0, b0);
const span = (p: number, q: number): [number, number] => [Math.min(p, q), Math.max(p, q)];

function segsFor(net: string, s: [number, number], t: [number, number], y: number): Seg[] {
  const out: Seg[] = [];
  if (Math.abs(y - s[1]) > 1e-9) out.push({ net, layer: "m2", a: s, b: [s[0], y] });
  if (Math.abs(t[0] - s[0]) > 1e-9) out.push({ net, layer: "m1", a: [s[0], y], b: [t[0], y] });
  if (Math.abs(t[1] - y) > 1e-9) out.push({ net, layer: "m2", a: [t[0], y], b: t });
  return out;
}
/** True when a and b (different nets) would short: same layer and touching within SPACE. */
function clash(a: Seg, b: Seg) {
  if (a.layer !== b.layer) return false;
  if (a.layer === "m1") return Math.abs(a.a[1] - b.a[1]) < SPACE && overlaps(...span(a.a[0], a.b[0]), ...span(b.a[0], b.b[0]), SPACE);
  return Math.abs(a.a[0] - b.a[0]) < SPACE && overlaps(...span(a.a[1], a.b[1]), ...span(b.a[1], b.b[1]), SPACE);
}
/** True when a wire of one net runs through a via of another (a via joins both layers at its point). */
function throughVia(s: Seg, at: [number, number]) {
  const [x0, x1] = span(s.a[0], s.b[0]), [y0, y1] = span(s.a[1], s.b[1]), h = SPACE / 2;
  return at[0] > x0 - h && at[0] < x1 + h && at[1] > y0 - h && at[1] < y1 + h;
}
const ends = (segs: Seg[]) => segs.filter((s) => s.layer === "m2").flatMap((s) => [s.a, s.b]);

/** Route every net: each source-to-sink connection takes the first track on the sink's row that shorts nothing. */
export function route(): Seg[] {
  const all: Seg[] = [];
  for (const net of NETS) {
    const s = pinAt(net.from);
    for (const sink of net.to) {
      const t = pinAt(sink), row = Math.floor(t[1] / RH);
      const ok = (cand: Seg[]) => {
        const others = all.filter((o) => o.net !== net.id);
        return cand.every((c) => others.every((o) => !clash(c, o) && ends([o]).every((v) => !throughVia(c, v))))
          && ends(cand).every((v) => others.every((o) => !throughVia(o, v)));
      };
      const pick = TRACKS.map((o) => segsFor(net.id, s, t, rowY(row) + o)).find(ok);
      if (!pick) throw new Error(`no free track for ${net.id} → ${sink}`);
      all.push(...pick);
    }
  }
  return all;
}

/** Vias: wherever a metal 2 segment ends (on a metal 1 track, or down on a cell pin). */
export function viasOf(segs: Seg[]): { net: string; at: [number, number] }[] {
  const seen = new Set<string>(), out: { net: string; at: [number, number] }[] = [];
  for (const s of segs) if (s.layer === "m2") for (const p of [s.a, s.b]) {
    const key = `${s.net}:${p[0].toFixed(3)},${p[1].toFixed(3)}`;
    if (!seen.has(key)) { seen.add(key); out.push({ net: s.net, at: p }); }
  }
  return out;
}

/** Routed length in µm (of one net, or all), overlapping pieces of the same net counted once. */
export function wireUm(segs: Seg[], net?: string) {
  const groups = new Map<string, [number, number][]>();
  for (const s of segs) if (!net || s.net === net) {
    const key = s.layer === "m1" ? `${s.net}|m1|${s.a[1].toFixed(3)}` : `${s.net}|m2|${s.a[0].toFixed(3)}`;
    const iv = s.layer === "m1" ? span(s.a[0], s.b[0]) : span(s.a[1], s.b[1]);
    groups.set(key, [...(groups.get(key) ?? []), iv]);
  }
  let total = 0;
  for (const ivs of groups.values()) {
    ivs.sort((a, b) => a[0] - b[0]);
    let [lo, hi] = ivs[0];
    for (const [a, b] of ivs.slice(1)) { if (a > hi) { total += hi - lo; lo = a; hi = b; } else hi = Math.max(hi, b); }
    total += hi - lo;
  }
  return total * UM_PER_UNIT;
}

// ── signoff ──────────────────────────────────────────────────────────────────
/** Design rule check: overlapping cells, cells off the rows, and any two nets that touch. Returns the violations. */
export function drc(segs: Seg[]): string[] {
  const out: string[] = [];
  for (const c of CELLS) if (c.site < 0 || c.site + LIBRARY[c.type].sites > SITES || c.row < 0 || c.row >= ROWS) out.push(`${c.id} off the rows`);
  for (let i = 0; i < CELLS.length; i++) for (let j = i + 1; j < CELLS.length; j++) {
    const a = CELLS[i], b = CELLS[j];
    if (a.row === b.row && overlaps(a.site, a.site + LIBRARY[a.type].sites, b.site, b.site + LIBRARY[b.type].sites, 0)) out.push(`${a.id} overlaps ${b.id}`);
  }
  for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++)
    if (segs[i].net !== segs[j].net && clash(segs[i], segs[j])) out.push(`${segs[i].net} shorts ${segs[j].net}`);
  for (const v of viasOf(segs)) for (const s of segs) if (s.net !== v.net && throughVia(s, v.at)) out.push(`${s.net} runs through a ${v.net} via`);
  return out;
}

/** Layout versus schematic: every net's pins are joined by its own wires (pieces meet end to end). Returns the opens. */
export function lvs(segs: Seg[]): string[] {
  const out: string[] = [];
  const key = (p: [number, number]) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`;
  for (const net of NETS) {
    const parent = new Map<string, string>();
    const find = (x: string): string => { while (parent.get(x) !== x) x = parent.get(x)!; return x; };
    const add = (x: string) => { if (!parent.has(x)) parent.set(x, x); };
    for (const s of segs.filter((x) => x.net === net.id)) { add(key(s.a)); add(key(s.b)); parent.set(find(key(s.a)), find(key(s.b))); }
    const src = key(pinAt(net.from)), root = parent.has(src) ? find(src) : null;
    for (const sink of net.to) {
      const k2 = key(pinAt(sink));
      if (!root || !parent.has(k2) || find(k2) !== root) out.push(`${net.id} open at ${sink}`);
    }
  }
  return out;
}

/** The whole layout as plain data, for the RTL-to-GDS video (manim/rtl_to_gds.json); academy-video.check keeps the file equal to this. */
export function layoutData() {
  const segs = route();
  return {
    core: { w: CORE.w, h: CORE.h, rh: RH, sw: SW, rows: ROWS, sites: SITES },
    port: pinAt("clk"),
    cells: CELLS.map((c) => ({ ...c, w: LIBRARY[c.type].sites * SW, pins: Object.keys(LIBRARY[c.type].pins).map((p) => pinAt(`${c.id}.${p}`)) })),
    segs: segs.map((s) => ({ ...s, clock: !!NETS.find((n) => n.id === s.net)?.clock })),
    vias: viasOf(segs).map((v) => ({ ...v, clock: !!NETS.find((n) => n.id === v.net)?.clock })),
  };
}
