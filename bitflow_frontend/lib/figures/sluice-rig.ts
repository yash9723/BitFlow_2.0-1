/**
 * lib/figures/sluice-rig.ts — Fig 22.1: an NMOS transistor as a glass-sided flume with a sill (Tsividis's fluid model).
 *
 * The reservoir on the left is the source, held at one level by its overflow standpipe. The sill in the middle is the
 * channel: the gate wheel lowers it, and how far its top sits below the source level is the overdrive V_GS − V_T (above
 * the level, below threshold, nothing flows). The section on the right is the drain: its weir sets its level, V_DS
 * below the source. Along the sill the water is V_ov deep at the source end and V_ov − V_DS at the drain end, and the
 * depth between follows the gradual-channel law q(x)² = q_S² − x·(q_S² − q_D²). The flow is (q_S² − q_D²)/2, which is
 * the square law: once the drain sits more than V_ov below the source, the water thins to nothing at the sill's edge
 * and spills over (pinch-off), and lowering the drain further changes nothing (saturation). idOf is lib/analog's
 * mosCurrent for the chapter's 0.42 × 0.15 µm NMOS; scripts/figures.check.ts checks the flume against it.
 */
import * as k from "@/components/iso/iso-kit";
import { prismXZ, rectXZ, turnXZ, type XZ } from "@/components/iso/xz";
import { SKY130_TEACH, mosCurrent, type Region } from "@/lib/analog/mos";
import { bench, type Layer } from "./bench";

export const WIDTH = 640, HEIGHT = 360;
export const W_UM = 0.42, L_UM = 0.15, VMAX = SKY130_TEACH.vdd, VT = SKY130_TEACH.vtn;
export const I_FULL_UA = 800;

// ── the model ────────────────────────────────────────────────────────────────
/** Drain current (A) and region of the chapter's NMOS, source and body at 0 V. */
export const idOf = (vgs: number, vds: number): { i: number; region: Region } => mosCurrent("n", W_UM, L_UM, vds, vgs, 0, SKY130_TEACH);
/** The water depth along the sill, in volts: x = 0 at the source end .. 1 at the drain end. */
export function depthAt(vgs: number, vds: number, x: number) {
  const qs = Math.max(0, vgs - VT), qd = Math.max(0, qs - vds);
  return Math.sqrt(Math.max(0, qs * qs - x * (qs * qs - qd * qd)));
}
/** The flume's flow, before channel-length modulation: β/2 · (q_S² − q_D²). */
export function flowOf(vgs: number, vds: number) {
  const qs = depthAt(vgs, vds, 0), qd = depthAt(vgs, vds, 1);
  return ((SKY130_TEACH.kn * (W_UM / L_UM)) / 2) * (qs * qs - qd * qd);
}

// ── geometry ─────────────────────────────────────────────────────────────────
const KV = 16;                                                    // world units per volt of level
const BASE_Z = 6, Z_SRC = 50, RIM = 62, LOW = 18;
const IN = { y0: -12, y1: 12 };
const SRC = { x0: -100, x1: -64 }, SILL = { x0: -64, x1: 20 }, DRN = { x0: 20, x1: 50 }, WEIR = { x0: 50, x1: 52 }, OUT = { x0: 52, x1: 60 };
const PLATE = { x: -118, y: -26, w: 196, d: 80, r: 8 };
const GWHEEL = { x: -22, z: 10, r: 6.5 }, DWHEEL = { x: 35, z: 10, r: 6.5 };
const GAUGE = { x: 58, y: 38, r: 12, h: 8 };
const STAND = { x: -90, y: -4, r: 3 };
/** Heights: the sill's top for a gate voltage, the drain's level for a drain voltage. */
export const sillZ = (vgs: number) => Z_SRC - KV * (vgs - VT);
export const drainZ = (vds: number) => Z_SRC - KV * vds;
const disc = (cx: number, cz: number, r: number, n = 20): XZ[] => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * Math.PI * 2), cz + r * Math.sin((i / n) * Math.PI * 2)]);

const X0 = SRC.x0 - 4, X1 = OUT.x1 + 4, INFLOW_X = -76;
export const P = k.fitProjection(
  [...k.boxCorners(PLATE, -17, 0), [X0, IN.y0 - 4, RIM], [X1, IN.y0 - 4, RIM], [X0, IN.y1 + 4, RIM], [X1, IN.y1 + 4, RIM], [INFLOW_X, PLATE.y + 5, RIM + 12]],
  WIDTH, HEIGHT, { pad: 18, azimuth: 68, elevation: 30 },
);
const B = bench(P);
const { at, S, L, D } = B;

// ── static parts ─────────────────────────────────────────────────────────────
/** The base slab under the flume, its back wall with two staff gauges, and the source end wall. */
function backs() {
  const base = { x: X0, y: IN.y0 - 4, w: X1 - X0, d: IN.y1 - IN.y0 + 8, r: 2 };
  const back = { x: X0, y: IN.y0 - 4, w: X1 - X0, d: 4, r: 0.6 };
  return [
    S(k.slabOf(base, 0, BASE_Z, P, 3, 0.5), { tone: "lo", inner: L(k.sideSeam(base, 3, P, 3), { tone: "faint" }) }),
    S(k.slabOf(back, BASE_Z, RIM - BASE_Z, P, 2, 0.3), { tone: "mid", inner: L(k.sideSeam(back, RIM - 6, P, 2), { tone: "faint" }) }),
    S(k.slabOf({ x: X0, y: IN.y0, w: 4, d: IN.y1 - IN.y0, r: 0.4 }, BASE_Z, RIM - BASE_Z, P, 2, 0.3), { tone: "mid" }),
    D(Array.from({ length: 14 }, (_, i) => at([X0 + 6 + i * ((X1 - X0 - 12) / 13), IN.y0 - 2, RIM])), { size: 0.4 }),
  ].join("");
}

/** The inflow pipe over the back wall into the reservoir, on a support post, with its hand valve. */
function inflow() {
  const x = INFLOW_X, z = RIM + 4, r = 2.6, y0 = PLATE.y + 5, y1 = IN.y0 + 8;
  return [
    S(k.cylinder(x, y0 + 4, 3.4, 0, 2, P, 20), { tone: "mid" }),
    S(k.cylinder(x, y0 + 4, 1.6, 2, z - r - 2, P, 14), { tone: "mid", crease: "none" }),
    S(prismXZ(disc(x, z, r, 18), y0, y1, P), { tone: "mid", crease: "lo" }),
    S(prismXZ(disc(x, z, r + 1.2, 18), y0 + 9, y0 + 12, P), { tone: "mid" }),
    S(prismXZ(disc(x, z, r + 1.2, 18), IN.y0 - 7, IN.y0 - 4, P), { tone: "mid" }),
    S(k.cylinder(x, y0 + 10.5, 1, z + r, 4, P, 10), { tone: "mid", crease: "none" }),
    L(k.ring(x, y0 + 10.5, 4, z + r + 4, P, 20), { tone: "mid" }),
    D([at([x, y0 + 10.5, z + r + 4])], { size: 0.5 }),
  ].join("");
}

/** The overflow standpipe that holds the reservoir at one level, with its collar on the floor. */
const standpipe = () => S(k.cylinder(STAND.x, STAND.y, STAND.r + 1.6, BASE_Z, 2.4, P, 24), { tone: "mid" }) +
  S(k.cylinder(STAND.x, STAND.y, STAND.r, BASE_Z + 2.4, Z_SRC + 1 - BASE_Z - 2.4, P, 24), { tone: "mid", crease: "lo" }) +
  L(k.ring(STAND.x, STAND.y, STAND.r - 1, Z_SRC + 1, P, 20), { tone: "lo" });

/** The near side: a low wall with the glass above it, its posts, and the top rail. */
function fronts() {
  const wall = { x: X0, y: IN.y1, w: X1 - X0, d: 4, r: 0.6 };
  const out = [S(k.slabOf(wall, BASE_Z, LOW - BASE_Z, P, 2, 0.3), { tone: "mid", inner: L(k.sideSeam(wall, BASE_Z + 3, P, 2), { tone: "faint" }) })];
  for (const x of [X0, SRC.x1 - 2, WEIR.x0, X1 - 4]) {
    out.push(S(k.slabOf({ x, y: IN.y1, w: 4, d: 4, r: 0.5 }, LOW, RIM - LOW, P, 2, 0.3), { tone: "mid" }));
    out.push(D([at([x + 2, IN.y1 + 4, LOW + 3]), at([x + 2, IN.y1 + 4, RIM - 3])], { size: 0.4 }));
  }
  return out.join("");
}

/** The outfall's end wall, and the meter line from the outfall to the gauge. */
function outfall() {
  return S(k.slabOf({ x: OUT.x1, y: IN.y0, w: 4, d: IN.y1 - IN.y0, r: 0.4 }, BASE_Z, RIM - BASE_Z, P, 2, 0.3), { tone: "mid" });
}
const meterLine = () => S(prismXZ(disc(GAUGE.x, 4.5, 1.8, 16), IN.y1 + 4, GAUGE.y - GAUGE.r + 1, P), { tone: "mid", crease: "lo" }) +
  S(prismXZ(disc(GAUGE.x, 4.5, 2.8, 16), IN.y1 + 4, IN.y1 + 6.5, P), { tone: "mid" });

function gaugeBody() {
  const { x, y, r, h } = GAUGE;
  const ticks = k.radialTicks(x, y, r - 2.4, 32, 4, h, [1, 2.2], P, -Math.PI * 0.75, Math.PI * 1.5);
  return [
    S(k.cylinder(x, y, r + 1.5, 0, 2, P, 48), { tone: "mid" }),
    S(k.cylinder(x, y, r, 2, h - 2, P, 56, 0.6), { tone: "hi", crease: "lo" }),
    L(k.knurl(x, y, r, h - 2.4, h, 60, P, 0.3), { tone: "lo" }),
    L(k.ring(x, y, r - 1.8, h, P, 56), { tone: "lo" }),
    L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }),
  ].join("");
}

/** A handwheel's dial plate on the low wall: one turn is 0 to 1.8 V, a tick every 0.1 V, long ones every 0.5 V. */
function dialPlate(x: number, z: number, r: number) {
  const y = IN.y1 + 5, minor: string[] = [], major: string[] = [];
  for (let i = 0; i < 18; i++) {
    const a = Math.PI / 2 - (i / 18) * Math.PI * 2, long = i % 5 === 0, r0 = r + 2.4;
    (long ? major : minor).push(`M${at([x + Math.cos(a) * r0, y, z + Math.sin(a) * r0]).join(",")}L${at([x + Math.cos(a) * (r + 5), y, z + Math.sin(a) * (r + 5)]).join(",")}`);
  }
  const rule = disc(x, z, r + 2.4, 48).map(([px, pz]) => at([px, y, pz]));
  return S(prismXZ(disc(x, z, r + 5, 36), IN.y1 + 4, y, P), { tone: "lo", crease: "faint" }) +
    L(`M${rule.map((q) => q.join(",")).join("L")}Z`, { tone: "lo" }) + L(minor.join(""), { tone: "lo" }) + L(major.join(""), { tone: "mid" });
}

// ── live parts ───────────────────────────────────────────────────────────────
export interface Pose {
  vgs: number; vds: number;
  /** How far the flow markers have travelled, 0..1 of a lap. */
  phase: number;
}

/** Water in a section from x0 to x1 at level z, lit. */
const pool = (x0: number, x1: number, z: number) => {
  const w = x1 - x0, r = (fx: number, y: number, fw: number) => k.lineOnTop([x0 + w * fx, y], [x0 + w * (fx + fw), y], z, P);
  return S(k.slabOf({ x: x0, y: IN.y0, w, d: IN.y1 - IN.y0, r: 0.4 }, BASE_Z, z - BASE_Z, P, 2), { tone: "hi", crease: "lo", lit: true }) +
    L(r(0.15, -6, 0.3) + r(0.5, 1, 0.3) + r(0.25, 7, 0.25), { tone: "lo", free: true });
};

/** The water over the sill, as a lit prism whose top follows the depth profile. Empty below threshold. */
function channel(vgs: number, vds: number) {
  if (vgs <= VT) return "";
  const z0 = sillZ(vgs), n = 24, len = SILL.x1 - SILL.x0;
  const top: XZ[] = Array.from({ length: n + 1 }, (_, i) => [SILL.x0 + (len * i) / n, z0 + KV * depthAt(vgs, vds, i / n)]);
  return S(prismXZ([[SILL.x0, z0], [SILL.x1, z0], ...top.reverse()], IN.y0, IN.y1, P), { tone: "hi", crease: "lo", lit: true });
}

/** Flow markers on the surface: equally spaced in water carried, so they spread and speed up where the water thins. */
function markers(vgs: number, vds: number, phase: number) {
  if (vgs <= VT || vds <= 0) return "";
  const qs = depthAt(vgs, vds, 0), qd = depthAt(vgs, vds, 1), a = qs * qs, b = a - qd * qd;
  const flat = b < 1e-6;
  const whole = flat ? qs : (2 / (3 * b)) * (a ** 1.5 - (a - b) ** 1.5);
  const xOf = (c: number) => (flat ? c / qs : (a - Math.max(0, a ** 1.5 - 1.5 * b * c) ** (2 / 3)) / b);
  const len = SILL.x1 - SILL.x0, z0 = sillZ(vgs), out: string[] = [];
  const pt = (u: number, y: number) => at([SILL.x0 + len * u, y, z0 + KV * depthAt(vgs, vds, u) + 0.1]);
  for (const [row, y] of [[0, -7], [0.5, 0], [0.25, 7]] as const) {
    for (let i = 0; i < 5; i++) {
      const u0 = xOf((((i + row) / 5 + phase) % 1) * whole), u1 = Math.min(0.995, u0 + 0.06);
      if (u0 < 0.99) out.push(`M${pt(u0, y).join(",")}L${pt(u1, y).join(",")}`);
    }
  }
  return L(out.join(""), { tone: "lo", free: true });
}

/** The sill: a block on a screw jack, its top set by the gate voltage. */
function sill(vgs: number) {
  const z = sillZ(vgs), plan = { x: SILL.x0, y: IN.y0, w: SILL.x1 - SILL.x0, d: IN.y1 - IN.y0, r: 0.4 };
  return S(k.slabOf(plan, BASE_Z, z - BASE_Z, P, 2), { tone: "lo", crease: "faint", inner: L(k.sideSeam(plan, z - 4, P, 2), { tone: "faint" }) }) +
    D([0.1, 0.3, 0.5, 0.7, 0.9].map((f) => at([SILL.x0 + (SILL.x1 - SILL.x0) * f, IN.y1 - 3, z])), { size: 0.4 });
}

/** Past pinch-off the water spills off the sill's edge down to the drain. */
function spill(vgs: number, vds: number) {
  if (vgs <= VT || vds <= vgs - VT) return "";
  const z1 = sillZ(vgs), z0 = drainZ(vds);
  return S(k.slabOf({ x: SILL.x1, y: IN.y0, w: 1.4, d: IN.y1 - IN.y0, r: 0.3 }, z0, z1 - z0 + 0.6, P, 2), { tone: "hi", crease: "lo", lit: true });
}

/** The weir: a plate whose top is the drain's level, and the sheet of water over it when anything flows. */
function weir(vds: number, flowing: boolean) {
  const z = drainZ(vds), plan = { x: WEIR.x0, y: IN.y0, w: WEIR.x1 - WEIR.x0, d: IN.y1 - IN.y0, r: 0.3 };
  return S(k.slabOf(plan, BASE_Z, z - BASE_Z - 0.6, P, 2), { tone: "mid", crease: "lo" }) +
    (flowing ? S(k.slabOf({ x: WEIR.x1, y: IN.y0, w: 1.2, d: IN.y1 - IN.y0, r: 0.3 }, BASE_Z + 4, z - BASE_Z - 4, P, 2), { tone: "hi", crease: "lo", lit: true }) : "");
}

/** A handwheel on the low wall: a disc with three spokes and a crank knob, turned by `turns`. */
function wheel(x: number, z: number, r: number, turns: number) {
  const a = Math.PI / 2 - turns * Math.PI * 2, y0 = IN.y1 + 6.5, y1 = y0 + 2.4;
  const spokes = [0, 1, 2].map((i) => {
    const t = a + (i * Math.PI * 2) / 3, h = at([x + Math.cos(t) * 2, y1, z + Math.sin(t) * 2]), e = at([x + Math.cos(t) * r, y1, z + Math.sin(t) * r]);
    return `M${h.join(",")}L${e.join(",")}`;
  });
  const [knob] = turnXZ([[x + r - 2.4, z]], x, z, a);
  return S(prismXZ(disc(x, z, 1.4, 12), IN.y1 + 5, y0, P), { tone: "mid" }) +
    S(prismXZ(disc(x, z, r, 32), y0, y1, P), { tone: "mid", crease: "lo", inner: L(spokes.join(""), { tone: "lo" }) }) +
    S(prismXZ(disc(x, z, 2, 16), y1, y1 + 0.8, P), { tone: "mid" }) +
    S(prismXZ(disc(knob[0], knob[1], 1.3, 12), y1, y1 + 3.4, P), { tone: "mid", crease: "lo" });
}

function needle(ua: number) {
  const { x, y, r, h } = GAUGE;
  const a = -Math.PI * 0.75 + Math.PI * 1.5 * Math.max(0, Math.min(1, ua / I_FULL_UA));
  const tip: [number, number] = [x + Math.sin(a) * (r - 3), y - Math.cos(a) * (r - 3)];
  const tail: [number, number] = [x - Math.sin(a) * 2.4, y + Math.cos(a) * 2.4];
  return L(k.lineOnTop(tail, tip, h + 0.2, P), { tone: "hi", free: "start" }) + L(k.ring(x, y, 1.2, h, P, 12), { tone: "mid" });
}

/** Every layer, back to front; live ones are rebuilt each frame. */
export function layers(p: Pose): Layer[] {
  const { vgs, vds } = p, ua = idOf(vgs, vds).i * 1e6;
  return [
    { id: "plate", svg: B.plate(PLATE, { strip: 110 }), live: false },
    { id: "inflow", svg: inflow(), live: false },
    { id: "backs", svg: backs(), live: false },
    { id: "source", svg: pool(SRC.x0, SRC.x1, Z_SRC), live: false },
    { id: "stand", svg: standpipe(), live: false },
    { id: "sill", svg: sill(vgs), live: true },
    { id: "channel", svg: channel(vgs, vds), live: true },
    { id: "markers", svg: markers(vgs, vds, p.phase), live: true },
    { id: "drain", svg: pool(DRN.x0, DRN.x1, drainZ(vds)), live: true },
    { id: "spill", svg: spill(vgs, vds), live: true },
    { id: "weir", svg: weir(vds, ua > 1), live: true },
    { id: "outfall", svg: outfall(), live: false },
    { id: "fronts", svg: fronts(), live: false },
    { id: "dials", svg: dialPlate(GWHEEL.x, GWHEEL.z, GWHEEL.r) + dialPlate(DWHEEL.x, DWHEEL.z, DWHEEL.r), live: false },
    { id: "gwheel", svg: wheel(GWHEEL.x, GWHEEL.z, GWHEEL.r, vgs / VMAX), live: true },
    { id: "dwheel", svg: wheel(DWHEEL.x, DWHEEL.z, DWHEEL.r, vds / VMAX), live: true },
    { id: "meter", svg: meterLine(), live: false },
    { id: "gauge", svg: gaugeBody(), live: false },
    { id: "needle", svg: needle(ua), live: true },
  ];
}

export const LABEL = "An NMOS transistor drawn as a glass-sided flume. A reservoir on the left is the source; a sill in the middle is the channel, lowered by the gate wheel; the section on the right is the drain, its level set by a weir. The water over the sill thins toward the drain, and once the drain is low enough it thins to nothing at the sill's edge and spills over: pinch-off. A dial reads the flow, the drain current.";
