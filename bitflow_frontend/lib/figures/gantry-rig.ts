/**
 * lib/figures/gantry-rig.ts — Fig 25.1: the back half of the RTL-to-GDS flow as a gantry plotter building a layout.
 *
 * A portal gantry rides two floor rails over a die on a vacuum chuck; its head carries a nozzle that also draws. It runs
 * the flow on the 2-bit counter of lib/figures/gantry.ts: it rules the core outline and the rails between its rows
 * (floorplan), lifts each standard cell from the library tray and sets it in its row slot (placement), places the clock
 * buffer and draws the clock nets (clock tree), draws every other net in metal 1 along the rows and metal 2 across them,
 * with a via at each bend (routing), then parks while the checks run (signoff). PROGRAM is the whole run as timed steps
 * and stateAt(t) is the machine at any moment, so the figure can jump to a stage or hold still.
 */
import * as k from "@/components/iso/iso-kit";
import { bench, type Layer } from "./bench";
import * as g from "./gantry";

export const WIDTH = 640, HEIGHT = 440;
const PLATE = { x: -26, y: -30, w: 120, d: 124, r: 8 };
const CHUCK = { x: -10, y: -10, w: g.CORE.w + 20, d: g.CORE.h + 20, r: 3 };
const DIE = { x: -5, y: -5, w: g.CORE.w + 10, d: g.CORE.h + 10, r: 1 };
const DT = 5, CELL_H = 1.6, M1_Z = DT + CELL_H + 0.3, M2_Z = DT + CELL_H + 0.8;
const TRAY = { x: -8, y: 54, w: 84, d: 16, r: 2 }, TRAY_TOP = 5, STOCK_Z = 3.4;
const RAIL_Y = [-21, 77], RAIL = { x0: -22, x1: 90, d: 6, h: 3 };
const BEAM = { y0: -22, y1: 82, z0: 34, z1: 40, w: 8 };
const CAR = { w: 13, d: 12, z0: 30, z1: 44 };
const TRAVEL_Z = 24, HOME: [number, number] = [84, 22];
const TRAVEL = 90, DRAW = 36, DROP_S = 0.32;

/** Where each cell type waits in the tray: its pocket's centre. */
const POCKETS = (() => {
  const out = {} as Record<g.CellType, [number, number]>;
  let x = TRAY.x + 4;
  for (const t of ["dfxtp_1", "xor2_1", "inv_1", "clkbuf_1"] as g.CellType[]) {
    const w = g.LIBRARY[t].sites * g.SW;
    out[t] = [x + w / 2, TRAY.y + TRAY.d / 2];
    x += w + 3;
  }
  return out;
})();

// ── the program ──────────────────────────────────────────────────────────────
export const STAGES = ["Floorplan", "Placement", "Clock tree", "Routing", "Signoff"] as const;
export type Stage = (typeof STAGES)[number];
type P3 = [number, number, number];
/** A drawn line: the floorplan's outline and rails, or one routed segment. */
export interface Mark { kind: "floor" | g.MetalLayer; a: [number, number]; b: [number, number]; seg?: g.Seg }
interface Step { t0: number; t1: number; stage: Stage; from: P3; to: P3; draw?: number; pick?: g.CellType; place?: string }

export const SEGS = g.route();
export const MARKS: Mark[] = [];
const { w: CW, h: CH } = g.CORE;
const toneOf = (m: Mark) => (m.seg && g.NETS.find((n) => n.id === m.seg!.net)?.clock ? "green" : m.kind === "m1" ? "blue" : "amber");
const zOf = (kind: Mark["kind"]) => (kind === "floor" ? DT : kind === "m1" ? M1_Z : M2_Z);

function build() {
  const steps: Step[] = [];
  let t = 0, at: P3 = [HOME[0], HOME[1], TRAVEL_Z];
  const push = (stage: Stage, to: P3, dur: number, extra: Partial<Step> = {}) => { steps.push({ t0: t, t1: t + dur, stage, from: at, to, ...extra }); t += dur; at = to; };
  const go = (stage: Stage, x: number, y: number) => {
    if (at[2] < TRAVEL_Z) push(stage, [at[0], at[1], TRAVEL_Z], DROP_S);
    const d = Math.hypot(x - at[0], y - at[1]);
    if (d > 1e-6) push(stage, [x, y, TRAVEL_Z], Math.max(0.3, d / TRAVEL));
  };
  const draw = (stage: Stage, m: Mark) => {
    // The pen writes on the layer's own surface, and stays down when this line starts where the last one ended.
    const z = zOf(m.kind);
    if (!(at[2] === z && Math.hypot(at[0] - m.a[0], at[1] - m.a[1]) < 1e-6)) { go(stage, m.a[0], m.a[1]); push(stage, [m.a[0], m.a[1], z], DROP_S); }
    MARKS.push(m);
    push(stage, [m.b[0], m.b[1], z], Math.max(0.15, Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]) / DRAW), { draw: MARKS.length - 1 });
  };
  const carry = (stage: Stage, id: string) => {
    const c = g.CELLS.find((x) => x.id === id)!, [px, py] = POCKETS[c.type], box = g.cellBox(c);
    go(stage, px, py);
    push(stage, [px, py, STOCK_Z + CELL_H], DROP_S);
    push(stage, [px, py, TRAVEL_Z], DROP_S, { pick: c.type });
    go(stage, box.x + box.w / 2, box.y + box.d / 2);
    push(stage, [at[0], at[1], DT + CELL_H], DROP_S);
    push(stage, [at[0], at[1], TRAVEL_Z], DROP_S, { place: id });
  };

  // Floorplan: the core outline, then the power rails along the row edges between rows.
  const corners: [number, number][] = [[0, 0], [CW, 0], [CW, CH], [0, CH]];
  corners.forEach((a, i) => draw("Floorplan", { kind: "floor", a, b: corners[(i + 1) % 4] }));
  for (let r = 1; r < g.ROWS; r++) {
    const y = r * g.RH, ends: [number, number][] = r % 2 ? [[0, y], [CW, y]] : [[CW, y], [0, y]];
    draw("Floorplan", { kind: "floor", a: ends[0], b: ends[1] });
  }
  for (const id of g.PLACE_ORDER) carry("Placement", id);
  for (const id of g.CTS_CELLS) carry("Clock tree", id);
  for (const net of g.NETS) for (const s of SEGS.filter((x) => x.net === net.id)) draw(net.clock ? "Clock tree" : "Routing", { kind: s.layer, a: s.a, b: s.b, seg: s });
  go("Signoff", HOME[0], HOME[1]);
  push("Signoff", at, 4.5);
  return steps;
}
export const PROGRAM = build();
export const DURATION = PROGRAM[PROGRAM.length - 1].t1;
const FLOOR_MARKS = MARKS.filter((m) => m.kind === "floor").length;
export const stageStart = (s: Stage) => PROGRAM.find((x) => x.stage === s)!.t0;

export interface GantryState {
  t: number; stage: Stage; head: P3; held: g.CellType | null; placed: string[];
  /** Marks fully drawn, and how far along the next one is (0 while none is being drawn). */
  drawn: number; partial: number;
}
const ease = (u: number) => u * u * (3 - 2 * u);
export function stateAt(t: number): GantryState {
  t = Math.min(Math.max(t, 0), DURATION);
  let i = PROGRAM.findIndex((s) => t < s.t1);
  if (i < 0) i = PROGRAM.length - 1;
  const s = PROGRAM[i], u = s.t1 > s.t0 ? Math.min(1, (t - s.t0) / (s.t1 - s.t0)) : 1, e = s.draw !== undefined ? u : ease(u);
  const head: P3 = [0, 1, 2].map((j) => s.from[j] + (s.to[j] - s.from[j]) * e) as P3;
  // A pick step lifts the cell from its start; a place step leaves it behind from its start.
  const upTo = PROGRAM.slice(0, i + 1);
  let held: g.CellType | null = null;
  for (const x of upTo) { if (x.pick) held = x.pick; if (x.place) held = null; }
  const placed = upTo.filter((x) => x.place).map((x) => x.place!);
  const drawn = PROGRAM.slice(0, i).filter((x) => x.draw !== undefined).length;
  return { t, stage: s.stage, head, held, placed, drawn, partial: s.draw !== undefined ? u : 0 };
}

const segsDrawn = (s: GantryState) => MARKS.slice(0, s.drawn).flatMap((m) => (m.seg ? [m.seg] : []));
/** The readout: what the machine is doing, with the numbers the stage decides. */
export function readoutOf(s: GantryState) {
  const signal = g.NETS.filter((n) => !n.clock), segs = segsDrawn(s), last = segs[segs.length - 1];
  switch (s.stage) {
    case "Floorplan": return `Floorplan · ${g.ROWS} rows of ${g.SITES} sites`;
    case "Placement": return `Placement · ${s.placed.length + (s.held ? 1 : 0)} of ${g.PLACE_ORDER.length} cells`;
    case "Clock tree": return `Clock tree · clkbuf_1 drives 2 flip-flops`;
    case "Routing": {
      const done = signal.filter((n) => SEGS.filter((x) => x.net === n.id).every((x) => segs.includes(x))).length;
      const net = s.partial > 0 ? MARKS[s.drawn].seg!.net : last && signal.some((n) => n.id === last.net) ? last.net : signal[0].id;
      return `Routing · net ${net} · ${done} of ${signal.length} · ${g.wireUm(segs.filter((x) => signal.some((n) => n.id === x.net))).toFixed(0)} µm`;
    }
    case "Signoff": return `Signoff · DRC ${g.drc(SEGS).length} · LVS ${g.lvs(SEGS).length ? "open" : "clean"} · ${(g.utilization() * 100).toFixed(0)}% used`;
  }
}

// ── drawing ──────────────────────────────────────────────────────────────────
/** Where the gantry and head can be: the beam over its whole travel, the head's knob over the core and tray. */
const GX = [TRAY.x + 2, HOME[0]], GY = [0, TRAY.y + TRAY.d / 2];
export const P = k.fitProjection(
  [...k.boxCorners(PLATE, -17, 0),
   ...GX.flatMap((x) => [[x - BEAM.w / 2, BEAM.y0, BEAM.z1], [x + BEAM.w / 2, BEAM.y1, BEAM.z1]] as k.Point3[]),
   ...GX.flatMap((x) => GY.map((y) => [x, y, CAR.z1 + 6] as k.Point3))],
  WIDTH, HEIGHT, { pad: 16, azimuth: 36, elevation: 40 },
);
const B = bench(P);
const { at, S, L, D } = B;

function rail(y: number) {
  const plan = { x: RAIL.x0, y, w: RAIL.x1 - RAIL.x0, d: RAIL.d, r: 1 };
  const t = k.topTicks(plan.x + 8, plan.x + plan.w - 8, 4, 5, y + 0.6, RAIL.h, [1.4, 2.6], P);
  const stops = [RAIL.x0 + 1, RAIL.x1 - 5].map((x) => S(k.slabOf({ x, y: y - 1, w: 4, d: RAIL.d + 2, r: 0.6 }, RAIL.h, 3, P, 2, 0.3), { tone: "mid" })).join("");
  return S(k.slabOf(plan, 0, RAIL.h, P, 3, 0.4), { tone: "mid" }) + L(t.minor, { tone: "lo" }) + L(t.major, { tone: "mid" }) + stops;
}

function chuck() {
  const holes: k.Flat[] = [];
  for (let x = CHUCK.x + 2.5; x < CHUCK.x + CHUCK.w - 1; x += 5) for (const y of [CHUCK.y + 2.5, CHUCK.y + CHUCK.d - 2.5]) holes.push(at([x, y, 4]));
  for (let y = CHUCK.y + 7.5; y < CHUCK.y + CHUCK.d - 6; y += 5) for (const x of [CHUCK.x + 2.5, CHUCK.x + CHUCK.w - 2.5]) holes.push(at([x, y, 4]));
  return S(k.slabOf(CHUCK, 0, 4, P, 4, 0.6), { tone: "mid" }) + D(holes, { size: 0.35, tone: "lo" }) +
    S(k.slabOf(DIE, 4, 1, P, 2), { tone: "lo", crease: "none" }) +
    D([[DIE.x + 1.5, DIE.y + 1.5], [DIE.x + DIE.w - 1.5, DIE.y + DIE.d - 1.5]].map(([x, y]) => at([x, y, DT])), { size: 0.4, tone: "lo" }) +   // alignment marks
    D([[0, 0], [CW, 0], [CW, CH], [0, CH]].map(([x, y]) => at([x, y, DT])), { size: 0.5, tone: "mid" });   // the core's corners, where the floorplan starts
}

/** A standard cell lying with its centre at (cx, cy) and its bottom at z: a low block with an orientation stripe. */
function cellSolid(cx: number, cy: number, w: number, z: number, tone: k.Tone, lit = false) {
  const plan = { x: cx - w / 2 + 0.4, y: cy - g.RH / 2 + 0.8, w: w - 0.8, d: g.RH - 1.6, r: 0.4 };
  return S(k.slabOf(plan, z, CELL_H, P, 2), { tone, crease: "lo", lit, inner: "" }) +
    L(k.lineOnTop([plan.x + 1.4, plan.y], [plan.x + 1.4, plan.y + plan.d], z + CELL_H, P), { tone: "faint" });
}

function tray(s: GantryState) {
  const out = [S(k.slabOf(TRAY, 0, TRAY_TOP, P, 4, 0.5), { tone: "mid" })];
  for (const t of Object.keys(POCKETS) as g.CellType[]) {
    const [cx, cy] = POCKETS[t], w = g.LIBRARY[t].sites * g.SW;
    out.push(L(k.planOutline({ x: cx - w / 2 - 0.4, y: cy - g.RH / 2 + 0.4, w: w + 0.8, d: g.RH - 0.8, r: 0.5 }, TRAY_TOP, P, 2), { tone: "lo" }));
    // Stock stands proud of the pocket; the one in the head's grip is drawn with the head.
    if (s.held !== t) out.push(cellSolid(cx, cy, w, STOCK_Z, "lo"));
  }
  return out.join("");
}

function layout(s: GantryState) {
  const out: string[] = [];
  const marks = MARKS.slice(0, s.drawn), part = s.partial > 0 ? MARKS[s.drawn] : null;
  const line = (m: Mark, u = 1) => {
    return k.lineOnTop(m.a, [m.a[0] + (m.b[0] - m.a[0]) * u, m.a[1] + (m.b[1] - m.a[1]) * u], zOf(m.kind), P);
  };
  out.push(L(marks.filter((m) => m.kind === "floor").map((m) => line(m)).join(""), { tone: "mid" }));
  if (part?.kind === "floor") out.push(L(line(part, s.partial), { tone: "hi" }));
  if (s.drawn >= FLOOR_MARKS) out.push(`<g data-tint="green">${D([at([0, g.rowY(1), DT])], { size: 0.9, tone: "hi" })}</g>`);   // the clk input port on the core edge
  const cells = s.placed.map((id) => g.CELLS.find((x) => x.id === id)!).sort((a, b) => k.depthOf([a.site * g.SW, g.rowY(a.row), DT], P) - k.depthOf([b.site * g.SW, g.rowY(b.row), DT], P));
  for (const c of cells) {
    const b = g.cellBox(c);
    out.push(cellSolid(b.x + b.w / 2, b.y + b.d / 2, b.w, DT, "mid"));
    out.push(D(Object.keys(g.LIBRARY[c.type].pins).map((p) => { const [x, y] = g.pinAt(`${c.id}.${p}`); return at([x, y, DT + CELL_H]); }), { size: 0.5, tone: "lo" }));
  }
  // Slight colour, by layer: metal 1 blue, metal 2 amber, and the clock green on both.
  const metal = marks.filter((m) => m.kind !== "floor");
  for (const tone of ["blue", "amber", "green"] as const) out.push(L(metal.filter((m) => toneOf(m) === tone).map((m) => line(m)).join(""), { tone }));
  if (part && part.kind !== "floor") out.push(L(line(part, s.partial), { tone: toneOf(part) }));
  const vias = g.viasOf(segsDrawn(s)), isClock = (net: string) => !!g.NETS.find((n) => n.id === net)?.clock;
  out.push(D(vias.filter((v) => !isClock(v.net)).map((v) => at([v.at[0], v.at[1], M2_Z])), { size: 0.75, tone: "hi" }));
  out.push(`<g data-tint="green">${D(vias.filter((v) => isClock(v.net)).map((v) => at([v.at[0], v.at[1], M2_Z])), { size: 0.75, tone: "hi" })}</g>`);
  return out.join("");
}

function leg(gx: number, y: number) {
  const shoe = { x: gx - 7, y: y - 1.5, w: 14, d: RAIL.d + 3, r: 1 }, col = { x: gx - 3, y: y + 1, w: 6, d: 4, r: 0.6 };
  return S(k.slabOf(shoe, RAIL.h, 4, P, 3, 0.4), { tone: "mid" }) +
    D([at([shoe.x + 2, shoe.y + 2, RAIL.h + 4]), at([shoe.x + shoe.w - 2, shoe.y + shoe.d - 2, RAIL.h + 4])], { size: 0.45 }) +
    S(k.slabOf(col, RAIL.h + 4, BEAM.z0 - RAIL.h - 4, P, 2, 0.3), { tone: "mid", inner: L(k.sideSeam(col, BEAM.z0 - 6, P, 2), { tone: "faint" }) });
}
function beam(gx: number, y0: number, y1: number) {
  if (y1 - y0 < 0.5) return "";
  const plan = { x: gx - BEAM.w / 2, y: y0, w: BEAM.w, d: y1 - y0, r: 0.6 };
  return S(k.slabOf(plan, BEAM.z0, BEAM.z1 - BEAM.z0, P, 2, 0.4), { tone: "mid", crease: "lo", inner: L(k.sideSeam(plan, BEAM.z0 + 2, P, 2), { tone: "faint" }) });
}
function head(s: GantryState) {
  const [x, y, tip] = s.head, car = { x: x - CAR.w / 2, y: y - CAR.d / 2, w: CAR.w, d: CAR.d, r: 1.2 };
  const out: string[] = [];
  if (s.held) out.push(cellSolid(x, y, g.LIBRARY[s.held].sites * g.SW, tip - CELL_H, "hi", true));
  out.push(S(k.cylinder(x, y, 1.1, tip, 3, P, 16), { tone: tip < TRAVEL_Z - 1 ? "hi" : "mid", crease: "none" }));
  out.push(S(k.cylinder(x, y, 2.2, tip + 3, CAR.z0 - tip - 3, P, 20), { tone: "mid", crease: "none", inner: L(k.sideArc(x, y, 2.2, CAR.z0 - 4, P, 16), { tone: "faint" }) }));
  out.push(S(k.slabOf(car, CAR.z0, CAR.z1 - CAR.z0, P, 3, 0.6), { tone: "mid", crease: "lo", inner: L(k.sideSeam(car, CAR.z0 + 4, P, 3), { tone: "faint" }) }));
  out.push(D([[2, 2], [CAR.w - 2, 2], [2, CAR.d - 2], [CAR.w - 2, CAR.d - 2]].map(([dx, dy]) => at([car.x + dx, car.y + dy, CAR.z1])), { size: 0.45 }));
  out.push(S(k.cylinder(x, y, 3.6, CAR.z1, 6, P, 28), { tone: "mid", crease: "lo" }) + L(k.knurl(x, y, 3.6, CAR.z1, CAR.z1 + 6, 24, P), { tone: "lo" }));
  return out.join("");
}

/** Every layer, back to front; live ones are rebuilt each frame. */
export function layers(s: GantryState): Layer[] {
  const [gx, gy] = s.head;
  return [
    { id: "plate", svg: B.plate(PLATE, { ruler: false }), live: false },
    { id: "rail-back", svg: rail(RAIL_Y[0]), live: false },
    { id: "leg-back", svg: leg(gx, RAIL_Y[0]), live: true },
    { id: "chuck", svg: chuck(), live: false },
    { id: "layout", svg: layout(s), live: true },
    { id: "tray", svg: tray(s), live: true },
    { id: "rail-front", svg: rail(RAIL_Y[1]), live: false },
    { id: "beam-back", svg: beam(gx, BEAM.y0, gy - CAR.d / 2), live: true },
    { id: "head", svg: head(s), live: true },
    { id: "beam-front", svg: beam(gx, gy + CAR.d / 2, BEAM.y1), live: true },
    { id: "leg-front", svg: leg(gx, RAIL_Y[1]), live: true },
  ];
}

export const LABEL = "A gantry plotter building the layout of a 2-bit counter on a die: it rules the core's three standard-cell rows, places two flip-flops, an XOR and an inverter from the library tray, adds a clock buffer and draws the clock nets, routes the remaining nets in metal 1 along the rows and metal 2 across them with a via at each bend, then parks while the design rule and layout-versus-schematic checks run.";
