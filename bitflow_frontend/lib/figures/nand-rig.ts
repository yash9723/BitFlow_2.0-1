/**
 * lib/figures/nand-rig.ts — Fig: a 2-input CMOS NAND as the inverter's valve stack, doubled the way the gate is.
 *
 * Above the output chamber two PMOS valves stand side by side under one supply header: parallel, so either one
 * fills the chamber. Below it two NMOS valves are stacked through a spacer (the node between them): in series, so
 * the chamber drains only when both are open. Two levers share one shaft, A behind and B in front; each drives one
 * upper gate shut and one lower gate open as it rises. B reaches the bottom valve, so its lower arm is the long one.
 * Every number comes from lib/figures/cmos.ts (stepNand: square-law transistors, 20 fF load, 100 ps a second).
 *
 * layers(pose) lists every layer back to front; static ones are built once, live ones each frame.
 */
import * as k from "@/components/iso/iso-kit";
import { prismXZ, rectXZ, turnXZ, type XZ } from "@/components/iso/xz";
import { METER_A, TECH, nOpen, pOpen } from "./cmos";

export const WIDTH = 600, HEIGHT = 520;
const PLATE = { x: -92, y: -56, w: 208, d: 114, r: 8 };
const PLATE_H = 12, FOOT_H = 5;
const SX = -38, SY = 0;
const Z = {
  sump: [0, 18], nb: [18, 44], node: [44, 56], na: [56, 82], chamber: [82, 124], p: [124, 150], header: [150, 156], meter: [156, 192], tank: [192, 226],
} as const;
const NBODY = { x: SX - 22, y: -22, w: 44, d: 44, r: 3 };
const PBODY = { a: { x: SX - 22, y: -30, w: 44, d: 28, r: 3 }, b: { x: SX - 22, y: 2, w: 44, d: 28, r: 3 } };
const GATE_OUT = SX + 22;
const GATE_Z = { na: 69, nb: 31, p: 137 };
const LEVER_Y = { a: -14, b: 14 } as const;
const PIVOT = [36, 103] as const;
const THETA_MAX = (14 * Math.PI) / 180;
/** Each lever's arm to its upper (PMOS) pin and its lower (NMOS) pin, and how far out its grip sits. */
const ARMS = { a: { up: 34, down: 34, grip: 64 }, b: { up: 34, down: 72, grip: 52 } } as const;
const GAUGE = { x: SX + 20, y: 38, r: 11, z: 98, h: 6 };
const GLASS = { x: SX - 12, y: 26, r: 3.2, z0: 88, z1: 118 };
const METER_R = 6.5;

export const P = k.fitProjection(
  [...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0), [SX, SY, Z.tank[1] + 8], [PIVOT[0] + 72, -14, PIVOT[1] + 14], [PIVOT[0] + 60, 18, PIVOT[1] - 14], [SX - 30, 0, Z.tank[1]]],
  WIDTH, HEIGHT, { pad: 22, azimuth: 38 },
);

type Style = Parameters<typeof k.solidSvg>[1];
type LStyle = Parameters<typeof k.lineSvg>[1];
type Lever = "a" | "b";
const at = (p: [number, number, number]) => k.iso(p, P);
const S = (paths: k.SolidPaths, style: Style = {}) => k.solidSvg(paths, style);
const L = (d: string, style: LStyle = {}) => k.lineSvg(d, style);
const D = (points: k.Flat[], style: Parameters<typeof k.dotsSvg>[1] = {}) => k.dotsSvg(points, style);
const byDepth = (pts: [number, number][]) => [...pts].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));
const circle = (cx: number, cy: number, r: number, n: number, z: number, from = 0) =>
  Array.from({ length: n }, (_, i) => { const a = from + (i / n) * Math.PI * 2; return at([cx + Math.cos(a) * r, cy + Math.sin(a) * r, z]); });
const discXZ = (cx: number, cz: number, r: number, n = 18): XZ[] => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * Math.PI * 2), cz + r * Math.sin((i / n) * Math.PI * 2)]);

// ── static parts ─────────────────────────────────────────────────────────────
function plate() {
  const out = [`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`];
  for (const [x, y] of byDepth(k.corners(PLATE, 20))) {
    out.push(S(k.cylinder(x, y, 7, -PLATE_H - FOOT_H, 1.6, P, 28), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 5.4, -PLATE_H - FOOT_H + 1.6, FOOT_H - 1.6, P, 28), { tone: "mid" }));
  }
  out.push(S(k.slabOf(PLATE, -PLATE_H, PLATE_H, P, 8, 1.6), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { tone: "lo" }));
  const screws = k.corners(PLATE, 10);
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(""), { tone: "lo" }));
  out.push(D(screws.map(([x, y]) => at([x, y, 0])), { size: 0.5 }));
  const strip = { x: PLATE.x + 14, y: PLATE.y + PLATE.d - 13, w: 120, d: 7, r: 1 };
  out.push(S(k.slabOf(strip, 0, 0.6, P, 3), { tone: "lo", crease: "none" }));
  const t = k.topTicks(strip.x + 4, strip.x + strip.w - 4, 4, 5, strip.y + 0.8, 0.6, [2, 3.6], P);
  out.push(L(t.minor, { tone: "lo" }), L(t.major, { tone: "mid" }));
  out.push(D([at([strip.x + 2, strip.y + 3.5, 0.6]), at([strip.x + strip.w - 2, strip.y + 3.5, 0.6])], { size: 0.45 }));
  const label = { x: PLATE.x + PLATE.w - 40, y: PLATE.y + PLATE.d - 28, w: 30, d: 18, r: 1.5 };
  out.push(S(k.slabOf(label, 0, 0.8, P, 4), { tone: "lo", crease: "none" }));
  out.push(L(k.planOutline(k.insetPlan(label, 1.6), 0.8, P, 4), { tone: "faint" }));
  for (const [len, dy] of [[22, 5.5], [16, 9], [19, 12.5]]) out.push(L(k.lineOnTop([label.x + 5, label.y + dy], [label.x + 5 + len, label.y + dy], 0.8, P), { tone: "lo", free: true }));
  out.push(D([at([label.x + 2.6, label.y + 2.6, 0.8]), at([label.x + label.w - 2.6, label.y + label.d - 2.6, 0.8])], { size: 0.45 }));
  return out.join("");
}

function sump() {
  const plan = { x: SX - 30, y: -30, w: 60, d: 60, r: 5 };
  const [z0, z1] = Z.sump;
  const out = [S(k.slabOf(plan, z0, z1 - z0, P, 6, 1), { tone: "mid", inner: L(k.sideSeam(plan, 6, P, 6), { tone: "faint" }) })];
  out.push(L(k.planOutline(k.insetPlan(plan, 4), z1, P, 6), { tone: "faint" }));
  out.push(D(k.corners(plan, 5).map(([x, y]) => at([x, y, z1])), { size: 0.5 }));
  const cock = { x: SX - 4, y: plan.y + plan.d, w: 8, d: 5, r: 1.5 };
  out.push(S(k.slabOf(cock, 5, 6, P, 3), { tone: "mid" }));
  out.push(S(k.cylinder(SX, plan.y + plan.d + 7, 2.6, 6.5, 3, P, 16), { tone: "mid" }));
  out.push(L(k.knurl(SX, plan.y + plan.d + 7, 2.6, 6.5, 9.5, 14, P), { tone: "lo" }));
  return out.join("");
}

/** A valve body with its flanges, and the guide its gate slides out of on the +x face at (gy, gz). */
function valveBody(body: k.Plan, z0: number, z1: number, gy: number, gz: number) {
  const out: string[] = [];
  const flange = k.insetPlan(body, -2);
  out.push(S(k.slabOf(flange, z0, 3, P, 4, 0.5), { tone: "mid" }));
  out.push(S(k.slabOf(body, z0 + 3, z1 - z0 - 6, P, 4, 0.6), { tone: "hi", crease: "lo", inner: L(k.sideSeam(body, (z0 + z1) / 2 + 5, P, 4), { tone: "faint" }) }));
  out.push(S(k.slabOf(flange, z1 - 3, 3, P, 4, 0.5), { tone: "mid" }));
  out.push(D(k.corners(flange, 3.4).map(([x, y]) => at([x, y, z1])), { size: 0.5 }));
  out.push(S(k.slabOf({ x: GATE_OUT, y: gy - 9, w: 6, d: 18, r: 1.2 }, gz - 5, 10, P, 3, 0.4), { tone: "mid" }));
  out.push(D([at([GATE_OUT + 3, gy - 6, gz + 5]), at([GATE_OUT + 3, gy + 6, gz + 5])], { size: 0.4 }));
  return out.join("");
}

/** The spacer between the two NMOS valves: the node they share. */
function node() {
  const [z0, z1] = Z.node;
  return S(k.cylinder(SX, SY, 17, z0, z1 - z0, P, 48, 0.5), { tone: "mid", inner: L(k.sideArc(SX, SY, 17, (z0 + z1) / 2, P, 32), { tone: "faint" }) }) +
    D(circle(SX, SY, 14.5, 8, z1, 0.2), { size: 0.45 });
}

function chamber() {
  const [z0, z1] = Z.chamber;
  const out: string[] = [];
  out.push(S(k.cylinder(SX, SY, 25, z0, 3, P, 56, 0.6), { tone: "mid" }));
  out.push(S(k.cylinder(SX, SY, 22, z0 + 3, z1 - z0 - 6, P, 64), { tone: "hi", crease: "lo", inner: L([z0 + 12, z1 - 12].map((z) => k.sideArc(SX, SY, 22, z, P, 40)).join(""), { tone: "faint" }) }));
  out.push(S(k.cylinder(SX, SY, 25, z1 - 3, 3, P, 56, 0.6), { tone: "mid" }));
  out.push(D(circle(SX, SY, 23.5, 10, z1), { size: 0.45 }));
  for (const z of [GLASS.z0 - 3, GLASS.z1 - 1]) out.push(S(k.slabOf({ x: GLASS.x - 3, y: 19, w: 6, d: GLASS.y - 19 + 2, r: 1 }, z, 4, P, 3), { tone: "mid" }));
  out.push(S(k.cylinder(GLASS.x, GLASS.y, 4.6, GLASS.z0 - 4, 4, P, 24), { tone: "mid" }));
  return out.join("");
}

const glassTop = () => S(k.cylinder(GLASS.x, GLASS.y, 4.6, GLASS.z1, 4, P, 24), { tone: "mid" }) + L(k.ring(GLASS.x, GLASS.y, 2, GLASS.z1 + 4, P, 16), { tone: "lo" });

function gaugeBody() {
  const { x, y, r, z, h } = GAUGE, top = z + h;
  const out: string[] = [];
  out.push(S(k.slabOf({ x: x - 3, y: 17, w: 6, d: y - 17, r: 1.5 }, z - 4, 4, P, 3, 0.4), { tone: "mid" }));
  out.push(S(k.cylinder(x, y, r, z, h, P, 56, 0.6), { tone: "hi", crease: "lo" }));
  out.push(L(k.knurl(x, y, r, top - 2.4, top, 60, P, 0.3), { tone: "lo" }));
  out.push(L(k.ring(x, y, r - 1.8, top, P, 56), { tone: "lo" }));
  const ticks = k.radialTicks(x, y, r - 2.4, 36, 6, top, [1, 2.2], P, -Math.PI * 0.75, Math.PI * 1.5);
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  return out.join("");
}

/** The header the two PMOS valves hang from, fed by the meter above. */
function header() {
  const plan = { x: SX - 24, y: -32, w: 48, d: 64, r: 4 };
  const [z0, z1] = Z.header;
  return S(k.slabOf(plan, z0, z1 - z0, P, 4, 0.6), { tone: "mid" }) + D(k.corners(plan, 3.6).map(([x, y]) => at([x, y, z1])), { size: 0.5 }) +
    L(k.planOutline(k.insetPlan(plan, 3), z1, P, 4), { tone: "faint" });
}

function meterBase() {
  const [z0, z1] = Z.meter;
  return S(k.cylinder(SX, SY, 11, z0, 6, P, 48, 0.5), { tone: "mid" }) + D(circle(SX, SY, 9.2, 8, z0 + 6, 0.3), { size: 0.4 }) +
    S(k.cylinder(SX - 9, SY - 6, 1.2, z0 + 6, z1 - z0 - 12, P, 12), { tone: "mid", crease: "none" });
}
function meterTop() {
  const [z0, z1] = Z.meter;
  return S(k.cylinder(SX + 9, SY + 6, 1.2, z0 + 6, z1 - z0 - 12, P, 12), { tone: "mid", crease: "none" }) +
    S(k.cylinder(SX, SY, 11, z1 - 6, 6, P, 48, 0.5), { tone: "mid" }) + D(circle(SX, SY, 9.2, 8, z1, 0.3), { size: 0.4 });
}

function tank() {
  const [z0, z1] = Z.tank;
  const out: string[] = [];
  out.push(S(k.cylinder(SX, SY, 29, z0, 3, P, 64, 0.6), { tone: "mid" }));
  out.push(S(k.cylinder(SX, SY, 26, z0 + 3, z1 - z0 - 6, P, 72), { tone: "hi", crease: "lo", inner: L([z0 + 11, z0 + 23].map((z) => k.sideArc(SX, SY, 26, z, P, 48)).join(""), { tone: "faint" }) }));
  out.push(S(k.cylinder(SX, SY, 29, z1 - 3, 3, P, 64, 0.6), { tone: "mid" }));
  out.push(D(circle(SX, SY, 27.5, 12, z1), { size: 0.45 }));
  out.push(L(k.ring(SX, SY, 18, z1, P, 56), { tone: "faint" }));
  out.push(S(k.cylinder(SX - 14, SY - 12, 2.2, z1, 5, P, 16), { tone: "mid" }));
  out.push(L(k.ring(SX - 14, SY - 12, 1, z1 + 5, P, 12), { tone: "lo" }));
  out.push(S(k.cylinder(SX, SY, 7, z1, 3, P, 32), { tone: "mid" }));
  out.push(S(k.cylinder(SX, SY, 5.4, z1 + 3, 4, P, 32), { tone: "mid" }));
  out.push(L(k.knurl(SX, SY, 5.4, z1 + 3, z1 + 7, 28, P), { tone: "lo" }));
  return out.join("");
}

/** The post behind lever A that carries the shared shaft. */
function post() {
  const [px, pz] = PIVOT, y = -28;
  return [
    S(k.cylinder(px, y, 6, 0, 4, P, 28), { tone: "mid" }),
    S(k.cylinder(px, y, 3.6, 4, pz - 12, P, 28), { tone: "mid", crease: "none", inner: L(k.sideArc(px, y, 3.6, 40, P, 16), { tone: "faint" }) }),
    S(k.slabOf({ x: px - 6, y: y - 4, w: 12, d: 8, r: 1.4 }, pz - 8, 16, P, 3, 0.5), { tone: "mid" }),
    D([at([px - 3.4, y + 4, pz + 8]), at([px + 3.4, y + 4, pz + 8])], { size: 0.4 }),
  ].join("");
}

/** The shaft, in the three pieces the levers split it into, so each sits at its own depth. */
const shaft = (y0: number, y1: number) => S(prismXZ(discXZ(PIVOT[0], PIVOT[1], 2.4), y0, y1, P), { tone: "mid", crease: "none" });
const shaftCap = () => S(prismXZ(discXZ(PIVOT[0], PIVOT[1], 3.4, 6), 17, 20, P), { tone: "mid" }) + D([at([PIVOT[0], 20, PIVOT[1]])], { size: 0.5 });

/** The quadrant a lever moves against: a tick every 0.18 V, 0 V at the bottom. */
function quadrant(lever: Lever) {
  const [px, pz] = PIVOT, R = ARMS[lever].grip + 6, y = LEVER_Y[lever] - 6.5;
  const arc = (r: number) => Array.from({ length: 25 }, (_, i) => { const a = -THETA_MAX - 0.05 + ((2 * THETA_MAX + 0.1) * i) / 24; return [px + r * Math.cos(a), pz + r * Math.sin(a)] as XZ; });
  const ticks: string[] = [];
  for (let i = 0; i <= 10; i++) {
    const a = -THETA_MAX + (2 * THETA_MAX * i) / 10, len = i % 5 === 0 ? 5 : 3;
    ticks.push(k.segment([px + (R + 6) * Math.cos(a), y, pz + (R + 6) * Math.sin(a)], [px + (R + 6 - len) * Math.cos(a), y, pz + (R + 6 - len) * Math.sin(a)], P));
  }
  return S(prismXZ([...arc(R + 6), ...arc(R - 4).reverse()], y - 1.5, y, P), { tone: "lo" }) + L(ticks.join(""), { tone: "mid" });
}

// ── live parts ───────────────────────────────────────────────────────────────
export interface Pose { a: number; b: number; vout: number; idd: number }
export const thetaOf = (v: number) => (v / TECH.vdd - 0.5) * 2 * THETA_MAX;
/** How far a gate is pulled out of its body: the lever's pin swings `arm` from the shaft, so the travel is arm·sin θ. */
export const gateTravel = (v: number, lever: Lever) => {
  const s = Math.sin(thetaOf(v));
  return { n: ARMS[lever].down * s, p: -ARMS[lever].up * s };
};

const GATE_LEN = 30;
/** A gate's rest x, chosen so it is just shut (its end 5 past the body) at full travel in, whatever the arm. */
const restOf = (arm: number) => GATE_OUT + 5 + arm * Math.sin(THETA_MAX) - GATE_LEN;
function gate(y: number, gz: number, arm: number, travel: number, open: number) {
  const x = restOf(arm) + travel;
  const shown = { x: GATE_OUT + 6, y: y - 7, w: Math.max(0.5, x + GATE_LEN - (GATE_OUT + 6)), d: 14, r: 1 };
  const eye: [number, number] = [x + GATE_LEN - 3, y];
  return [
    S(k.slabOf(shown, gz - 2.5, 5, P, 3, 0.3), { tone: open > 0.02 ? "hi" : "mid", crease: open > 0.02 ? "lo" : "faint" }),
    S(k.cylinder(eye[0], eye[1], 2.6, gz + 2, 1.4, P, 16), { tone: "mid" }),
    D([at([eye[0], eye[1], gz + 3.4])], { size: 0.5 }),
  ].join("");
}

function link(lever: Lever, which: "n" | "p", gz: number, travel: number, theta: number) {
  const arm = which === "p" ? ARMS[lever].up : ARMS[lever].down, y = LEVER_Y[lever];
  const from = restOf(arm) + travel + GATE_LEN - 3;
  const [pin] = turnXZ([[PIVOT[0], PIVOT[1] + (which === "p" ? arm : -arm)]], PIVOT[0], PIVOT[1], theta);
  return S(k.slabOf({ x: Math.min(from, pin[0]), y: y - 1.2, w: Math.abs(pin[0] - from), d: 2.4, r: 1 }, gz + 2.2, 2.4, P, 3), { tone: "mid" });
}

function rocker(lever: Lever, theta: number, high: boolean) {
  const [px, pz] = PIVOT, { up, down, grip } = ARMS[lever], y = LEVER_Y[lever];
  const turn = (ring: XZ[]) => turnXZ(ring, px, pz, theta);
  const pins = [up, -down].map((dz) => turn([[px, pz + dz]])[0]);
  return [
    S(prismXZ(turn(rectXZ(px, pz + (up - down) / 2, 8, up + down + 10, 3)), y - 3, y + 3, P), { tone: "mid" }),
    S(prismXZ(turn(rectXZ(px + grip / 2, pz, grip - 6, 7, 2.5)), y - 2.5, y + 2.5, P), { tone: "mid" }),
    S(prismXZ(turn(rectXZ(px + grip, pz, 12, 15, 4)), y - 4.5, y + 4.5, P), { tone: high ? "hi" : "mid", crease: high ? "lo" : "faint", lit: high }),
    L([k.sideRing([px, y + 3, pz], 2.6, "y", P), ...pins.map(([x, z]) => k.sideRing([x, y + 3, z], 1.6, "y", P))].join(""), { tone: "lo" }),
    D([at([px, y + 3, pz]), ...pins.map(([x, z]) => at([x, y + 3, z]))], { size: 0.5 }),
  ].join("");
}

function glassFill(vout: number) {
  const h = (GLASS.z1 - GLASS.z0) * Math.min(1, Math.max(0, vout / TECH.vdd));
  return S(k.cylinder(GLASS.x, GLASS.y, GLASS.r, GLASS.z0, GLASS.z1 - GLASS.z0, P, 24), { tone: "faint", crease: "none" }) +
    (h > 0.3 ? S(k.cylinder(GLASS.x, GLASS.y, GLASS.r - 0.8, GLASS.z0, h, P, 20), { tone: "hi", crease: "none", lit: true }) : "");
}

function needle(vout: number) {
  const { x, y, r, z, h } = GAUGE;
  const a = -Math.PI * 0.75 + Math.PI * 1.5 * Math.min(1, Math.max(0, vout / TECH.vdd));
  const tip: [number, number] = [x + Math.sin(a) * (r - 3), y - Math.cos(a) * (r - 3)];
  const tail: [number, number] = [x - Math.sin(a) * 2.4, y + Math.cos(a) * 2.4];
  return L(k.lineOnTop(tail, tip, z + h + 0.2, P), { tone: "hi", free: "start" }) + L(k.ring(x, y, 1.2, z + h, P, 12), { tone: "mid" });
}

function meterLive(idd: number) {
  const [z0, z1] = Z.meter, f = Math.min(1, idd / METER_A);
  const fz = z0 + 7 + (z1 - z0 - 17) * f;
  return S(k.cylinder(SX, SY, METER_R, z0 + 6, z1 - z0 - 12, P, 32), { tone: "faint", crease: "none", inner: L([0.25, 0.5, 0.75].map((f) => k.sideArc(SX, SY, METER_R, z0 + 7 + (z1 - z0 - 17) * f + 1.7, P, 16)).join(""), { tone: "lo" }) }) +
    S(k.cylinder(SX, SY, METER_R - 1.2, fz, 3.5, P, 24, 0.3), { tone: "hi", crease: "lo" });
}

/** Every layer, back to front; live ones are rebuilt each frame. */
export function layers(pose: Pose): { id: string; svg: string; live: boolean }[] {
  const ta = gateTravel(pose.a, "a"), tb = gateTravel(pose.b, "b"), tha = thetaOf(pose.a), thb = thetaOf(pose.b);
  const high = (v: number) => v > TECH.vdd / 2;
  return [
    { id: "plate", svg: plate(), live: false },
    { id: "sump", svg: sump(), live: false },
    { id: "nbbody", svg: valveBody(NBODY, Z.nb[0], Z.nb[1], LEVER_Y.b, GATE_Z.nb), live: false },
    { id: "node", svg: node(), live: false },
    { id: "nabody", svg: valveBody(NBODY, Z.na[0], Z.na[1], LEVER_Y.a, GATE_Z.na), live: false },
    { id: "chamber", svg: chamber(), live: false },
    { id: "glass", svg: glassFill(pose.vout), live: true },
    { id: "glasstop", svg: glassTop(), live: false },
    { id: "gauge", svg: gaugeBody(), live: false },
    { id: "needle", svg: needle(pose.vout), live: true },
    { id: "pabody", svg: valveBody(PBODY.a, Z.p[0], Z.p[1], LEVER_Y.a, GATE_Z.p), live: false },
    { id: "pbbody", svg: valveBody(PBODY.b, Z.p[0], Z.p[1], LEVER_Y.b, GATE_Z.p), live: false },
    { id: "header", svg: header(), live: false },
    { id: "meter", svg: meterBase(), live: false },
    { id: "float", svg: meterLive(pose.idd), live: true },
    { id: "metertop", svg: meterTop(), live: false },
    { id: "tank", svg: tank(), live: false },
    { id: "post", svg: post(), live: false },
    { id: "shaftback", svg: shaft(-24, LEVER_Y.a - 3), live: false },
    { id: "gate-na", svg: gate(LEVER_Y.a, GATE_Z.na, ARMS.a.down, ta.n, nOpen(pose.a)), live: true },
    { id: "gate-pa", svg: gate(LEVER_Y.a, GATE_Z.p, ARMS.a.up, ta.p, pOpen(TECH.vdd - pose.a)), live: true },
    { id: "quad-a", svg: quadrant("a"), live: false },
    { id: "link-na", svg: link("a", "n", GATE_Z.na, ta.n, tha), live: true },
    { id: "link-pa", svg: link("a", "p", GATE_Z.p, ta.p, tha), live: true },
    { id: "lever-a", svg: rocker("a", tha, high(pose.a)), live: true },
    { id: "shaftmid", svg: shaft(LEVER_Y.a + 3, LEVER_Y.b - 3), live: false },
    { id: "gate-nb", svg: gate(LEVER_Y.b, GATE_Z.nb, ARMS.b.down, tb.n, nOpen(pose.b)), live: true },
    { id: "gate-pb", svg: gate(LEVER_Y.b, GATE_Z.p, ARMS.b.up, tb.p, pOpen(TECH.vdd - pose.b)), live: true },
    { id: "quad-b", svg: quadrant("b"), live: false },
    { id: "link-nb", svg: link("b", "n", GATE_Z.nb, tb.n, thb), live: true },
    { id: "link-pb", svg: link("b", "p", GATE_Z.p, tb.p, thb), live: true },
    { id: "lever-b", svg: rocker("b", thb, high(pose.b)), live: true },
    { id: "shaftcap", svg: shaftCap(), live: false },
  ];
}

export const LABEL = "A 2-input NAND drawn as a valve stack: a supply tank and flow meter over two side-by-side PMOS valves, an output chamber with a sight glass and a gauge, then two NMOS valves stacked through a spacer down to a ground sump. Two levers on one shaft each shut one upper valve and open one lower valve as they rise.";
