/**
 * lib/figures/dram-rig.ts — Fig 18.1: a DRAM cell as a small drum of water behind a gate valve on a big tank.
 *
 * The drum is the cell's capacitor: its sight glass reads its charge, and a pinhole drips it away. The tank behind
 * the valve is the bit line, with ten times the drum's floor area, so ten times the capacitance: when the valve opens
 * the two levels meet at the area-weighted mean, which is charge sharing. The valve is the access transistor and its
 * lever the word line. The dial on the tank reads how far the bit line sits from half (±60 mV full scale); the pump at
 * the far end is the sense amplifier, which fills the tank to full or empties it, and through the open valve the drum.
 * Every number comes from lib/figures/dram.ts.
 */
import * as k from "@/components/iso/iso-kit";
import { prismXZ, rectXZ, turnXZ, type XZ } from "@/components/iso/xz";
import { bench, type Layer } from "./bench";
import { VDD } from "./dram";

export const WIDTH = 640, HEIGHT = 360;
const PLATE = { x: -120, y: -40, w: 266, d: 84, r: 8 };
const CELL = { x: -82, y: -6, r: 13 };                            // π·13² ≈ 531
const TANK = { x: -24, y: -24, w: 126, d: 42, r: 4 };              // 126 × 42 = 5292, ten cells
const Z1 = 58, LEVEL = [8, 54] as const;                            // both read on the same scale
const DUCT = { x: -69, y: -9.5, w: 45, d: 7, r: 2 }, DUCT_Z = 9;
const VALVE = { x: -46, y: -6 };
const POST = { x: -64, y: -17 }, PIVOT_Z = 66, PIN = 18, GRIP = 36, THETA_OPEN = (22 * Math.PI) / 180;
const CELL_GLASS = { x: CELL.x + 20 * Math.cos(Math.PI / 3), y: CELL.y + 20 * Math.sin(Math.PI / 3) };
const TANK_GLASS = { x: 6, y: TANK.y + TANK.d + 5.4 };
const GAUGE = { x: 44, y: -3, r: 12, h: 6 };
const PUMP = { x: 116, y: -8, r: 10, z1: 44 };
const NOZZLE = { a: (2 * Math.PI) / 3, r0: 15, r1: 21, z: 6 };
const TRAY = { x: -101, y: 12, w: 16, d: 12, r: 2 };
export const SWING_FULL_MV = 60;
const GLASS_R = 4.2;

export const P = k.fitProjection(
  [...k.boxCorners(PLATE, -17, 0), [CELL.x, CELL.y, Z1 + 4], [TANK.x + TANK.w, TANK.y, Z1 + 8], [POST.x + GRIP + 8, POST.y, PIVOT_Z + 22], [PUMP.x, PUMP.y, PUMP.z1 + 22]],
  WIDTH, HEIGHT, { pad: 20, azimuth: 62 },
);
const B = bench(P);
const { at, S, L, D } = B;

// ── static parts ─────────────────────────────────────────────────────────────
function cell() {
  return B.drum(CELL.x, CELL.y, CELL.r, 0, Z1, { seams: [20, 40] }) +
    S(k.cylinder(CELL.x, CELL.y, 8, Z1, 3, P, 32), { tone: "mid" }) + L(k.knurl(CELL.x, CELL.y, 8, Z1, Z1 + 3, 32, P), { tone: "lo" });
}

/** The duct from the drum's foot to the tank, with the gate valve on it. */
function duct() {
  return S(k.slabOf(DUCT, DUCT_Z, 7, P, 3, 0.4), { tone: "mid", inner: L(k.sideSeam(DUCT, DUCT_Z + 3.5, P, 3), { tone: "faint" }) });
}
function valve() {
  const body = { x: VALVE.x - 7, y: VALVE.y - 8, w: 14, d: 16, r: 2 }, flange = k.insetPlan(body, -2);
  return [
    S(k.slabOf(flange, 3, 3, P, 4, 0.5), { tone: "mid" }),
    S(k.slabOf(body, 6, 18, P, 4, 0.6), { tone: "hi", crease: "lo", inner: L(k.sideSeam(body, 15, P, 4), { tone: "faint" }) }),
    S(k.slabOf(flange, 24, 3, P, 4, 0.5), { tone: "mid" }),
    D(k.corners(flange, 2.6).map(([x, y]) => at([x, y, 27])), { size: 0.5 }),
    S(k.cylinder(VALVE.x, VALVE.y, 5, 27, 4, P, 28), { tone: "mid" }),
    S(k.cylinder(VALVE.x, VALVE.y, 3.2, 31, 4, P, 24), { tone: "mid" }),
    L(k.knurl(VALVE.x, VALVE.y, 3.2, 31, 35, 18, P), { tone: "lo" }),
  ].join("");
}

function tank() {
  const out: string[] = [];
  const lip = k.insetPlan(TANK, -2);
  out.push(S(k.slabOf(lip, 0, 3, P, 6, 0.6), { tone: "mid" }));
  out.push(S(k.slabOf(TANK, 3, Z1 - 6, P, 6, 0.8), { tone: "mid", crease: "lo", inner: L([20, 40].map((z) => k.sideSeam(TANK, z, P, 6)).join(""), { tone: "faint" }) }));
  out.push(S(k.slabOf(lip, Z1 - 3, 3, P, 6, 0.6), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(TANK, 4), Z1, P, 6), { tone: "faint" }));
  const screws: k.Flat[] = [];
  for (let i = 0; i <= 8; i++) { const x = TANK.x + 4 + (i * (TANK.w - 8)) / 8; screws.push(at([x, lip.y + 1.6, Z1]), at([x, lip.y + lip.d - 1.6, Z1])); }
  out.push(D(screws, { size: 0.45 }));
  // two straps round the front face, each bolted at top and bottom
  for (const x of [TANK.x + 50, TANK.x + 92]) {
    out.push(S(k.slabOf({ x: x - 2.5, y: TANK.y + TANK.d - 0.5, w: 5, d: 1.5, r: 0.6 }, 4, Z1 - 8, P, 2), { tone: "mid", crease: "faint" }));
    out.push(D([at([x, TANK.y + TANK.d + 1, 8]), at([x, TANK.y + TANK.d + 1, Z1 - 7])], { size: 0.45 }));
  }
  // a filler cap and a vent on the lid
  out.push(S(k.cylinder(TANK.x + 96, TANK.y + 12, 5, Z1, 3, P, 28), { tone: "mid" }), L(k.knurl(TANK.x + 96, TANK.y + 12, 5, Z1, Z1 + 3, 28, P), { tone: "lo" }));
  out.push(S(k.cylinder(TANK.x + 14, TANK.y + 10, 2, Z1, 4, P, 16), { tone: "mid" }), L(k.ring(TANK.x + 14, TANK.y + 10, 1, Z1 + 4, P, 12), { tone: "lo" }));
  return out.join("");
}

/** A sight glass's collars and its half-full mark, the same height on drum and tank. */
const glassFrame = (x: number, y: number) =>
  B.collar(x, y, GLASS_R, LEVEL[0] - 3) + B.collar(x, y, GLASS_R, LEVEL[1]) + L(k.sideArc(x, y, GLASS_R + 0.05, (LEVEL[0] + LEVEL[1]) / 2, P, 16), { tone: "mid" });
const glassBracket = (x: number, y: number, toward: [number, number]) =>
  [LEVEL[0] + 2, LEVEL[1] - 4].map((z) => S(k.slabOf({ x: Math.min(x, toward[0]) - 1.2, y: Math.min(y, toward[1]) - 1.2, w: Math.abs(x - toward[0]) + 2.4, d: Math.abs(y - toward[1]) + 2.4, r: 1 }, z, 3, P, 3), { tone: "mid" })).join("");

function gaugeBody() {
  const { x, y, r, h } = GAUGE, top = Z1 + h;
  const ticks = k.radialTicks(x, y, r - 2.4, 24, 4, top, [1, 2.2], P, -Math.PI * 0.75, Math.PI * 1.5);
  return [
    S(k.cylinder(x, y, r + 1.5, Z1, 2, P, 48), { tone: "mid" }),
    S(k.cylinder(x, y, r, Z1 + 2, h - 2, P, 56, 0.6), { tone: "hi", crease: "lo" }),
    L(k.knurl(x, y, r, top - 2.4, top, 60, P, 0.3), { tone: "lo" }),
    L(k.ring(x, y, r - 1.8, top, P, 56), { tone: "lo" }),
    L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }),
  ].join("");
}

function pump() {
  const { x, y, r, z1 } = PUMP;
  return S(k.slabOf({ x: TANK.x + TANK.w, y: y - 3.5, w: x - r - TANK.x - TANK.w + 2, d: 7, r: 1.5 }, DUCT_Z, 7, P, 3, 0.4), { tone: "mid" }) +
    B.drum(x, y, r, 0, z1, { seams: [16, 30] }) +
    S(k.cylinder(x, y, 5, z1, 4, P, 28), { tone: "mid" }) + L(k.knurl(x, y, 5, z1, z1 + 4, 24, P), { tone: "lo" });
}

function nozzle() {
  const { a, r0, r1, z } = NOZZLE;
  const [x0, y0] = [CELL.x + Math.cos(a) * r0, CELL.y + Math.sin(a) * r0], [x1, y1] = [CELL.x + Math.cos(a) * r1, CELL.y + Math.sin(a) * r1];
  return S(k.slabOf({ x: Math.min(x0, x1) - 1.4, y: Math.min(y0, y1) - 1.4, w: Math.abs(x1 - x0) + 2.8, d: Math.abs(y1 - y0) + 2.8, r: 1.2 }, z, 3, P, 3), { tone: "mid" }) +
    S(k.cylinder(x1, y1, 1.6, z - 1, 1, P, 12), { tone: "lo" });
}
const tray = () => S(k.slabOf(TRAY, 0, 2.5, P, 3, 0.4), { tone: "mid" }) + L(k.planOutline(k.insetPlan(TRAY, 1.5), 2.5, P, 3), { tone: "lo" });

function post() {
  const { x, y } = POST;
  return [
    S(k.cylinder(x, y, 5, 0, 3, P, 28), { tone: "mid" }),
    D([at([x - 3.4, y, 3]), at([x + 3.4, y, 3])], { size: 0.4 }),
    S(k.cylinder(x, y, 2.6, 3, PIVOT_Z - 8, P, 24), { tone: "mid", crease: "none", inner: L(k.sideArc(x, y, 2.6, 30, P, 16), { tone: "faint" }) }),
    S(k.slabOf({ x: x - 5, y: y - 5.5, w: 10, d: 3, r: 1 }, PIVOT_Z - 7, 12, P, 3, 0.4), { tone: "mid" }),
  ].join("");
}
const pinCap = () => S(prismXZ(discXZ(POST.x, PIVOT_Z, 3, 10), POST.y + 2, POST.y + 3.5, P), { tone: "mid" }) + D([at([POST.x, POST.y + 3.5, PIVOT_Z])], { size: 0.5 });
const discXZ = (cx: number, cz: number, r: number, n = 16): XZ[] => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * Math.PI * 2), cz + r * Math.sin((i / n) * Math.PI * 2)]);

// ── live parts ───────────────────────────────────────────────────────────────
export interface Pose {
  /** Charge on the cell and on the bit line, 0 to 1. */
  cell: number; line: number;
  /** How far the valve is open, 0 to 1 (the word line). */
  open: number;
  /** The sense amplifier: +1 filling, −1 emptying, 0 idle. */
  drive: number;
  /** Where the falling drop is, 0 to 1, or −1 for none. */
  drip: number;
}
export const thetaOf = (open: number) => THETA_OPEN * Math.min(1, Math.max(0, open));
/** How far the valve's stem has lifted: the lever's pin swings PIN from the pivot. */
export const stemLift = (open: number) => PIN * Math.sin(thetaOf(open));

function stem(open: number) {
  const top = PIVOT_Z + stemLift(open);
  return S(k.cylinder(VALVE.x, VALVE.y, 1.4, 35, top - 35 - 1.5, P, 14), { tone: "mid", crease: "none" }) +
    S(k.slabOf({ x: VALVE.x - 2, y: POST.y + 2, w: 4, d: VALVE.y - POST.y, r: 1 }, top - 1.5, 3, P, 3), { tone: "mid" }) +
    S(k.cylinder(VALVE.x, VALVE.y, 2.4, top - 2, 4, P, 16), { tone: "mid" }) + D([at([VALVE.x, VALVE.y, top + 2])], { size: 0.45 });
}

function lever(open: number) {
  const th = thetaOf(open), px = POST.x, pz = PIVOT_Z, y = POST.y, lit = open > 0.5;
  const turn = (ring: XZ[]) => turnXZ(ring, px, pz, th);
  const [pin] = turn([[px + PIN, pz]]);
  return [
    S(prismXZ(turn(rectXZ(px + GRIP / 2 - 2, pz, GRIP + 4, 5, 2.2)), y - 2, y + 2, P), { tone: "mid" }),
    S(prismXZ(turn(rectXZ(px + GRIP, pz, 10, 9, 3)), y - 3.5, y + 3.5, P), { tone: lit ? "hi" : "mid", crease: lit ? "lo" : "faint", lit }),
    L(k.sideRing([pin[0], y + 2, pin[1]], 1.5, "y", P), { tone: "lo" }),
    D([at([pin[0], y + 2, pin[1]])], { size: 0.5 }),
  ].join("");
}

function needle(swingMv: number) {
  const { x, y, r, h } = GAUGE;
  const a = Math.PI * 0.75 * Math.max(-1, Math.min(1, swingMv / SWING_FULL_MV));
  const tip: [number, number] = [x + Math.sin(a) * (r - 3), y - Math.cos(a) * (r - 3)];
  const tail: [number, number] = [x - Math.sin(a) * 2.4, y + Math.cos(a) * 2.4];
  return L(k.lineOnTop(tail, tip, Z1 + h + 0.2, P), { tone: "hi", free: "start" }) + L(k.ring(x, y, 1.2, Z1 + h, P, 12), { tone: "mid" });
}

function rod(drive: number) {
  const { x, y, z1 } = PUMP, top = z1 + 4 + 12 - drive * 7;
  return S(k.cylinder(x, y, 1.6, z1 + 4, top - z1 - 4, P, 14), { tone: "mid", crease: "none" }) +
    S(k.cylinder(x, y, 4, top, 3, P, 24), { tone: drive ? "hi" : "mid", crease: drive ? "lo" : "faint", lit: drive !== 0 });
}

function drop(phase: number) {
  if (phase < 0) return "";
  const { a, r1, z } = NOZZLE, x = CELL.x + Math.cos(a) * r1, y = CELL.y + Math.sin(a) * r1;
  return D([at([x, y, z - 1.5 - phase * (z - 4)])], { size: 0.9, tone: "hi" });
}

/** Every layer, back to front; live ones are rebuilt each frame. */
export function layers(p: Pose): Layer[] {
  const swingMv = (p.line - 0.5) * VDD * 1000;
  return [
    { id: "plate", svg: B.plate(PLATE, { strip: 96 }), live: false },
    { id: "cell", svg: cell(), live: false },
    { id: "post", svg: post(), live: false },
    { id: "lever", svg: lever(p.open), live: true },
    { id: "pincap", svg: pinCap(), live: false },
    { id: "duct", svg: duct(), live: false },
    { id: "valve", svg: valve(), live: false },
    { id: "stem", svg: stem(p.open), live: true },
    { id: "tank", svg: tank(), live: false },
    { id: "tankglass", svg: glassBracket(TANK_GLASS.x, TANK_GLASS.y, [TANK_GLASS.x, TANK.y + TANK.d]), live: false },
    { id: "line", svg: B.glass(TANK_GLASS.x, TANK_GLASS.y, GLASS_R, LEVEL[0], LEVEL[1], p.line), live: true },
    { id: "tankframe", svg: glassFrame(TANK_GLASS.x, TANK_GLASS.y), live: false },
    { id: "gauge", svg: gaugeBody(), live: false },
    { id: "needle", svg: needle(swingMv), live: true },
    { id: "pump", svg: pump(), live: false },
    { id: "rod", svg: rod(p.drive), live: true },
    { id: "cellglassbracket", svg: glassBracket(CELL_GLASS.x, CELL_GLASS.y, [CELL.x + CELL.r * Math.cos(Math.PI / 3), CELL.y + CELL.r * Math.sin(Math.PI / 3)]), live: false },
    { id: "charge", svg: B.glass(CELL_GLASS.x, CELL_GLASS.y, GLASS_R, LEVEL[0], LEVEL[1], p.cell), live: true },
    { id: "cellframe", svg: glassFrame(CELL_GLASS.x, CELL_GLASS.y), live: false },
    { id: "nozzle", svg: nozzle(), live: false },
    { id: "tray", svg: tray(), live: false },
    { id: "drop", svg: drop(p.drip), live: true },
  ];
}

export const LABEL = "A DRAM cell drawn as a small drum of water behind a gate valve on a tank ten times its size. The drum is the capacitor and drips slowly away; the valve is the access transistor, worked by the word-line lever; the tank is the bit line, with a dial reading its swing from half and a pump at its far end, the sense amplifier.";
