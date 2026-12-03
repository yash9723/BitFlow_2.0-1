/**
 * lib/figures/shift-rig.ts — Fig 14.1: a 4-bit shift register as a bead escapement.
 *
 * Four pockets in a channel are the four flip-flops; each holds a puck, bright for 1 and dark for 0. Turning the clock
 * crank once lifts the comb under the channel, and every puck hops one pocket to the right at the same moment: the one
 * waiting under the hopper (the serial input) drops into the first pocket, and the last one rolls off the end into the
 * tray (the serial output), where the last few stack up. The flags behind the pockets are the parallel outputs; they
 * change only when a turn completes, as flip-flop outputs change only at the edge. The logic is shiftStep in
 * lib/academy/anim.ts, shifting right.
 */
import * as k from "@/components/iso/iso-kit";
import { prismXZ, rectXZ, turnXZ, type XZ } from "@/components/iso/xz";
import { bench, type Layer } from "./bench";

export const WIDTH = 640, HEIGHT = 380;
export const N = 4;
const PLATE = { x: -118, y: -46, w: 236, d: 92, r: 8 };
const PITCH = 30, X0 = -45;                                       // pockets at −45, −15, 15, 45
export const pocketX = (i: number) => X0 + i * PITCH;              // −1 is under the hopper, N is off the end
const BASE = { x: -92, y: -10, w: 184, d: 20, r: 3 }, FLOOR = 10, WALL = 6;
const PUCK_R = 6.2, PUCK_H = 4, HOP = 10;
const HOPPER = { x: pocketX(-1), y: 0 };
const TRAY = { x: 96, y: -11, w: 18, d: 22, r: 3 }, TRAY_Z = 3;
const FLAG_Y = -30;
const CRANK = { x: -100, z: 22, r: 11, y: 30 };
const COMB_Y = [-17, -13] as const;
const discXZ = (cx: number, cz: number, r: number, n = 20): XZ[] => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * Math.PI * 2), cz + r * Math.sin((i / n) * Math.PI * 2)]);

export const P = k.fitProjection(
  [...k.boxCorners(PLATE, -17, 0), [HOPPER.x, HOPPER.y, 50], [pocketX(0), FLAG_Y, 40], [pocketX(N - 1), FLAG_Y, 40], [CRANK.x, CRANK.y + 10, CRANK.z + CRANK.r + 4]],
  WIDTH, HEIGHT, { pad: 20, azimuth: 60 },
);
const B = bench(P);
const { at, S, L, D } = B;

// ── static parts ─────────────────────────────────────────────────────────────
/** The parallel-output masts behind the pockets (the flags themselves are live). */
function masts() {
  const out: string[] = [S(k.slabOf({ x: pocketX(0) - 12, y: FLAG_Y - 4, w: pocketX(N - 1) - pocketX(0) + 24, d: 8, r: 2 }, 0, 3, P, 3, 0.4), { tone: "mid" })];
  for (let i = 0; i < N; i++) {
    const x = pocketX(i);
    out.push(S(k.cylinder(x, FLAG_Y, 1.5, 3, 34, P, 14), { tone: "mid", crease: "none" }), S(k.cylinder(x, FLAG_Y, 2.6, 37, 2, P, 16), { tone: "mid" }));
  }
  out.push(D(Array.from({ length: N + 1 }, (_, i) => at([pocketX(0) - 15 + i * PITCH, FLAG_Y, 3])), { size: 0.45 }));
  return out.join("");
}

function channelBase() {
  const out = [S(k.slabOf(BASE, 0, FLOOR, P, 4, 0.6), { tone: "mid", inner: L(k.sideSeam(BASE, 5, P, 4), { tone: "faint" }) })];
  for (let i = 0; i < N; i++) {
    const x = pocketX(i);
    out.push(L(k.ring(x, 0, PUCK_R + 1.2, FLOOR, P, 28), { tone: "lo" }) + L(k.ring(x, 0, 2, FLOOR, P, 12), { tone: "faint" }));
  }
  // engraved pitch marks between pockets
  out.push(L(Array.from({ length: N + 1 }, (_, i) => k.lineOnTop([pocketX(i) - 15, -7], [pocketX(i) - 15, 7], FLOOR, P)).join(""), { tone: "faint", free: true }));
  return out.join("");
}
const wall = (y0: number) => S(k.slabOf({ x: BASE.x, y: y0, w: BASE.w, d: 3, r: 1 }, FLOOR, WALL, P, 3, 0.3), { tone: "mid" }) +
  D(Array.from({ length: 7 }, (_, i) => at([BASE.x + 8 + i * 28, y0 + 1.5, FLOOR + WALL])), { size: 0.4 });

function hopper() {
  const { x, y } = HOPPER, post = { x: x - 3, y: -26 };
  return [
    S(k.cylinder(post.x, post.y, 4, 0, 3, P, 20), { tone: "mid" }),
    S(k.cylinder(post.x, post.y, 2, 3, 40, P, 16), { tone: "mid", crease: "none" }),
    S(k.slabOf({ x: x - 3, y: post.y, w: 3, d: -post.y - 8, r: 1 }, 40, 3, P, 3), { tone: "mid" }),
    S(k.cylinder(x, y, 4.2, FLOOR + PUCK_H + 4, 12, P, 24), { tone: "mid" }),
    B.drum(x, y, 10, 30, 46, { seams: [38] }),
  ].join("");
}

function tray() {
  return S(k.slabOf(TRAY, 0, TRAY_Z, P, 4, 0.4), { tone: "mid" }) + L(k.planOutline(k.insetPlan(TRAY, 2), TRAY_Z, P, 4), { tone: "lo" }) +
    S(k.slabOf({ x: BASE.x + BASE.w, y: -6, w: TRAY.x - BASE.x - BASE.w + 4, d: 12, r: 1 }, 2, 3, P, 3), { tone: "lo" });
}
const trayBack = () => S(k.slabOf({ x: TRAY.x, y: TRAY.y, w: TRAY.w, d: 3, r: 1 }, TRAY_Z, 18, P, 3), { tone: "mid" }) + D([at([TRAY.x + 3, TRAY.y + 1.5, TRAY_Z + 18]), at([TRAY.x + TRAY.w - 3, TRAY.y + 1.5, TRAY_Z + 18])], { size: 0.4 });

/** The crank's bearing block and the shaft back to the cam under the comb. */
function crankFrame() {
  const { x, z, y } = CRANK, block = { x: x - 5, y: y - 12, w: 10, d: 8, r: 1.5 };
  return S(k.slabOf(block, 0, z + 4, P, 3, 0.4), { tone: "mid", inner: L(k.sideSeam(block, z - 6, P, 3), { tone: "faint" }) }) +
    S(prismXZ(discXZ(x, z, 1.6, 12), COMB_Y[0] - 4, y - 4, P), { tone: "mid", crease: "none" }) +
    S(k.slabOf({ x: x - 4, y: COMB_Y[0] - 8, w: 8, d: 6, r: 1.5 }, 0, z + 4, P, 3, 0.4), { tone: "mid" });
}

// ── live parts ───────────────────────────────────────────────────────────────
export interface Pose {
  /** What each pocket holds, left to right (the register's Q0..Q3). */
  bits: number[];
  /** The bit waiting under the hopper. */
  input: number;
  /** How far through one turn of the crank, 0 to 1 (0: at rest). */
  turn: number;
  /** The tray, most recent last (at most four shown). */
  out: number[];
}
export const lift = (turn: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, turn)));

function puck(x: number, z: number, bit: number) {
  const on = bit === 1;
  return S(k.cylinder(x, 0, PUCK_R, z, PUCK_H, P, 28, 0.5), { tone: on ? "hi" : "lo", crease: on ? "lo" : "faint", lit: on }) +
    L(k.ring(x, 0, PUCK_R - 2, z + PUCK_H, P, 20), { tone: on ? "mid" : "faint" });
}

/** Every puck in the channel, mid-hop at `turn`: pocket i heads for i + 1, the waiting one drops in, the last leaves. */
function pucks(p: Pose) {
  const f = Math.min(1, Math.max(0, p.turn)), hop = HOP * lift(f);
  const items: { x: number; z: number; bit: number }[] = [];
  [p.input, ...p.bits.slice(0, N - 1)].forEach((bit, j) => {
    const from = pocketX(j - 1), to = pocketX(j);
    items.push({ x: from + (to - from) * f, z: FLOOR + hop, bit });
  });
  // the last puck rolls off the end and drops into the tray as the turn completes; at rest it sits in its pocket
  const last = p.bits[N - 1], end = TRAY.x + TRAY.w / 2, x = pocketX(N - 1) + (end - pocketX(N - 1)) * f;
  const top = TRAY_Z + Math.min(p.out.length, 3) * PUCK_H;
  items.push({ x, z: f < 0.6 ? FLOOR + hop : FLOOR + hop - (FLOOR + hop - top) * ((f - 0.6) / 0.4), bit: last });
  return items.sort((a, b) => k.depthOf([a.x, 0, 0], P) - k.depthOf([b.x, 0, 0], P)).map((q) => puck(q.x, q.z, q.bit)).join("");
}

const stack = (out: number[]) => out.slice(-4).map((bit, i) => puck(TRAY.x + TRAY.w / 2, TRAY_Z + i * PUCK_H, bit)).join("");

function comb(turn: number) {
  const z = 3 + 5 * lift(turn);
  const bar = { x: BASE.x - 6, y: COMB_Y[0], w: BASE.w + 4, d: COMB_Y[1] - COMB_Y[0], r: 1 };
  const out = [S(k.slabOf(bar, z, 4, P, 3, 0.3), { tone: "mid" })];
  for (let i = -1; i < N; i++) out.push(S(k.slabOf({ x: pocketX(i) + 9, y: COMB_Y[1] - 1, w: 6, d: 3, r: 0.8 }, z + 4, FLOOR + WALL - 2 - z, P, 2), { tone: "mid" }));
  return out.join("");
}

function flags(bits: number[]) {
  return bits.map((bit, i) => {
    const x = pocketX(i), z = bit ? 28 : 14;
    return S(k.slabOf({ x: x + 1.5, y: FLAG_Y - 1, w: 10, d: 2, r: 0.6 }, z, 7, P, 2), { tone: bit ? "hi" : "lo", crease: bit ? "lo" : "faint", lit: bit === 1 });
  }).join("");
}

function crank(turn: number, input: number) {
  const { x, z, y, r } = CRANK, a = -Math.PI / 2 + 2 * Math.PI * turn;
  const turnR = (ring: XZ[]) => turnXZ(ring, x, z, a);
  const [handle] = turnR([[x + r - 2.5, z]]);
  return [
    S(prismXZ(discXZ(x, z, r, 32), y - 4, y - 1, P), { tone: "mid" }),
    L(k.sideRing([x, y - 1, z], r - 2.4, "y", P, 32), { tone: "lo" }),
    S(prismXZ(turnR(rectXZ(x + (r - 2.5) / 2, z, r - 1, 4, 1.6)), y - 1, y + 1, P), { tone: "mid" }),
    S(prismXZ(discXZ(handle[0], handle[1], 2.4, 14), y + 1, y + 7, P), { tone: input ? "hi" : "mid", crease: "lo" }),
    D([at([x, y + 1, z])], { size: 0.6 }),
  ].join("");
}

/** Every layer, back to front; live ones are rebuilt each frame. */
export function layers(p: Pose): Layer[] {
  return [
    { id: "plate", svg: B.plate(PLATE, { strip: 100 }), live: false },
    { id: "masts", svg: masts(), live: false },
    { id: "flags", svg: flags(p.bits), live: true },
    { id: "frame", svg: crankFrame(), live: false },
    { id: "comb", svg: comb(p.turn), live: true },
    { id: "base", svg: channelBase(), live: false },
    { id: "backwall", svg: wall(BASE.y - 2), live: false },
    { id: "pucks", svg: pucks(p), live: true },
    { id: "hopper", svg: hopper(), live: false },
    { id: "frontwall", svg: wall(BASE.y + BASE.d - 1), live: false },
    { id: "tray", svg: tray(), live: false },
    { id: "trayback", svg: trayBack(), live: false },
    { id: "stack", svg: stack(p.out), live: true },
    { id: "crank", svg: crank(p.turn, p.input), live: true },
  ];
}

export const LABEL = "A 4-bit shift register drawn as a bead escapement: four pockets in a channel hold a puck each, bright for 1 and dark for 0. One turn of the clock crank lifts a comb and every puck hops one pocket right together; a new one drops in from the hopper and the last falls into the tray. Flags behind the pockets show the four outputs.";
