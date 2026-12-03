/**
 * lib/figures/lock-rig.ts — Fig 13.1: a master-slave D flip-flop as a canal lock with two gates.
 *
 * The river on the left is D: its level is set by the lever on its end wall. The big chamber in the middle is the
 * master latch, and the narrow well on the right is the slave, whose float raises the Q flag. One rocker beam on a
 * bridge over the chamber hangs both gates, so when one end lifts its gate the other end drops and its gate shuts:
 * clock low lifts the river gate (the master follows D, the slave holds), clock high lifts the well gate (the master
 * holds, and the well fills to its level). Halfway over, both gates are shut, so water never runs straight from the
 * river to the well. The well is about a tenth of the chamber's area, so filling it barely moves the chamber.
 * stepLock is the model; scripts/figures.check.ts checks Q against latchFfTick's flip-flop.
 */
import * as k from "@/components/iso/iso-kit";
import { prismXZ, rectXZ, turnXZ, type XZ } from "@/components/iso/xz";
import { bench, type Layer } from "./bench";

export const WIDTH = 640, HEIGHT = 400;
const PLATE = { x: -130, y: -48, w: 192, d: 100, r: 8 };
const BASE_Z = 6, RIM = 40;
const RIVER = { x: -112, y: -25, w: 50, d: 50, r: 1 };
const MASTER = { x: -57, y: -25, w: 70, d: 50, r: 1 };
const WELL = { x: 18, y: -10, w: 16, d: 20, r: 1 };
const G1 = -59.5, G2 = 15.5, GATE1_HALF = 20, GATE2_HALF = 8;
const PIVOT = { x: (G1 + G2) / 2, z: 61 }, ARM = (G2 - G1) / 2, THETA = (20 * Math.PI) / 180, SLACK = 2.5;
export const LIFT_MAX = ARM * Math.sin(THETA) - SLACK;
const FLOAT = { x: 26, y: 0, r: 4.2 }, ROD = 50;
const SCALE = { x: 31, y: -12 };
const LEVER = { x: -114, z: RIM + 6, len: 22, tilt: (28 * Math.PI) / 180 };
const PIPE = { x: -98, z: RIM + 4, r: 2.6 };
const GLASS_R = 4.2, GUIDE = 14;
/** A level (0 empty .. 1 full) as a height. */
export const zOf = (level: number) => 9 + 28 * Math.min(1, Math.max(0, level));
const discXZ = (cx: number, cz: number, r: number, n = 20): XZ[] => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * Math.PI * 2), cz + r * Math.sin((i / n) * Math.PI * 2)]);

// ── the model ────────────────────────────────────────────────────────────────
export const AREA_MASTER = MASTER.w * MASTER.d, AREA_WELL = WELL.w * WELL.d;
export const LOW = 0.06, HIGH = 0.94;                              // the river's levels for D = 0 and D = 1
export interface Lock { d: number; clk: number; swing: number; river: number; master: number; slave: number }
/** The beam's angle: −1 lifts the river gate (clock low), +1 the well gate (clock high). */
export const thetaOf = (swing: number) => THETA * Math.max(-1, Math.min(1, swing));
/** How far each gate is lifted (0 shut .. 1 fully open) for a beam position: both shut near level. */
export function gates(swing: number): [number, number] {
  const e = ARM * Math.sin(thetaOf(swing));
  return [Math.max(0, -e - SLACK) / LIFT_MAX, Math.max(0, e - SLACK) / LIFT_MAX];
}
export const bit = (level: number) => (level > 0.5 ? 1 : 0);
const SWING_S = 0.7, RIVER_TAU = 0.45, FLOW_TAU = 0.25;

/** Advance the lock by dt seconds: the beam swings toward the clock, the river toward D, water flows through open gates. */
export function stepLock(s: Lock, dt: number): Lock {
  const target = s.clk ? 1 : -1, step = (2 * dt) / SWING_S;
  const swing = Math.abs(target - s.swing) <= step ? target : s.swing + Math.sign(target - s.swing) * step;
  const river = s.river + ((s.d ? HIGH : LOW) - s.river) * (1 - Math.exp(-dt / RIVER_TAU));
  const [g1, g2] = gates(swing);
  let { master, slave } = s;
  if (g1 > 0) master += (river - master) * (1 - Math.exp((-dt * g1) / FLOW_TAU));                 // the river is endless
  if (g2 > 0) {                                                                                    // chamber and well meet at their mean
    const mean = (AREA_MASTER * master + AREA_WELL * slave) / (AREA_MASTER + AREA_WELL), f = 1 - Math.exp((-dt * g2) / FLOW_TAU);
    master += (mean - master) * f;
    slave += (mean - slave) * f;
  }
  return { ...s, swing, river, master, slave };
}

export const P = k.fitProjection(
  [...k.boxCorners(PLATE, -17, 0), [G2, 0, PIVOT.z + ARM * Math.sin(THETA) + 4], [G1, 0, PIVOT.z + ARM * Math.sin(THETA) + 4], [SCALE.x, SCALE.y, zOf(1) + ROD + 8], [LEVER.x, 0, LEVER.z + LEVER.len + 4]],
  WIDTH, HEIGHT, { pad: 20, azimuth: 58, elevation: 38 },
);
const B = bench(P);
const { at, S, L, D } = B;

// ── static parts ─────────────────────────────────────────────────────────────
const wallStyle = { tone: "mid" as k.Tone };
const capDots = (x0: number, x1: number, y: number, n: number) => D(Array.from({ length: n }, (_, i) => at([x0 + ((i + 0.5) * (x1 - x0)) / n, y, RIM])), { size: 0.4 });

/** A staff gauge on a back wall's inner face at y: ticks every 3.5 up the wall, a long one at half. */
function staff(x: number, y: number) {
  const minor: string[] = [], major: string[] = [];
  for (let z = zOf(0); z <= zOf(1) + 0.01; z += 3.5) {
    const half = Math.abs(z - zOf(0.5)) < 0.1;
    (half ? major : minor).push(`M${at([x, y, z]).join(",")}L${at([x + (half ? 6 : 3), y, z]).join(",")}`);
  }
  return S(k.slabOf({ x: x - 1, y, w: 8, d: 0.6, r: 0.2 }, zOf(0) - 1, zOf(1) - zOf(0) + 2, P, 2), { tone: "lo", crease: "none" }) +
    L(minor.join(""), { tone: "lo", free: true }) + L(major.join(""), { tone: "mid", free: true });
}

const LONG = { x: RIVER.x - 4, w: MASTER.x + MASTER.w + 5 - RIVER.x + 4 };

/** The base under all three basins, their back walls, the river's end wall, and the gauges inside. */
function backs() {
  const base = { x: LONG.x, y: RIVER.y - 4, w: LONG.w, d: RIVER.d + 8, r: 2 };
  const wellBase = { x: WELL.x - 2, y: WELL.y - 4, w: WELL.w + 6, d: WELL.d + 8, r: 2 };
  return [
    S(k.slabOf(base, 0, BASE_Z, P, 3, 0.5), { tone: "lo", inner: L(k.sideSeam(base, 3, P, 3), { tone: "faint" }) }),
    S(k.slabOf(wellBase, 0, BASE_Z, P, 3, 0.5), { tone: "lo" }),
    S(k.slabOf({ x: LONG.x, y: RIVER.y - 4, w: LONG.w, d: 4, r: 0.6 }, BASE_Z, RIM - BASE_Z, P, 2, 0.3), wallStyle),
    S(k.slabOf({ x: WELL.x - 2, y: WELL.y - 4, w: WELL.w + 6, d: 4, r: 0.6 }, BASE_Z, RIM - BASE_Z, P, 2, 0.3), wallStyle),
    S(k.slabOf({ x: RIVER.x - 4, y: RIVER.y, w: 4, d: RIVER.d, r: 0.4 }, BASE_Z, RIM - BASE_Z, P, 2, 0.3), wallStyle),
    capDots(RIVER.x, MASTER.x + MASTER.w, RIVER.y - 2, 10),
    staff(RIVER.x + 6, RIVER.y), staff(MASTER.x + 8, MASTER.y), staff(WELL.x + 2, WELL.y),
  ].join("");
}

/** The inflow pipe over the river's back wall, on a support post, with a hand valve. */
function pipe() {
  const { x, z, r } = PIPE, y0 = PLATE.y + 6, y1 = RIVER.y + 6;
  return [
    S(k.cylinder(x, y0 + 4, 3.4, 0, 2, P, 20), { tone: "mid" }),
    S(k.cylinder(x, y0 + 4, 1.6, 2, z - r - 2, P, 14), { tone: "mid", crease: "none" }),
    S(prismXZ(discXZ(x, z, r, 18), y0, y1, P), { tone: "mid", crease: "lo" }),
    S(prismXZ(discXZ(x, z, r + 1.2, 18), y0 + 12, y0 + 15, P), { tone: "mid" }),
    S(prismXZ(discXZ(x, z, r + 1.2, 18), RIVER.y - 6, RIVER.y - 3, P), { tone: "mid" }),
    S(k.cylinder(x, y0 + 13.5, 1, z + r, 4, P, 10), { tone: "mid", crease: "none" }),
    L(k.ring(x, y0 + 13.5, 4, z + r + 4, P, 20), { tone: "mid" }),
    D([at([x, y0 + 13.5, z + r + 4])], { size: 0.5 }),
  ].join("");
}

/** The wall between two basins at x = g, open between ±half for the gate, with piers either side and the gate's guides. */
function gateWall(g: number, half: number, y0: number, y1: number) {
  const piers = [{ x: g - 2.5, y: y0, w: 5, d: -half - y0, r: 0.5 }, { x: g - 2.5, y: half, w: 5, d: y1 - half, r: 0.5 }];
  const out = piers.map((p) => S(k.slabOf(p, BASE_Z, RIM - BASE_Z, P, 2, 0.3), wallStyle));
  for (const y of [-half - 2, half]) {
    out.push(S(k.slabOf({ x: g - 2, y, w: 4, d: 2, r: 0.4 }, RIM, GUIDE, P, 2), { tone: "mid" }));
    out.push(D([at([g, y + 1, RIM + GUIDE])], { size: 0.45 }));
  }
  return out.join("");
}

/** The near walls: the fronts of river and chamber, the well's front and end, as one layer. */
function fronts() {
  const front = { x: LONG.x, y: RIVER.y + RIVER.d, w: LONG.w, d: 4, r: 0.6 };
  const out = [
    S(k.slabOf(front, BASE_Z, RIM - BASE_Z, P, 2, 0.3), { ...wallStyle, inner: L(k.sideSeam(front, 23, P, 2), { tone: "faint" }) }),
    S(k.slabOf({ x: WELL.x - 2, y: WELL.y + WELL.d, w: WELL.w + 6, d: 4, r: 0.6 }, BASE_Z, RIM - BASE_Z, P, 2, 0.3), wallStyle),
    S(k.slabOf({ x: WELL.x + WELL.w, y: WELL.y - 4, w: 4, d: WELL.d + 8, r: 0.6 }, BASE_Z, RIM - BASE_Z, P, 2, 0.3), wallStyle),
    capDots(RIVER.x, MASTER.x + MASTER.w, RIVER.y + RIVER.d + 2, 10),
  ];
  for (const [x, w] of [[RIVER.x + 6, 22], [MASTER.x + 16, 22]] as const) {
    out.push(S(k.slabOf({ x, y: front.y + 4, w, d: 0.6, r: 0.3 }, 26, 7, P, 2), { tone: "lo", crease: "none" }));
    out.push(D([at([x + 2, front.y + 4.6, 29.5]), at([x + w - 2, front.y + 4.6, 29.5])], { size: 0.4 }));
  }
  return out.join("");
}

/** The bridge across the chamber that carries the rocker's pivot. */
function bridge() {
  const { x } = PIVOT, top = PIVOT.z - 6;
  const out: string[] = [];
  for (const y of [MASTER.y - 2, MASTER.y + MASTER.d + 2]) {
    out.push(S(k.slabOf({ x: x - 5, y: y - 3, w: 10, d: 6, r: 0.8 }, RIM, 2, P, 3), { tone: "mid" }));
    out.push(S(k.slabOf({ x: x - 2.5, y: y - 2, w: 5, d: 4, r: 0.6 }, RIM + 2, top - RIM - 2, P, 2, 0.3), { tone: "mid" }));
    out.push(D([at([x - 3.5, y - 1.8, RIM + 2]), at([x + 3.5, y + 1.8, RIM + 2])], { size: 0.4 }));
  }
  const bar = { x: x - 4, y: MASTER.y - 5, w: 8, d: MASTER.d + 10, r: 1 };
  out.push(S(k.slabOf(bar, top, 3, P, 3, 0.4), { tone: "mid", inner: L(k.sideSeam(bar, top + 1.5, P, 3), { tone: "faint" }) }));
  out.push(S(prismXZ(rectXZ(x, top + 5, 8, 10, 1.5), -6, -4, P), { tone: "mid" }));
  return out.join("");
}
const cheek = () => S(prismXZ(rectXZ(PIVOT.x, PIVOT.z - 1, 8, 10, 1.5), 4, 6, P), { tone: "mid" }) + D([at([PIVOT.x, 6, PIVOT.z])], { size: 0.55 });

/** The Q scale behind the float's flag, on a post off the well's back wall. */
function scale() {
  const { x, y } = SCALE, z0 = zOf(0) + ROD - 4, z1 = zOf(1) + ROD + 4;
  const t = (z: number, w: number) => `M${at([x + 1, y + 0.6, z]).join(",")}L${at([x + 1 + w, y + 0.6, z]).join(",")}`;
  const ticks: string[] = [];
  for (let z = zOf(0) + ROD - 3; z <= zOf(1) + ROD + 0.01; z += 3.5) ticks.push(t(z, 2.2));
  return S(k.slabOf({ x: x - 1, y: y - 1, w: 2, d: 2, r: 0.4 }, RIM, z1 + 2 - RIM, P, 2), { tone: "mid" }) +
    S(k.slabOf({ x: x + 1, y: y - 0.4, w: 6, d: 0.8, r: 0.2 }, z0, z1 - z0, P, 2), { tone: "lo", crease: "none" }) +
    L(ticks.join(""), { tone: "lo", free: true }) +
    L(t(zOf(0.5) + ROD - 3, 5), { tone: "mid", free: true }) +
    D([at([x, y, z1 + 2])], { size: 0.5 });
}

// ── live parts ───────────────────────────────────────────────────────────────
export interface Pose {
  /** The levels, 0 empty .. 1 full. */
  river: number; master: number; slave: number;
  /** The beam: −1 river gate up (clock low), +1 well gate up (clock high). */
  swing: number;
  /** The D lever, 0 down .. 1 up (eased). */
  lever: number;
}

/** Water in a basin, lit: the levels are the signals. Three short ripples on the surface. */
const water = (plan: k.Plan, level: number) => {
  const z = zOf(level), r = (fx: number, fy: number, fw: number) => k.lineOnTop([plan.x + plan.w * fx, plan.y + plan.d * fy], [plan.x + plan.w * (fx + fw), plan.y + plan.d * fy], z, P);
  return S(k.slabOf(plan, BASE_Z, z - BASE_Z, P, 2), { tone: "hi", crease: "lo", lit: true }) +
    L(r(0.15, 0.3, 0.3) + r(0.45, 0.55, 0.25) + r(0.2, 0.75, 0.2), { tone: "lo", free: true });
};

function gate(g: number, half: number, lift: number) {
  const z = BASE_Z + lift, h = RIM + 1 - BASE_Z;
  const plan = { x: g - 1, y: -half, w: 2, d: 2 * half, r: 0.3 };
  return S(k.slabOf(plan, z, h, P, 2), { tone: "mid", crease: "lo", inner: L([12, 24].map((dz) => k.sideSeam(plan, z + dz, P, 2)).join(""), { tone: "faint" }) }) +
    S(k.cylinder(g, 0, 2, z + h, 2.5, P, 14), { tone: "mid" }) + L(k.ring(g, 0, 1, z + h + 2.5, P, 10), { tone: "lo" });
}

/** The rocker beam on its pin, its handle, and the two hanging rods down to the gates. */
function beam(swing: number, lifts: [number, number]) {
  const a = thetaOf(swing), turn = (ring: XZ[]) => turnXZ(ring, PIVOT.x, PIVOT.z, a);
  const body = turn(rectXZ(PIVOT.x, PIVOT.z, 2 * ARM + 8, 4, 1.2));
  const [e1] = turn([[G1, PIVOT.z - 2]]), [e2] = turn([[G2, PIVOT.z - 2]]);
  const handle = turn(rectXZ(PIVOT.x + 3, PIVOT.z + 9, 2.2, 18, 0.8));
  const [knob] = turn([[PIVOT.x + 3, PIVOT.z + 19]]);
  const rod = (e: XZ, g: number, lift: number) => {
    const top = at([g, 0, RIM + 1 + lift + 2.5]), end = at([e[0], 0, e[1]]);
    return L(`M${end.join(",")}L${top.join(",")}`, { tone: "mid", free: true }) + D([end, top], { size: 0.55 });
  };
  return [
    rod(e1, G1, lifts[0] * LIFT_MAX), rod(e2, G2, lifts[1] * LIFT_MAX),
    S(prismXZ(body, -2, 2, P), { tone: "mid", crease: "lo" }),
    S(prismXZ(handle, -1, 1, P), { tone: "mid" }),
    S(prismXZ(discXZ(knob[0], knob[1], 2.6, 16), -2.5, 2.5, P), { tone: swing > 0 ? "hi" : "mid", crease: "lo" }),
    S(prismXZ(discXZ(PIVOT.x, PIVOT.z, 2.2, 16), -7, 7, P), { tone: "mid" }),
  ].join("");
}

/** The float in the well, its rod and the Q flag. */
function float(level: number) {
  const { x, y, r } = FLOAT, z = zOf(level) - 1.5, on = level > 0.5;
  return S(k.cylinder(x, y, r, z, 3.5, P, 24, 0.5), { tone: "mid" }) +
    S(k.cylinder(x, y, 0.9, z + 3.5, ROD - 3.5, P, 10), { tone: "mid", crease: "none" }) +
    S(k.slabOf({ x: x + 1, y: y - 0.8, w: 9, d: 1.6, r: 0.4 }, z + ROD - 6, 6, P, 2), { tone: on ? "hi" : "lo", crease: on ? "lo" : "faint", lit: on });
}

/** A guide bracket that keeps the float rod upright, off the well's end wall. */
function guide() {
  const z = RIM + 5;
  return S(k.slabOf({ x: WELL.x + WELL.w - 1, y: -1.5, w: 6, d: 3, r: 0.5 }, RIM, 5, P, 2), { tone: "mid" }) +
    S(k.slabOf({ x: FLOAT.x + 2, y: -1.5, w: WELL.x + WELL.w - FLOAT.x - 2, d: 3, r: 0.5 }, z, 2, P, 2), { tone: "mid" }) +
    L(k.ring(FLOAT.x, FLOAT.y, 2, z + 2, P, 14), { tone: "mid" });
}

/** The D lever on the river's end wall: up for 1, down for 0. */
function lever(f: number) {
  const { x, z, len, tilt } = LEVER, a = -tilt + 2 * tilt * f;
  const arm = turnXZ(rectXZ(x, z + len / 2, 2.4, len, 1), x, z, -a);
  const [tip] = turnXZ([[x, z + len]], x, z, -a);
  return S(k.slabOf({ x: x - 4, y: -5, w: 6, d: 10, r: 1 }, RIM, 4, P, 3), { tone: "mid" }) +
    S(prismXZ(arm, -1.2, 1.2, P), { tone: "mid" }) +
    S(prismXZ(discXZ(tip[0], tip[1], 3, 16), -3, 3, P), { tone: f > 0.5 ? "hi" : "lo", crease: "lo" }) +
    S(prismXZ(discXZ(x, z, 2, 14), -4, 4, P), { tone: "mid" });
}

/** A sight glass on the front wall: the level of the basin behind it. */
function glass(x: number, y: number, level: number) {
  const z0 = zOf(0), z1 = zOf(1), h = (z1 - z0) * Math.min(1, Math.max(0, level));
  return B.collar(x, y, GLASS_R, z0 - 3) +
    S(k.cylinder(x, y, GLASS_R, z0, z1 - z0, P, 24), { tone: "faint", crease: "none" }) +
    (h > 0.3 ? S(k.cylinder(x, y, GLASS_R - 0.8, z0, h, P, 20), { tone: "hi", crease: "none", lit: true }) : "") +
    L(k.sideArc(x, y, GLASS_R, zOf(0.5), P, 16), { tone: "mid" }) +
    B.collar(x, y, GLASS_R, z1);
}

/** Every layer, back to front; live ones are rebuilt each frame. */
export function layers(p: Pose): Layer[] {
  const [l1, l2] = gates(p.swing);
  return [
    { id: "plate", svg: B.plate(PLATE, { strip: 100 }), live: false },
    { id: "pipe", svg: pipe(), live: false },
    { id: "backs", svg: backs(), live: false },
    { id: "lever", svg: lever(p.lever), live: true },
    { id: "river", svg: water(RIVER, p.river), live: true },
    { id: "wall1", svg: gateWall(G1, GATE1_HALF, RIVER.y - 4, RIVER.y + RIVER.d + 4), live: false },
    { id: "gate1", svg: gate(G1, GATE1_HALF, l1 * LIFT_MAX), live: true },
    { id: "master", svg: water(MASTER, p.master), live: true },
    { id: "wall2", svg: gateWall(G2, GATE2_HALF, MASTER.y - 4, MASTER.y + MASTER.d + 4), live: false },
    { id: "gate2", svg: gate(G2, GATE2_HALF, l2 * LIFT_MAX), live: true },
    { id: "slave", svg: water(WELL, p.slave), live: true },
    { id: "scale", svg: scale(), live: false },
    { id: "float", svg: float(p.slave), live: true },
    { id: "fronts", svg: fronts(), live: false },
    { id: "guide", svg: guide(), live: false },
    { id: "bridge", svg: bridge(), live: false },
    { id: "beam", svg: beam(p.swing, [l1, l2]), live: true },
    { id: "cheek", svg: cheek(), live: false },
    { id: "glasses", svg: glass(RIVER.x + 38, RIVER.y + RIVER.d + 8.6, p.river) + glass(MASTER.x + 54, MASTER.y + MASTER.d + 8.6, p.master) + glass(WELL.x + WELL.w / 2, WELL.y + WELL.d + 8.6, p.slave), live: true },
  ];
}

export const LABEL = "A master-slave D flip-flop drawn as a canal lock: a river (D) on the left, a big chamber (the master) and a narrow well (the slave) whose float raises the Q flag. One rocker beam hangs both gates, so only one can be open: clock low opens the river gate, clock high opens the well gate.";
