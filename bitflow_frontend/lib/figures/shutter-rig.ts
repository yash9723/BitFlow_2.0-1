/**
 * lib/figures/shutter-rig.ts — Fig 17.1: setup and hold as a photo-finish rail.
 *
 * The rail is a time axis, 10 units per ns, with zero at the clock edge. A cursor trolley runs along it each cycle: that
 * is time passing. The D carriage sits where D changes; as the cursor passes it, the carriage's tab pops up (D goes from
 * 0 to 1). At zero the shutter blade drops: the clock edge. The red window ruled on the rail is setup + hold around the
 * edge. The Q flag shows what the flip-flop captured, by captureResult (lib/academy/anim.ts) with the timing chapter's
 * own numbers: up 0.8 ns after the edge if D changed before the window (new), down if after it (old), and hung halfway,
 * trembling, if D changed inside it (metastable) until it settles one way. How long it hangs is illustrative.
 */
import * as k from "@/components/iso/iso-kit";
import { prismXZ, rectXZ } from "@/components/iso/xz";
import { captureResult } from "@/lib/academy/anim";
import { bench, type Layer } from "./bench";

/** The timing chapter's setup/hold animation's numbers (components/academy/anim/systems.tsx SetupHold), in ns. */
export const SETUP = 1.5, HOLD = 1, CLK_Q = 0.8, SETTLE = 3.2, SPAN = 5;
export type Result = ReturnType<typeof captureResult>;
export const resultOf = (edge: number): Result => captureResult(edge, SETUP, HOLD);
/** Which way a metastable flip-flop finally falls: D changing early in the window favours the new value. Illustrative. */
export const settlesTo = (edge: number) => (edge < (HOLD - SETUP) / 2 ? 1 : 0);
export const dAt = (edge: number, tau: number) => (tau >= edge ? 1 : 0);
/** Where Q is headed at time tau (0, 1, or 0.5 while metastable). */
export function qTarget(edge: number, tau: number) {
  if (tau < CLK_Q) return 0;
  const r = resultOf(edge);
  return r === "new" ? 1 : r === "old" ? 0 : tau < SETTLE ? 0.5 : settlesTo(edge);
}

export function readoutOf(edge: number) {
  const r = resultOf(edge), when = Math.abs(edge) < 1e-9 ? "D at the edge" : `D ${Math.abs(edge).toFixed(1)} ns ${edge < 0 ? "before" : "after"} the edge`;
  return `${when} · ${r === "new" ? "captures 1" : r === "old" ? "keeps 0" : "metastable"}`;
}

// ── geometry ─────────────────────────────────────────────────────────────────
export const WIDTH = 640, HEIGHT = 400;
const U = 10;                                   // units per ns
const X0 = -(SPAN + 1.2) * U, X1 = (SPAN + 1.2) * U;
const PLATE = { x: X0 - 12, y: -16, w: X1 - X0 + 46, d: 54, r: 8 };
const RAIL = { x: X0, y: 0, w: X1 - X0, d: 14, r: 1 }, RAIL_H = 4;
const TRACK_Y = [0.8, 6.4], SCALE_Y = [8, 13.4];
const GUIDE = { x: X0, y: 20, w: X1 - X0, d: 5, r: 1 }, GUIDE_H = 3;
const POST = [{ x: -2.5, y: -9, w: 5, d: 4, r: 0.6 }, { x: -2.5, y: 28, w: 5, d: 4, r: 0.6 }], BAR_Z = 40;
const BLADE = { y0: 0.4, y1: 6.8, h: 12, open: 25, shut: 14 };
const QX = X1 + 14, QY = 4, MAST_H = 38;
const WINDOW = { x: -SETUP * U, y: TRACK_Y[1] + 3.4, w: (SETUP + HOLD) * U, d: SCALE_Y[1] - TRACK_Y[1] - 3.8, r: 0.4 };

export const P = k.fitProjection(
  [...k.boxCorners(PLATE, -17, 0), [-3, POST[0].y, BAR_Z + 4], [3, POST[1].y + 4, BAR_Z + 4], [QX, QY, MAST_H + 4]],
  WIDTH, HEIGHT, { pad: 16, azimuth: 66, elevation: 38 },
);
const B = bench(P);
const { at, S, L, D } = B;

function rail() {
  const out = [S(k.slabOf(RAIL, 0, RAIL_H, P, 3, 0.4), { tone: "mid" })];
  // the carriage track: a groove along the back half
  out.push(L(k.planOutline({ x: X0 + 2, y: TRACK_Y[0], w: X1 - X0 - 4, d: TRACK_Y[1] - TRACK_Y[0], r: 0.6 }, RAIL_H, P, 2), { tone: "lo" }));
  // the time scale along the front half: a tick each 0.5 ns, a long one each ns, the edge at zero
  // (the ticks hang from the groove's front edge, so every one starts on a stroke)
  const t = k.topTicks(-SPAN * U, SPAN * U, U / 2, 2, TRACK_Y[1], RAIL_H, [1.6, 3], P);
  out.push(L(t.minor, { tone: "lo" }), L(t.major, { tone: "mid" }));
  out.push(L(k.lineOnTop([-SPAN * U, TRACK_Y[1] + 3], [SPAN * U, TRACK_Y[1] + 3], RAIL_H, P), { tone: "lo" }) +
    D([at([-SPAN * U, TRACK_Y[1] + 3, RAIL_H]), at([SPAN * U, TRACK_Y[1] + 3, RAIL_H])], { size: 0.4 }));
  // slight colour: the clock edge at zero in green, the setup + hold window in red
  out.push(L(k.lineOnTop([0, TRACK_Y[1]], [0, RAIL.y + RAIL.d], RAIL_H, P), { tone: "green" }));
  // the setup + hold window, ruled in red, hatched each 0.5 ns
  const hatch: string[] = [];
  for (let x = WINDOW.x + U / 2; x < WINDOW.x + WINDOW.w - 0.1; x += U / 2) hatch.push(k.lineOnTop([x, WINDOW.y], [x, WINDOW.y + WINDOW.d], RAIL_H, P));
  out.push(L(k.planOutline(WINDOW, RAIL_H, P, 2), { tone: "red" }), L(hatch.join(""), { tone: "red" }));
  for (const x of [X0 + 1, X1 - 5]) out.push(S(k.slabOf({ x, y: TRACK_Y[0] - 0.4, w: 4, d: TRACK_Y[1] - TRACK_Y[0] + 0.8, r: 0.5 }, RAIL_H, 3, P, 2, 0.3), { tone: "mid" }));
  return out.join("");
}

function guide() {
  return S(k.slabOf(GUIDE, 0, GUIDE_H, P, 3, 0.4), { tone: "mid" }) +
    L(k.lineOnTop([X0 + 3, GUIDE.y + GUIDE.d / 2], [X1 - 3, GUIDE.y + GUIDE.d / 2], GUIDE_H, P), { tone: "lo" }) +
    D([at([X0 + 3, GUIDE.y + GUIDE.d / 2, GUIDE_H]), at([X1 - 3, GUIDE.y + GUIDE.d / 2, GUIDE_H])], { size: 0.45 });
}

const post = (p: k.Plan) => S(k.slabOf({ ...p, x: p.x - 2, y: p.y - 2, w: p.w + 4, d: p.d + 4 }, 0, 3, P, 2, 0.4), { tone: "mid" }) +
  S(k.slabOf(p, 3, BAR_Z - 3, P, 2, 0.3), { tone: "mid", inner: L(k.sideSeam(p, BAR_Z - 6, P, 2), { tone: "faint" }) });
function bar() {
  const plan = { x: -3.5, y: POST[0].y - 1, w: 7, d: POST[1].y + POST[1].d - POST[0].y + 2, r: 0.8 };
  return S(k.slabOf(plan, BAR_Z, 4, P, 2, 0.4), { tone: "mid", crease: "lo" }) +
    D([POST[0], POST[1]].map((p) => at([0, p.y + p.d / 2, BAR_Z + 4])), { size: 0.5 });
}
/** The shutter blade, hanging from the bar on two rods; `shut` 0..1 is how far it has dropped. */
function blade(shut: number) {
  const z = BLADE.open + (BLADE.shut - BLADE.open) * shut, plan = { x: -0.9, y: BLADE.y0, w: 1.8, d: BLADE.y1 - BLADE.y0, r: 0.3 };
  const rods = [BLADE.y0 + 1.2, BLADE.y1 - 1.2].map((y) => S(k.cylinder(0, y, 0.5, z + BLADE.h, BAR_Z - z - BLADE.h, P, 10), { tone: "mid", crease: "none" })).join("");
  return rods + S(k.slabOf(plan, z, BLADE.h, P, 2), { tone: shut > 0.5 ? "hi" : "mid", crease: "lo", lit: shut > 0.5 });
}

/** The D carriage at `edge` ns, with its tab raised by `d` (0..1). */
function carriage(edge: number, d: number) {
  const x = edge * U, body = { x: x - 5, y: TRACK_Y[0] + 0.4, w: 10, d: TRACK_Y[1] - TRACK_Y[0] - 0.8, r: 0.8 };
  const tongue = { x: x - 1.6, y: body.y + body.d - 0.6, w: 3.2, d: SCALE_Y[0] - body.y - body.d + 2.6, r: 0.4 };
  const tab = { x: x - 2.5, y: body.y + 1.2, w: 5, d: body.d - 2.4, r: 0.5 }, top = RAIL_H + 5;
  return S(k.slabOf(tongue, RAIL_H, 0.6, P, 2), { tone: "lo", crease: "none" }) +
    L(k.lineOnTop([x, tongue.y + 0.8], [x, tongue.y + tongue.d], RAIL_H + 0.6, P), { tone: "blue" }) +
    `<g data-tint="blue">${D([at([x, tongue.y + 0.8, RAIL_H + 0.6])], { size: 0.45, tone: "hi" })}</g>` +
    S(k.slabOf(body, RAIL_H, 5, P, 2, 0.5), { tone: "mid", crease: "lo" }) +
    D([at([body.x + 1.4, body.y + 1, top]), at([body.x + body.w - 1.4, body.y + body.d - 1, top])], { size: 0.4 }) +
    S(k.slabOf(tab, top, 0.4 + 2.6 * d, P, 2, 0.3), { tone: d > 0.5 ? "hi" : "mid", lit: d > 0.5 });
}

/** The cursor trolley at time `tau`, its arm reaching back over the scale. */
function cursor(tau: number) {
  const x = Math.max(-SPAN - 0.6, Math.min(SPAN + 0.6, tau)) * U;
  const car = { x: x - 4, y: GUIDE.y - 1, w: 8, d: GUIDE.d + 2, r: 0.8 };
  const arm = { x: x - 0.8, y: SCALE_Y[0] + 1.2, w: 1.6, d: car.y - SCALE_Y[0] - 1.2 + 2, r: 0.3 };
  return S(k.slabOf(car, GUIDE_H, 4, P, 2, 0.4), { tone: "mid", crease: "lo" }) +
    S(k.slabOf(arm, RAIL_H + 1.6, 1, P, 2), { tone: "hi", crease: "none" }) +
    L(k.lineOnTop([x, arm.y + 0.4], [x, car.y - 0.8], RAIL_H + 2.6, P), { tone: "amber" }) +
    `<g data-tint="amber">${D([at([x, arm.y + 0.4, RAIL_H + 2.6]), at([x, car.y - 0.8, RAIL_H + 2.6])], { size: 0.5, tone: "hi" })}</g>` +
    D([at([car.x + 1.4, car.y + car.d / 2, GUIDE_H + 4]), at([car.x + car.w - 1.4, car.y + car.d / 2, GUIDE_H + 4])], { size: 0.4 });
}

/** The Q mast past the rail's end; its flag stands at level q (0 down, 1 up) and is lit when up. */
function qMast(q: number, shake: number) {
  const base = S(k.cylinder(QX, QY, 5, 0, 3, P, 24), { tone: "mid" }) + D(B.circle(QX, QY, 4, 6, 3), { size: 0.4 });
  const mast = S(k.cylinder(QX, QY, 1.1, 3, MAST_H - 3, P, 12), { tone: "mid", crease: "none" }) + S(k.cylinder(QX, QY, 1.8, MAST_H, 1.4, P, 14), { tone: "mid" });
  const z = 8 + q * 20 + shake, flag = prismXZ(rectXZ(QX + 1.1 + 4.5, z, 9, 6, 0.6), QY - 0.5, QY + 0.5, P);
  const stops = [7, 31].map((zz) => S(k.cylinder(QX, QY, 1.7, zz, 1, P, 12), { tone: "lo" })).join("");
  return base + mast + stops + S(flag, { tone: q > 0.75 ? "hi" : "mid", crease: "lo", lit: q > 0.75 });
}

export interface Pose { edge: number; tau: number; d: number; shut: number; q: number; shake: number }

/** Every layer, back to front; live ones are rebuilt each frame. */
export function layers(p: Pose): Layer[] {
  return [
    { id: "plate", svg: B.plate(PLATE, { ruler: false }), live: false },
    { id: "post-back", svg: post(POST[0]), live: false },
    { id: "rail", svg: rail(), live: false },
    { id: "carriage", svg: carriage(p.edge, p.d), live: true },
    { id: "blade", svg: blade(p.shut), live: true },
    { id: "guide", svg: guide(), live: false },
    { id: "cursor", svg: cursor(p.tau), live: true },
    { id: "post-front", svg: post(POST[1]), live: false },
    { id: "bar", svg: bar(), live: false },
    { id: "q", svg: qMast(p.q, p.shake), live: true },
  ];
}

export const LABEL = "A photo-finish rail for setup and hold: the rail is time in nanoseconds with the clock edge at zero, a cursor trolley runs along it, the D carriage marks when D changes and raises its tab as the cursor passes, a shutter blade drops at zero for the clock edge, a red window around zero marks setup and hold, and the Q flag rises, stays down, or hangs halfway trembling, depending on whether D changed before, after or inside the window.";
