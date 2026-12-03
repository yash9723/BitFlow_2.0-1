/**
 * lib/figures/cam-rig.ts — Fig 16.1: the chapter's Moore "101" detector as an indexing turntable.
 *
 * The table stops at four quarter-turn positions, one per state; the sector under the feeler is the current state, and
 * the dots near its rim count the bits of the pattern matched so far (S0 none .. S101 three). Two rings of pins on the
 * table are the next-state table: the inner ring is read when the input is 0, the outer when it is 1, and a pin's height
 * says how many quarter turns the next clock turns the table on (no pin: it stays). The input lever slides the feeler's
 * finger between the rings. A lobe on the S101 sector's rim lifts the output flag, so the output depends on the state
 * alone (Moore). stepCam is the model; scripts/figures.check.ts checks it against MOORE_101.
 */
import * as k from "@/components/iso/iso-kit";
import { prismXZ, rectXZ, turnXZ, type XZ } from "@/components/iso/xz";
import { MOORE_101 } from "@/lib/academy/anim";
import { bench, type Layer } from "./bench";

export const WIDTH = 640, HEIGHT = 400;
const PLATE = { x: -58, y: -56, w: 136, d: 116, r: 8 };
const R = 40, HUB = 8, TZ = 20, RINGS = [20, 32], PIN_R = 2.6, STEP_H = 6;
const PIVOT = { x: 62, z: TZ + 30 }, ARM_END = 14, FINGER = 9;
const FLAG = { x: 36, y: -14 }, LOBE_H = 4;
const LEVER = { x: 64, y: 16, z: 8 };
const PLUNGER = { x: -34, y: 44 };
const QUARTER_S = 0.55;

// ── the model ────────────────────────────────────────────────────────────────
export const STATES = MOORE_101;
/** The input stream the tour (and manim/fsm.py) feeds it: three 101s, two of them overlapping. */
export const TOUR_STREAM = [1, 1, 0, 1, 0, 1, 1, 0, 0, 1, 0, 1];
/** How many quarter turns a clock turns the table on, from state s with input x: the pin's height in steps. */
export const offsetOf = (s: number, x: number) => (STATES[s].next[x] - s + 4) % 4;
export interface Cam {
  state: number; input: number;
  /** The table's angle in quarter turns (the state under the feeler when it rests). */
  phi: number;
  /** The angle it is turning to, and the state it will stop at; -1 at rest. */
  target: number; next: number;
}
export const restCam = (state: number, input = 0): Cam => ({ state, input, phi: state, target: -1, next: -1 });
/** A clock edge: the feeler reads the pin under it and the table starts turning (a clock while turning is ignored). */
export function clockCam(c: Cam): Cam {
  if (c.target >= 0) return c;
  const n = offsetOf(c.state, c.input);
  return { ...c, target: c.phi + n, next: STATES[c.state].next[c.input] };
}
/** Advance by dt seconds: the table turns at one quarter per QUARTER_S and stops on the next state. */
export function stepCam(c: Cam, dt: number): Cam {
  if (c.target < 0) return c;
  const phi = Math.min(c.target, c.phi + dt / QUARTER_S);
  if (phi >= c.target - 1e-9) return { ...c, state: c.next, phi: c.next, target: -1, next: -1 };
  return { ...c, phi };
}
export const outOf = (c: Cam) => STATES[c.state].out;

export const P = k.fitProjection(
  [...k.boxCorners(PLATE, -17, 0), [PIVOT.x, 0, PIVOT.z + 8], [FLAG.x, FLAG.y, TZ + 44], [-R, 0, TZ + 3 * STEP_H], [0, -R, TZ + 3 * STEP_H]],
  WIDTH, HEIGHT, { pad: 20, azimuth: 52, elevation: 34 },
);
const B = bench(P);
const { at, S, L, D } = B;
const disc = (cx: number, cz: number, r: number, n = 18): XZ[] => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * Math.PI * 2), cz + r * Math.sin((i / n) * Math.PI * 2)]);
/** Where sector k's centre sits, in radians, with the table at phi: the feeler reads at angle 0 (+x). */
const sectorAngle = (k0: number, phi: number) => ((k0 - phi) * Math.PI) / 2;
const polar = (r: number, a: number): [number, number] => [r * Math.cos(a), r * Math.sin(a)];
const circlePath = (r: number, z: number, n = 64) => `M${Array.from({ length: n }, (_, i) => at([...polar(r, (i / n) * Math.PI * 2), z]).join(",")).join("L")}Z`;

// ── static parts ─────────────────────────────────────────────────────────────
/** The bearing housing under the table, and the detent pawl behind it. */
function housing() {
  return S(k.cylinder(0, 0, 22, 0, 3, P, 48, 0.6), { tone: "lo" }) +
    S(k.cylinder(0, 0, 18, 3, TZ - 6 - 3, P, 48), { tone: "mid", crease: "lo", inner: L(k.sideArc(0, 0, 18, 8, P, 40), { tone: "faint" }) }) +
    D(B.circle(0, 0, 20.5, 8, 3), { size: 0.45 }) +
    S(k.slabOf({ x: -R - 10, y: -4, w: 8, d: 8, r: 1 }, 0, TZ - 2, P, 3), { tone: "mid" }) +
    S(k.slabOf({ x: -R - 4, y: -2, w: 6, d: 4, r: 0.6 }, TZ - 5, 3, P, 2), { tone: "mid" });
}

/** The feeler's post beside the reading station. */
function post() {
  const { x, z } = PIVOT, col = { x: x - 2.5, y: -4, w: 5, d: 8, r: 0.6 };
  return S(k.slabOf({ x: x - 6, y: -7, w: 12, d: 14, r: 1.5 }, 0, 3, P, 3, 0.4), { tone: "mid" }) +
    S(k.slabOf(col, 3, z - 3, P, 2, 0.3), { tone: "mid", inner: L(k.sideSeam(col, z - 10, P, 2), { tone: "faint" }) }) +
    D([at([x - 4.5, -5.5, 3]), at([x + 4.5, 5.5, 3])], { size: 0.45 });
}
const pivotPin = () => S(prismXZ(disc(PIVOT.x, PIVOT.z, 2.2, 14), -5, 5, P), { tone: "mid", crease: "lo" }) + D([at([PIVOT.x, 5, PIVOT.z])], { size: 0.5 });

/** The output flag's guide post, beside the table at the reading station. */
function flagGuide() {
  const { x, y } = FLAG, gx = x + 9;
  return S(k.slabOf({ x: gx - 2, y: y - 2, w: 4, d: 4, r: 0.5 }, 0, TZ + 16, P, 2), { tone: "mid" }) +
    S(k.slabOf({ x: x - 1, y: y - 2, w: gx - x + 1, d: 4, r: 0.5 }, TZ + 14, 2, P, 2), { tone: "mid" }) +
    L(k.ring(x, y, 1.6, TZ + 16, P, 14), { tone: "mid" });
}

function plungerGuide() {
  const { x, y } = PLUNGER;
  return S(k.cylinder(x, y, 5, 0, 3, P, 24), { tone: "mid" }) + S(k.cylinder(x, y, 3.4, 3, 12, P, 24), { tone: "mid", crease: "lo" }) + D(B.circle(x, y, 4.2, 6, 3), { size: 0.4 });
}

// ── live parts ───────────────────────────────────────────────────────────────
export interface Pose { cam: Cam; finger: number; lift: number; lever: number; press: number }

/** The table: the disc, its two ring grooves, the sector lines, the match-count dots and the output lobe. */
function table(phi: number) {
  const top = TZ, lines: string[] = [], dots: k.Flat[] = [];
  for (let s = 0; s < 4; s++) {
    const a = sectorAngle(s + 0.5, phi);
    lines.push(`M${at([...polar(HUB, a), top]).join(",")}L${at([...polar(R - 0.4, a), top]).join(",")}`);
    const c = sectorAngle(s, phi);
    for (let i = 0; i < s; i++) dots.push(at([...polar(R - 9, c + (i - (s - 1) / 2) * 0.16), top]));
  }
  const lobe = sectorAngle(3, phi), arc = Array.from({ length: 9 }, (_, i) => lobe - 0.6 + (1.2 * i) / 8);
  const lobeRing: [number, number][] = [...arc.map((a) => polar(R - 0.5, a)), ...[...arc].reverse().map((a) => polar(R - 5, a))];
  return S(k.cylinder(0, 0, R, TZ - 6, 6, P, 72, 0.6), { tone: "mid", crease: "lo", inner: L(k.sideArc(0, 0, R, TZ - 3, P, 60), { tone: "faint" }) }) +
    L(circlePath(RINGS[0], top) + circlePath(RINGS[1], top), { tone: "faint" }) +
    L(circlePath(HUB, top, 28), { tone: "lo" }) + L(lines.join(""), { tone: "lo" }) +
    D(dots, { size: 0.9 }) + S(k.cylinder(0, 0, HUB - 2, top, 3, P, 28), { tone: "mid" }) +
    S(k.extrude(lobeRing, top, LOBE_H, P, {}), { tone: "hi", crease: "lo", lit: true });
}

/** The pins: one per sector per ring, as tall as the quarter turns it calls for. Sorted back to front. */
function pins(phi: number) {
  const all: { x: number; y: number; h: number }[] = [];
  for (let s = 0; s < 4; s++) for (const x of [0, 1]) {
    const [px, py] = polar(RINGS[x], sectorAngle(s, phi));
    all.push({ x: px, y: py, h: offsetOf(s, x) * STEP_H });
  }
  all.sort((a, b) => k.depthOf([a.x, a.y, 0], P) - k.depthOf([b.x, b.y, 0], P));
  return all.map(({ x, y, h }) => h > 0
    ? S(k.cylinder(x, y, PIN_R, TZ, h, P, 20), { tone: "mid", crease: "lo" }) + L(k.ring(x, y, PIN_R - 1, TZ + h, P, 14), { tone: "lo" })
    : L(k.ring(x, y, PIN_R, TZ, P, 16), { tone: "lo" })).join("");
}

/** How high the finger's foot rests: on the pin under it, or lifted clear while the table turns. */
const footZ = (c: Cam, finger: number, lift: number) => {
  const h = offsetOf(c.state, finger < 0.5 ? 0 : 1) * STEP_H;
  return TZ + h + 0.6 + lift * (3 * STEP_H + 4 - h);
};

/** The feeler arm on its pivot, the finger hanging from it over a ring, and its counterweight. */
function arm(c: Cam, finger: number, lift: number) {
  const fx = RINGS[0] + (RINGS[1] - RINGS[0]) * finger, foot = footZ(c, finger, lift);
  const a = Math.atan2(PIVOT.z - (foot + FINGER), PIVOT.x - fx);
  const len = PIVOT.x - ARM_END, body = turnXZ(rectXZ(PIVOT.x - len / 2 + 4, PIVOT.z, len + 8, 3, 1), PIVOT.x, PIVOT.z, a);
  const [hang] = turnXZ([[fx, PIVOT.z]], PIVOT.x, PIVOT.z, a);
  const weight = turnXZ(rectXZ(PIVOT.x + 8, PIVOT.z, 7, 6, 1.2), PIVOT.x, PIVOT.z, a);
  return S(prismXZ(body, -1.5, 1.5, P), { tone: "mid", crease: "lo" }) +
    S(prismXZ(weight, -3, 3, P), { tone: "mid" }) +
    S(prismXZ(rectXZ(fx, (hang[1] + foot) / 2, 2.4, hang[1] - foot, 0.6), -1.8, 1.8, P), { tone: "mid" }) +
    S(prismXZ(disc(fx, foot + 1.4, 1.6, 12), -2.2, 2.2, P), { tone: lift < 0.05 ? "hi" : "mid", crease: "lo" });
}

/** True when the S101 sector's lobe sits under the flag's rod (only ever at rest in S101: the rod is held clear while turning). */
export function lobeUnderFlag(phi: number) {
  const a = Math.atan2(FLAG.y, FLAG.x), lobe = sectorAngle(3, phi);
  return Math.abs(Math.atan2(Math.sin(a - lobe), Math.cos(a - lobe))) < 0.6;
}
/** The output flag: a rod on the rim, raised by the lobe. While the table turns, the lift bar holds it clear at the
 *  output it had, so passing over the lobe on the way to another state never flicks it (a Moore output). */
function flag(c: Cam, lift: number) {
  const { x, y } = FLAG, on = outOf(c) === 1, z = TZ + (on ? LOBE_H : 0) + lift * (on ? 1 : LOBE_H + 1), top = z + 26;
  return S(k.cylinder(x, y, 1, z, top - z, P, 12), { tone: "mid", crease: "none" }) +
    S(k.slabOf({ x: x + 1, y: y - 0.8, w: 10, d: 1.6, r: 0.4 }, top - 7, 7, P, 2), { tone: on ? "hi" : "lo", crease: on ? "lo" : "faint", lit: on });
}

/** The input lever: tipped toward the table for 0, away for 1. */
function lever(f: number) {
  const { x, y, z } = LEVER, a = (-25 + 50 * f) * (Math.PI / 180);
  const stick = turnXZ(rectXZ(x, z + 9, 2.4, 18, 1), x, z, a), [tip] = turnXZ([[x, z + 18]], x, z, a);
  return S(k.slabOf({ x: x - 6, y: y - 5, w: 12, d: 10, r: 1.5 }, 0, z - 2, P, 3, 0.4), { tone: "mid" }) +
    S(prismXZ(stick, y - 1.2, y + 1.2, P), { tone: "mid" }) +
    S(prismXZ(disc(tip[0], tip[1], 2.8, 16), y - 2.8, y + 2.8, P), { tone: f > 0.5 ? "hi" : "lo", crease: "lo" }) +
    S(prismXZ(disc(x, z, 2, 14), y - 5, y + 5, P), { tone: "mid" });
}

function plunger(press: number) {
  const { x, y } = PLUNGER, top = 22 - 6 * press;
  return S(k.cylinder(x, y, 1.8, 15, top - 15, P, 14), { tone: "mid", crease: "none" }) +
    S(k.cylinder(x, y, 5.5, top, 4, P, 28), { tone: press > 0.3 ? "hi" : "mid", crease: "lo" }) +
    L(k.knurl(x, y, 5.5, top, top + 4, 28, P, 0.1), { tone: "lo" });
}

/** Every layer, back to front; live ones are rebuilt each frame. */
export function layers(p: Pose): Layer[] {
  const { cam, finger, lift } = p;
  return [
    { id: "plate", svg: B.plate(PLATE, { ruler: false }), live: false },
    { id: "housing", svg: housing(), live: false },
    { id: "table", svg: table(cam.phi), live: true },
    { id: "pins", svg: pins(cam.phi), live: true },
    { id: "flag", svg: flag(cam, lift), live: true },
    { id: "guide", svg: flagGuide(), live: false },
    { id: "post", svg: post(), live: false },
    { id: "arm", svg: arm(cam, finger, lift), live: true },
    { id: "pivot", svg: pivotPin(), live: false },
    { id: "lever", svg: lever(p.lever), live: true },
    { id: "pguide", svg: plungerGuide(), live: false },
    { id: "plunger", svg: plunger(p.press), live: true },
  ];
}

export const LABEL = "The Moore 101 detector drawn as an indexing turntable. Its four stopping positions are the states; two rings of pins are the next-state table, read by a feeler whose finger the input lever moves between the rings, and each pin's height is how many quarter turns the next clock turns the table. A lobe on the S101 sector raises the output flag.";
