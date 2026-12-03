/**
 * lib/figures/odometer-rig.ts — Fig 15.1: a 4-bit ripple counter as a binary odometer.
 *
 * Four wheels stand in a row, most significant on the left, each read at the pointer above it: the bright half up is
 * a 1. The clock plunger on the right turns the last wheel (bit 0) half a turn. A wheel that rolls from 1 to 0 tips
 * the carry rocker beside it, which turns the next wheel, and so on: only bit 0 sees the clock, and a change walks
 * along the row one wheel at a time, the reading passing through wrong values on the way. Each half-turn stands for
 * one flip-flop's delay. The model is stepOdo; scripts/figures.check.ts checks it passes through rippleSteps.
 */
import * as k from "@/components/iso/iso-kit";
import { prismXZ, rectXZ, turnXZ, type XZ } from "@/components/iso/xz";
import { bench, type Layer } from "./bench";

export const WIDTH = 640, HEIGHT = 360;
export const N = 4;
const PLATE = { x: -118, y: -36, w: 236, d: 80, r: 8 };
const PITCH = 44, R = 16, CZ = 30, Y0 = -4, Y1 = 4;
/** Bit i's wheel: bit 0 on the right. */
export const wheelX = (i: number) => (i - 1.5) * -PITCH;
const STAND_Y = [-12, -7] as const;
const BAR = { z: CZ + R + 9 };
const PLUNGER = { x: wheelX(0) + 34, y: 8, z: CZ + 6 };
const discXZ = (cx: number, cz: number, r: number, n = 28, from = 0, to = Math.PI * 2): XZ[] => {
  const closed = to - from >= Math.PI * 2 - 1e-9, pts: XZ[] = [];
  for (let i = 0; i < n + (closed ? 0 : 1); i++) { const a = from + ((to - from) * i) / n; pts.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]); }
  return pts;
};

// ── the model ────────────────────────────────────────────────────────────────
export interface Odo {
  /** Bit i of the count, bit 0 first. */
  bits: number[];
  /** The wheel now turning (−1: none), and how far through its half-turn, 0..1. */
  turning: number; t: number;
  /** The readings it has passed through since the last clock, ending with the settled count. */
  passed: number[];
}
export const valueOf = (bits: number[]) => bits.reduce((v, b, i) => v | (b << i), 0);
export const bitsOf = (v: number) => Array.from({ length: N }, (_, i) => (v >> i) & 1);
/** A clock edge: bit 0's wheel starts its half-turn (ignored while a change is still rippling). */
export const clockOdo = (s: Odo): Odo => (s.turning >= 0 ? s : { ...s, turning: 0, t: 0, passed: [] });
/** Advance by `f` of a half-turn: a wheel that finishes flips its bit, and one that fell from 1 to 0 starts the next. */
export function stepOdo(s: Odo, f: number): Odo {
  if (s.turning < 0) return s;
  const t = s.t + f;
  if (t < 1) return { ...s, t };
  const i = s.turning, was = s.bits[i], bits = s.bits.map((b, j) => (j === i ? b ^ 1 : b)), passed = [...s.passed, valueOf(bits)];
  return was === 1 && i < N - 1 ? { bits, turning: i + 1, t: 0, passed } : { bits, turning: -1, t: 0, passed };
}

export const P = k.fitProjection(
  [...k.boxCorners(PLATE, -17, 0), [wheelX(N - 1) - R - 14, 0, BAR.z + 6], [PLUNGER.x, PLUNGER.y, PLUNGER.z + 30], [wheelX(0) + R, 0, BAR.z + 6]],
  WIDTH, HEIGHT, { pad: 20, azimuth: 60 },
);
const B = bench(P);
const { at, S, L, D } = B;

// ── static parts ─────────────────────────────────────────────────────────────
/** The rail behind the wheels and a bearing standard for each, with its axle. */
function frame() {
  const rail = { x: wheelX(N - 1) - R - 8, y: STAND_Y[0] - 2, w: wheelX(0) - wheelX(N - 1) + 2 * R + 16, d: 9, r: 1.5 };
  const out = [S(k.slabOf(rail, 0, 5, P, 3, 0.5), { tone: "mid", inner: L(k.sideSeam(rail, 2.5, P, 3), { tone: "faint" }) })];
  out.push(D(Array.from({ length: N + 1 }, (_, i) => at([wheelX(N - 1) - PITCH / 2 + i * PITCH, rail.y + rail.d / 2, 5])), { size: 0.45 }));
  for (let i = N - 1; i >= 0; i--) {
    const x = wheelX(i), std = { x: x - 4, y: STAND_Y[0], w: 8, d: STAND_Y[1] - STAND_Y[0], r: 1 };
    out.push(S(k.slabOf(std, 5, CZ - 5, P, 3, 0.4), { tone: "mid", inner: L(k.sideSeam(std, CZ - 10, P, 3), { tone: "faint" }) }));
    out.push(S(prismXZ(discXZ(x, CZ, 5, 20), STAND_Y[0], STAND_Y[1], P), { tone: "mid" }));
    out.push(S(prismXZ(discXZ(x, CZ, 2.2, 14), STAND_Y[1], Y0, P), { tone: "mid", crease: "none" }));
  }
  return out.join("");
}

/** The pointer bar above the wheels on its two end posts, with a pointer at each wheel. */
function bar() {
  const x0 = wheelX(N - 1) - R - 8, x1 = wheelX(0) + R + 8;
  const out: string[] = [];
  for (const x of [x0, x1]) {
    out.push(S(k.slabOf({ x: x - 3, y: -3, w: 6, d: 6, r: 1 }, 0, 3, P, 3), { tone: "mid" }));
    out.push(S(k.slabOf({ x: x - 2, y: -2, w: 4, d: 4, r: 0.8 }, 3, BAR.z - 3, P, 2, 0.3), { tone: "mid" }));
  }
  const beam = { x: x0 - 3, y: -2.5, w: x1 - x0 + 6, d: 5, r: 1 };
  out.push(S(k.slabOf(beam, BAR.z, 3, P, 3, 0.4), { tone: "mid", inner: L(k.sideSeam(beam, BAR.z + 1.5, P, 3), { tone: "faint" }) }));
  for (let i = 0; i < N; i++) {
    const x = wheelX(i);
    out.push(S(prismXZ([[x - 3, BAR.z], [x + 3, BAR.z], [x, BAR.z - 6]], -1, 1, P), { tone: "mid" }));
    out.push(D([at([x, 2.5, BAR.z + 3])], { size: 0.45 }));
  }
  return out.join("");
}

/** The clock plunger's guide post, beside bit 0's wheel. */
function plungerGuide() {
  const { x, y, z } = PLUNGER;
  return S(k.cylinder(x, y, 5, 0, 3, P, 24), { tone: "mid" }) + S(k.cylinder(x, y, 3.4, 3, z - 3, P, 24), { tone: "mid", crease: "lo", inner: L(k.sideArc(x, y, 3.4, z - 9, P, 20), { tone: "faint" }) }) +
    D(B.circle(x, y, 4.2, 6, 3), { size: 0.4 });
}

// ── live parts ───────────────────────────────────────────────────────────────
export interface Pose { odo: Odo }

const ease = (f: number) => (f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2);
/** How far round a wheel is, in turns: half a turn per flip, eased while it turns. */
export const turnsOf = (o: Odo, i: number) => o.bits[i] * 0.5 + (o.turning === i ? 0.5 * ease(o.t) : 0);

function wheel(i: number, turns: number) {
  const x = wheelX(i), a = -2 * Math.PI * turns, turn = (ring: XZ[]) => turnXZ(ring, x, CZ, a);
  const lit = Math.sin(1.5 * Math.PI + a) > 0;                                                   // the bright half is up
  const half = turn(discXZ(x, CZ, R - 3, 20, Math.PI, 2 * Math.PI));                              // the bright half: down at 0 turns
  const pin = turn(discXZ(x + (R - 5) * Math.cos(1.25 * Math.PI), CZ + (R - 5) * Math.sin(1.25 * Math.PI), 1.6, 12));
  const notches = [0, Math.PI].map((t) => turn(rectXZ(x + (R + 0.6) * Math.cos(t), CZ + (R + 0.6) * Math.sin(t), 2.4, 2.4, 0.4)));
  return [
    S(prismXZ(discXZ(x, CZ, R, 40), Y0, Y1, P), { tone: "mid", crease: "lo" }),
    ...notches.map((n) => S(prismXZ(n, Y0 + 2, Y1 - 2, P), { tone: "lo" })),
    S(prismXZ(discXZ(x, CZ, R - 2.4, 36), Y1, Y1 + 0.6, P), { tone: "lo", crease: "none" }),
    S(prismXZ(half, Y1 + 0.6, Y1 + 1.2, P), { tone: "hi", crease: "lo", lit }),
    S(prismXZ(discXZ(x, CZ, 3.4, 18), Y1 + 0.6, Y1 + 2.6, P), { tone: "mid" }),
    S(prismXZ(pin, Y1 + 1.2, Y1 + 4, P), { tone: "mid" }),
    D([at([x, Y1 + 2.6, CZ])], { size: 0.5 }),
  ].join("");
}

/** The carry rocker between bit i and bit i + 1: it tips while bit i + 1's wheel is being kicked round. */
function rocker(i: number, o: Odo) {
  const cx = (wheelX(i) + wheelX(i + 1)) / 2, cz = CZ + R + 2, half = (PITCH - 16) / 2;
  const kick = o.turning === i + 1 ? Math.sin(Math.PI * o.t) : 0, a = ((-14 * Math.PI) / 180) * kick;
  const arm = turnXZ(rectXZ(cx, cz, 2 * half, 2.4, 1), cx, cz, a);
  const [e1] = turnXZ([[cx + half, cz]], cx, cz, a), [e2] = turnXZ([[cx - half, cz]], cx, cz, a);
  return S(k.slabOf({ x: cx - 2.5, y: -6, w: 5, d: 3, r: 0.6 }, CZ - R + 2, 2 * R, P, 2), { tone: "mid" }) +
    S(prismXZ(arm, -3, 3, P), { tone: kick > 0.05 ? "hi" : "mid", crease: "lo" }) +
    S(prismXZ(discXZ(e1[0], e1[1], 1.8, 12), -3.5, 3.5, P), { tone: "mid" }) + S(prismXZ(discXZ(e2[0], e2[1], 1.8, 12), -3.5, 3.5, P), { tone: "mid" }) +
    S(prismXZ(discXZ(cx, cz, 2.2, 14), -4, 4, P), { tone: "mid" }) + D([at([cx, 4, cz])], { size: 0.45 });
}

/** The clock plunger: pressed down while bit 0's wheel takes its half-turn, its arm resting on the wheel. */
function plunger(o: Odo) {
  const { x, y, z } = PLUNGER, press = o.turning === 0 ? 7 * Math.sin(Math.PI * o.t) : 0, top = z + 14 - press;
  const arm = { x: wheelX(0) + R - 4, y: y - 1.5, w: x - wheelX(0) - R + 4, d: 3, r: 0.8 };
  return S(k.cylinder(x, y, 1.8, z - 3, top - z + 3, P, 14), { tone: "mid", crease: "none" }) +
    S(k.slabOf(arm, top - 6, 2.5, P, 2), { tone: "mid" }) +
    S(k.cylinder(x, y, 5.5, top, 4, P, 28, 0.6), { tone: press > 0.3 ? "hi" : "mid", crease: "lo" }) +
    L(k.knurl(x, y, 5.5, top, top + 4, 28, P), { tone: "lo" });
}

/** Every layer, back to front; live ones are rebuilt each frame. */
export function layers(p: Pose): Layer[] {
  const o = p.odo;
  return [
    { id: "plate", svg: B.plate(PLATE, { strip: 120 }), live: false },
    { id: "frame", svg: frame(), live: false },
    ...[3, 2, 1, 0].map((i) => ({ id: `wheel${i}`, svg: wheel(i, turnsOf(o, i)), live: true })),
    { id: "guide", svg: plungerGuide(), live: false },
    { id: "rockers", svg: [2, 1, 0].map((i) => rocker(i, o)).join(""), live: true },
    { id: "plunger", svg: plunger(o), live: true },
    { id: "bar", svg: bar(), live: false },
  ];
}

export const LABEL = "A 4-bit ripple counter drawn as a binary odometer: four wheels in a row, most significant on the left, each reading 1 when its bright half is up. The clock plunger on the right turns bit 0's wheel half a turn; a wheel that rolls from 1 to 0 tips a carry rocker that turns the next, so a change walks along the row.";
