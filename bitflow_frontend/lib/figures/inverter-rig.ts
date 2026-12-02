/**
 * lib/figures/inverter-rig.ts — Fig: the CMOS inverter as a valve stack on a bench.
 *
 * From the top: a supply tank (VDD), a flow meter (the current drawn from VDD), the PMOS gate valve, the output
 * chamber with its sight glass and pressure gauge (the output voltage), the NMOS gate valve, and the ground sump.
 * One input lever on a rocker drives both valve gates in opposite directions: lever up opens the lower (NMOS) valve
 * and closes the upper (PMOS) one. Half way through both are partly open and the flow meter jumps (shoot-through).
 * Every number comes from lib/figures/cmos.ts (square-law transistors, 20 fF load, slowed so 1 s shows 100 ps).
 *
 * layers(pose) lists every layer back to front; static ones are built once, live ones each frame.
 */
import * as k from "@/components/iso/iso-kit";
import { prismXZ, rectXZ, turnXZ } from "@/components/iso/xz";
import { METER_A, TECH, nOpen, pOpen } from "./cmos";

export const WIDTH = 600, HEIGHT = 470;
const PLATE = { x: -92, y: -50, w: 200, d: 104, r: 8 };
const PLATE_H = 12, FOOT_H = 5;
const SX = -38, SY = 0;                              // the stack's axis
const Z = { sump: [0, 18], nBody: [18, 44], chamber: [44, 92], pBody: [92, 118], meter: [118, 170], tank: [170, 208] } as const;
const BODY = { x: SX - 22, y: -19, w: 44, d: 38, r: 3 };
const GATE_Z = { n: 29.5, p: 103.5 };                // gate plates are 4 thick, centred here
const PIVOT = [36, 68] as const;                     // rocker axis (x, z), along y
const ARM = 37;                                      // pivot to each link pin
const THETA_MAX = (14 * Math.PI) / 180;
const LINK_Y = 0, ROCK_Y = [-3, 3] as const;
const GATE_OUT = SX + 22;                            // the bodies' +x face
const GAUGE = { x: SX + 20, y: 38, r: 11, z: 62, h: 6 };
const GLASS = { x: SX - 12, y: 26, r: 3.2, z0: 50, z1: 86 };
const METER_R = 6.5;

export const P = k.fitProjection(
  [...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0), [SX, SY, Z.tank[1] + 6], [PIVOT[0] + 62, 0, PIVOT[1] + 14], [SX - 30, 0, Z.tank[1]]],
  WIDTH, HEIGHT, { pad: 22, azimuth: 38 },
);

type Style = Parameters<typeof k.solidSvg>[1];
type LStyle = Parameters<typeof k.lineSvg>[1];
const at = (p: [number, number, number]) => k.iso(p, P);
const S = (paths: k.SolidPaths, style: Style = {}) => k.solidSvg(paths, style);
const L = (d: string, style: LStyle = {}) => k.lineSvg(d, style);
const D = (points: k.Flat[], style: Parameters<typeof k.dotsSvg>[1] = {}) => k.dotsSvg(points, style);
const byDepth = (pts: [number, number][]) => [...pts].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));
const circle = (cx: number, cy: number, r: number, n: number, z: number, from = 0) =>
  Array.from({ length: n }, (_, i) => { const a = from + (i / n) * Math.PI * 2; return at([cx + Math.cos(a) * r, cy + Math.sin(a) * r, z]); });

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
  const plan = { x: SX - 30, y: -28, w: 60, d: 56, r: 5 };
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

function valveBody(z0: number, z1: number, gz: number) {
  const out: string[] = [];
  const flange = k.insetPlan(BODY, -2);
  out.push(S(k.slabOf(flange, z0, 3, P, 4, 0.5), { tone: "mid" }));
  out.push(S(k.slabOf(BODY, z0 + 3, z1 - z0 - 6, P, 4, 0.6), { tone: "hi", crease: "lo", inner: L(k.sideSeam(BODY, (z0 + z1) / 2 + 5, P, 4), { tone: "faint" }) }));
  out.push(S(k.slabOf(flange, z1 - 3, 3, P, 4, 0.5), { tone: "mid" }));
  out.push(D(k.corners(flange, 3.4).map(([x, y]) => at([x, y, z1])), { size: 0.5 }));
  const guide = { x: GATE_OUT, y: -9, w: 6, d: 18, r: 1.2 };
  out.push(S(k.slabOf(guide, gz - 5, 10, P, 3, 0.4), { tone: "mid" }));
  out.push(D([at([GATE_OUT + 3, -6, gz + 5]), at([GATE_OUT + 3, 6, gz + 5])], { size: 0.4 }));
  return out.join("");
}

function chamber() {
  const [z0, z1] = Z.chamber;
  const out: string[] = [];
  out.push(S(k.cylinder(SX, SY, 25, z0, 3, P, 56, 0.6), { tone: "mid" }));
  out.push(S(k.cylinder(SX, SY, 22, z0 + 3, z1 - z0 - 6, P, 64), { tone: "hi", crease: "lo", inner: L([z0 + 14, z1 - 14].map((z) => k.sideArc(SX, SY, 22, z, P, 40)).join(""), { tone: "faint" }) }));
  out.push(S(k.cylinder(SX, SY, 25, z1 - 3, 3, P, 56, 0.6), { tone: "mid" }));
  out.push(D(circle(SX, SY, 23.5, 10, z1), { size: 0.45 }));
  // sight-glass brackets and bottom boss (the glass and its level are live)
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
  out.push(S(k.cylinder(SX, SY, 26, z0 + 3, z1 - z0 - 6, P, 72), { tone: "hi", crease: "lo", inner: L([z0 + 12, z0 + 26].map((z) => k.sideArc(SX, SY, 26, z, P, 48)).join(""), { tone: "faint" }) }));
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

function pivotPost() {
  const [px, pz] = PIVOT;
  return [
    S(k.cylinder(px, -10, 6, 0, 4, P, 28), { tone: "mid" }),
    S(k.cylinder(px, -10, 3.6, 4, pz - 12, P, 28), { tone: "mid", crease: "none", inner: L(k.sideArc(px, -10, 3.6, 30, P, 16), { tone: "faint" }) }),
    S(k.slabOf({ x: px - 6, y: -14, w: 12, d: 8, r: 1.4 }, pz - 8, 16, P, 3, 0.5), { tone: "mid" }),
    D([at([px - 3.4, -6.5, pz + 8]), at([px + 3.4, -6.5, pz + 8])], { size: 0.4 }),
  ].join("");
}

/** The quadrant the lever moves against: an arc plate with a tick every 0.18 V (0 V at the bottom, 1.8 V at the top). */
function quadrant() {
  const [px, pz] = PIVOT, R = 64, y = -6.5;
  const arc = (r: number) => Array.from({ length: 25 }, (_, i) => { const a = -THETA_MAX - 0.05 + ((2 * THETA_MAX + 0.1) * i) / 24; return [px + r * Math.cos(a), pz + r * Math.sin(a)] as [number, number]; });
  const ticks: string[] = [];
  for (let i = 0; i <= 10; i++) {
    const a = -THETA_MAX + (2 * THETA_MAX * i) / 10, len = i % 5 === 0 ? 5 : 3;
    ticks.push(k.segment([px + (R + 6) * Math.cos(a), y, pz + (R + 6) * Math.sin(a)], [px + (R + 6 - len) * Math.cos(a), y, pz + (R + 6 - len) * Math.sin(a)], P));
  }
  return S(prismXZ([...arc(R + 6), ...arc(R - 4).reverse()], y - 1.5, y, P), { tone: "lo" }) + L(ticks.join(""), { tone: "mid" });
}

// ── live parts ───────────────────────────────────────────────────────────────
export interface Pose { vin: number; vout: number; idd: number }
export const thetaOf = (vin: number) => (vin / TECH.vdd - 0.5) * 2 * THETA_MAX;
/** How far each gate is pulled out of its body (world units): set by the rocker, so by the lever. */
export const gateTravel = (vin: number) => { const s = Math.sin(thetaOf(vin)); return { n: ARM * s, p: -ARM * s }; };

const GATE_LEN = 30, GATE_REST = GATE_OUT - GATE_LEN + 14;
function gate(which: "n" | "p", travel: number, open: number) {
  const gz = GATE_Z[which], x = GATE_REST + travel;
  const shown = { x: GATE_OUT + 6, y: -8, w: Math.max(0.5, x + GATE_LEN - (GATE_OUT + 6)), d: 16, r: 1 };
  const eye: [number, number] = [x + GATE_LEN - 3, 0];
  return [
    S(k.slabOf(shown, gz - 2.5, 5, P, 3, 0.3), { tone: open > 0.02 ? "hi" : "mid", crease: open > 0.02 ? "lo" : "faint" }),
    S(k.cylinder(eye[0], eye[1], 2.6, gz + 2, 1.4, P, 16), { tone: "mid" }),
    D([at([eye[0], eye[1], gz + 3.4])], { size: 0.5 }),
  ].join("");
}

function link(which: "n" | "p", travel: number, theta: number) {
  const gz = GATE_Z[which];
  const from = GATE_REST + travel + GATE_LEN - 3;
  const [pin] = turnXZ([[PIVOT[0], PIVOT[1] + (which === "p" ? ARM : -ARM)]], PIVOT[0], PIVOT[1], theta);
  const rod = { x: Math.min(from, pin[0]), y: LINK_Y - 1.2, w: Math.abs(pin[0] - from), d: 2.4, r: 1 };
  return S(k.slabOf(rod, gz + 2.2, 2.4, P, 3), { tone: "mid" });
}

function rocker(theta: number) {
  const [px, pz] = PIVOT;
  const turn = (ring: [number, number][]) => turnXZ(ring, px, pz, theta);
  const pins = [ARM, -ARM].map((dz) => turn([[px, pz + dz]])[0]);
  return [
    S(prismXZ(turn(rectXZ(px, pz, 8, 2 * ARM + 10, 3)), ROCK_Y[0], ROCK_Y[1], P), { tone: "mid" }),
    S(prismXZ(turn(rectXZ(px + 28, pz, 52, 7, 2.5)), ROCK_Y[0] + 0.5, ROCK_Y[1] - 0.5, P), { tone: "mid" }),
    S(prismXZ(turn(rectXZ(px + 58, pz, 12, 15, 4)), ROCK_Y[0] - 1.5, ROCK_Y[1] + 1.5, P), { tone: "hi", crease: "lo", lit: true }),
    L([k.sideRing([px, ROCK_Y[1], pz], 2.6, "y", P), ...pins.map(([x, z]) => k.sideRing([x, ROCK_Y[1], z], 1.6, "y", P))].join(""), { tone: "lo" }),
    D([at([px, ROCK_Y[1], pz]), ...pins.map(([x, z]) => at([x, ROCK_Y[1], z]))], { size: 0.5 }),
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
  const t = gateTravel(pose.vin), theta = thetaOf(pose.vin);
  return [
    { id: "plate", svg: plate(), live: false },
    { id: "sump", svg: sump(), live: false },
    { id: "nbody", svg: valveBody(Z.nBody[0], Z.nBody[1], GATE_Z.n), live: false },
    { id: "chamber", svg: chamber(), live: false },
    { id: "glass", svg: glassFill(pose.vout), live: true },
    { id: "glasstop", svg: glassTop(), live: false },
    { id: "gauge", svg: gaugeBody(), live: false },
    { id: "needle", svg: needle(pose.vout), live: true },
    { id: "pbody", svg: valveBody(Z.pBody[0], Z.pBody[1], GATE_Z.p), live: false },
    { id: "meter", svg: meterBase(), live: false },
    { id: "float", svg: meterLive(pose.idd), live: true },
    { id: "metertop", svg: meterTop(), live: false },
    { id: "tank", svg: tank(), live: false },
    { id: "ngate", svg: gate("n", t.n, nOpen(pose.vin)), live: true },
    { id: "pgate", svg: gate("p", t.p, pOpen(TECH.vdd - pose.vin)), live: true },
    { id: "post", svg: pivotPost(), live: false },
    { id: "nlink", svg: link("n", t.n, theta), live: true },
    { id: "plink", svg: link("p", t.p, theta), live: true },
    { id: "quadrant", svg: quadrant(), live: false },
    { id: "rocker", svg: rocker(theta), live: true },
  ];
}

export const LABEL = "A CMOS inverter drawn as a valve stack: a supply tank at the top, a flow meter, the PMOS gate valve, an output chamber with a sight glass and a gauge, the NMOS gate valve and a ground sump. One lever on a rocker opens one valve as it closes the other.";
