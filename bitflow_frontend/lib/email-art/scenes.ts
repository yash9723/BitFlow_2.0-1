/**
 * lib/email-art/scenes.ts — the email header art: a routed die seen from above (seal ring, IO pads, standard-cell
 * rows, power straps), with one scene per email placed in its core as macros joined by nets. Signals pulse
 * along the nets and light what they reach.
 *
 * Frame 0 and the last frame are the complete, still picture (Outlook shows only the first frame, and a GIF
 * that stops rests on its last). Motion is a pure function of t in [0, 1]: same data, same frames.
 *
 * Geometry is in die pixels; the GIF doubles it. The die's edge (seal ring + pad ring) is EDGE wide with a pad
 * every PITCH, so the email's side tiles and bottom strip (edgeTile, bottomStrip) continue it exactly.
 */
import { Rng } from "@/lib/pixelfx/core/math";
import { decodeAvatar, defaultAvatar, type Avatar } from "@/lib/avatar";
import { I, Raster, seg7, text, textWidth } from "./raster";

export const W = 300, H = 120, EDGE = 12, PITCH = 12;
export const FRAMES = 48;           // the still frame, then FRAMES - 1 moving ones, then the still frame again
export const FRAME_MS = 50;
export const HOLD_MS = 1800;        // how long the still picture shows before each pass

export type SceneKind = "verify" | "welcome" | "digest" | "streak" | "notify";
export const SCENES: SceneKind[] = ["verify", "welcome", "digest", "streak", "notify"];
export const isScene = (k: unknown): k is SceneKind => typeof k === "string" && (SCENES as string[]).includes(k);

/** What a picture needs, nothing more: no ids or names (the mail provider's image proxy sees the URL). */
export interface ArtData {
  a?: string;                         // avatar string (lib/avatar)
  n?: number;                         // streak days, or notification count
  u?: number; p?: number; c?: number; // digest: updates, new problems, contests
  w?: string;                         // week label, e.g. "WK49"
  e?: string[];                       // notify: event kinds, newest first
  d?: ("on" | "off" | "due")[];       // streak: day cells, oldest first
}

export const EVENT_LABEL: Record<string, string> = { follow: "FOLLOW", star: "STAR", fork: "FORK", comment: "COMMENT", reply: "REPLY", mention: "MENTION" };
const clampInt = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);

/** Keeps only fields of the right type and size; the art route draws whatever this returns. */
export function cleanData(x: unknown): ArtData {
  const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  const out: ArtData = {};
  if (typeof o.a === "string" && o.a.length <= 120 && decodeAvatar(o.a)) out.a = o.a;
  for (const k of ["n", "u", "p", "c"] as const) if (o[k] !== undefined) out[k] = clampInt(o[k], 999);
  if (typeof o.w === "string" && /^[A-Z0-9 ]{1,8}$/.test(o.w)) out.w = o.w;
  if (Array.isArray(o.e)) out.e = o.e.filter((k): k is string => typeof k === "string" && k in EVENT_LABEL).slice(0, 6);
  if (Array.isArray(o.d)) out.d = o.d.filter((k): k is "on" | "off" | "due" => k === "on" || k === "off" || k === "due").slice(0, 7);
  return out;
}

// ── the die ─────────────────────────────────────────────────────────────────────────────────────────────

/** One pad of the IO ring: metal square with its passivation opening. */
function pad(r: Raster, x: number, y: number, lit = false) {
  r.rect(x, y, 6, 6, I.pad);
  r.rect(x + 1, y + 1, 4, 4, lit ? I.phos : I.surface);
}

/** A side edge column from y0, h tall: seal ring (2 lines), pads every PITCH, IO-ring boundary. */
function edgeColumn(r: Raster, x0: number, y0: number, h: number, right: boolean) {
  const X = (dx: number) => (right ? x0 + EDGE - 1 - dx : x0 + dx);
  for (let y = y0; y < y0 + h; y++) { r.set(X(1), y, I.muted); r.set(X(2), y, I.rim); r.set(X(11), y, I.rim); }
  for (let y = y0 + 3; y + 6 <= y0 + h; y += PITCH) pad(r, right ? x0 + 2 : x0 + 4, y);
}

/** Seal ring across the top (or bottom) of r with 45° chamfered corners, plus the corner alignment marks. */
function sealEnd(r: Raster, top: boolean) {
  const Y = (y: number) => (top ? y : r.h - 1 - y);
  r.rect(10, Y(1), W - 20, 1, I.muted); r.rect(11, Y(2), W - 22, 1, I.rim);
  for (let k = 0; k < 10; k++) {
    r.set(1 + k, Y(10 - k), I.muted); r.set(W - 2 - k, Y(10 - k), I.muted);
    r.set(2 + k, Y(11 - k), I.rim); r.set(W - 3 - k, Y(11 - k), I.rim);
  }
  r.set(1, Y(11), I.muted); r.set(W - 2, Y(11), I.muted);
  for (const cx of [7, W - 8]) { r.rect(cx - 2, Y(7), 5, 1, I.dim); r.rect(cx, Math.min(Y(5), Y(9)), 1, 5, I.dim); }
}

/** Standard-cell rows, power straps and a little local routing over a core rectangle. */
function core(r: Raster, x0: number, y0: number, x1: number, y1: number, seed: number) {
  const rnd = new Rng(seed), R = () => rnd.next();
  r.rect(x0, y0, x1 - x0, y1 - y0, I.pit);
  for (let y = y0 + 1; y < y1; y += 9) {
    r.rect(x0, y, x1 - x0, 1, I.surface);                                    // VDD/VSS rail between rows
    let x = x0 + 1 + Math.floor(R() * 5);
    while (x < x1 - 3) {
      const w = Math.min(3 + Math.floor(R() * 9), x1 - 1 - x);
      if (R() < 0.82) {
        r.rect(x, y + 2, w, 6, I.cell);
        r.rect(x + w - 1, y + 2, 1, 6, I.edge);
        if (w > 4 && R() < 0.5) r.set(x + 1 + Math.floor(R() * (w - 3)), y + 4 + Math.floor(R() * 2), I.m1);
      }
      if (R() < 0.12) r.rect(x, y + 5, 4 + Math.floor(R() * 9), 1, I.m1);    // metal-1 jog
      x += w + (R() < 0.2 ? 2 : 0);
    }
  }
  for (let x = x0 + 18; x < x1 - 2; x += 46) r.rect(x, y0, 2, y1 - y0, I.shaft);   // metal-4 power straps
  for (let i = 0; i < 26; i++) {                                                // a few metal-2 verticals
    const x = x0 + 2 + Math.floor(R() * (x1 - x0 - 4)), y = y0 + 2 + Math.floor(R() * (y1 - y0 - 20));
    r.rect(x, y, 1, 6 + Math.floor(R() * 12), I.m1);
  }
}

const topPads = () => { const xs: number[] = []; for (let x = EDGE + 3; x + 6 <= W - EDGE - 3; x += PITCH) xs.push(x); return xs; };

/** The die behind every scene: seal ring and pads on three sides (it carries on down the email), and the core. */
function die(seed: number, mark: string): Raster {
  const r = new Raster(W, H, I.void);
  core(r, EDGE, EDGE, W - EDGE, H, seed);
  edgeColumn(r, 0, EDGE, H - EDGE, false);
  edgeColumn(r, W - EDGE, EDGE, H - EDGE, true);
  sealEnd(r, true);
  r.rect(EDGE - 1, EDGE - 1, W - 2 * EDGE + 2, 1, I.rim);
  for (const x of topPads()) pad(r, x, 4);
  // die marking: the logo's three stripes and an etched name, top left of the core
  const mx = EDGE + 4, my = EDGE + 3;
  r.rect(mx - 2, my - 2, textWidth(mark, "mini") + 18, 10, I.pit);
  for (let k = 0; k < 3; k++) for (let i = 0; i < 9; i++) r.set(mx + i, my - 1 + k * 3 + ((i >> 1) & 1), k === 1 ? I.phos : I.phosDim);
  text(r, mx + 12, my, mark, I.pad, "mini");
  return r;
}

/** One pad of the top row lights at a time, running along it once per pass. */
function scanPad(r: Raster, t: number) {
  const xs = topPads();
  if (t > 0 && t < 0.9) pad(r, xs[Math.min(xs.length - 1, Math.floor((t / 0.9) * xs.length))], 4, true);
}

// ── parts ────────────────────────────────────────────────────────────────────────────────────────────

type Pt = [number, number];
interface Net { path: Pt[]; t0: number; t1: number }
interface Flash { t: number; draw: (r: Raster) => void }

/** A hard macro: keep-out halo, body, outline with clipped corners, instance name above it. */
function macro(r: Raster, x: number, y: number, w: number, h: number, name?: string, outline: number = I.muted) {
  r.rect(x - 3, y - (name ? 10 : 3), w + 6, h + (name ? 13 : 6), I.pit);
  r.rect(x, y, w, h, I.shaft);
  r.frame(x, y, w, h, outline);
  for (const [cx, cy] of [[x, y], [x + w - 1, y], [x, y + h - 1], [x + w - 1, y + h - 1]]) r.set(cx, cy, I.pit);
  if (name) text(r, x, y - 7, name, I.dim, "mini");
}

/** A routed net in metal 2: vias at the bends, pins at both ends. */
function wire(r: Raster, path: Pt[], c: number = I.m2) {
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1], [bx, by] = path[i];
    r.rect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax) + 1, Math.abs(by - ay) + 1, c);
  }
  for (let i = 1; i < path.length - 1; i++) r.rect(path[i][0] - 1, path[i][1] - 1, 2, 2, I.via);
  for (const p of [path[0], path[path.length - 1]]) r.rect(p[0] - 1, p[1] - 1, 2, 2, I.phosDim);
}

const pathLength = (path: Pt[]) => path.slice(1).reduce((L, p, i) => L + Math.abs(p[0] - path[i][0]) + Math.abs(p[1] - path[i][1]), 0);
function pointAt(path: Pt[], s: number): Pt {
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1], [bx, by] = path[i];
    const seg = Math.abs(bx - ax) + Math.abs(by - ay);
    if (s <= seg) return [ax + Math.sign(bx - ax) * s, ay + Math.sign(by - ay) * s];
    s -= seg;
  }
  return path[path.length - 1];
}
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
/** Colour of the wire `back` pixels behind the signal's head: hot, then cooling to a charged trace. */
const behind = (back: number) => (back < 2 ? I.glow : back < 6 ? I.phos : back < 14 ? I.phosDim : I.tail);

/**
 * A signal on a net: a bright head with a halo, the wire behind it charged and cooling, fast off the driver and
 * settling at the far pin. After it lands the whole net glows, then cools back to bare metal.
 */
function pulse(r: Raster, net: Net, t: number) {
  const L = pathLength(net.path);
  if (t > net.t0 && t < net.t1) {
    const head = easeOut((t - net.t0) / (net.t1 - net.t0)) * L;
    for (let s = 0; s <= head; s++) { const [x, y] = pointAt(net.path, s); r.set(x, y, behind(head - s)); }
    const [hx, hy] = pointAt(net.path, head);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) r.set(hx + dx, hy + dy, I.phos);
    r.set(hx, hy, I.glow);
  } else if (t >= net.t1 && t < net.t1 + 0.1) {
    const c = t < net.t1 + 0.05 ? I.phosDim : I.tail;
    for (let s = 0; s <= L; s++) { const [x, y] = pointAt(net.path, s); r.set(x, y, c); }
  }
}

/** The person's pixel avatar as a macro. Its 4 colours take palette slots 25-28 (see raster.PALETTE). */
function avatarMacro(r: Raster, x: number, y: number, a: Avatar, name: string) {
  macro(r, x, y, 40, 40, name, I.phosDim);
  a.cells.forEach((c, i) => r.rect(x + 2 + (i % 12) * 3, y + 2 + Math.floor(i / 12) * 3, 3, 3, I.av + c));
}

/** A number on 7-segment digits, right-aligned in `places` digits; returns the drawn width. */
function digits(r: Raster, x: number, y: number, n: number, places: number, w: number, h: number, t: number, on: number = I.phos) {
  const s = String(n).padStart(places, " ");
  for (let i = 0; i < s.length; i++) seg7(r, x + i * (w + 4), y, s[i], on, I.faint, w, h, t);
  return s.length * (w + 4) - 4;
}
const digitsWidth = (n: number, places: number, w: number) => Math.max(places, String(n).length) * (w + 4) - 4;

/** A number counting up to `n` from `start` for `dur`, drawn hot, then held hot a moment before it cools. */
function rollTo(t: number, start: number, dur: number, n: number, draw: (v: number, on: number) => void, hold = 0.06) {
  if (t >= start && t < start + dur) draw(Math.round(easeOut((t - start) / dur) * n), I.glow);
  else if (t >= start + dur && t < start + dur + hold) draw(n, I.glow);
}

// ── scenes ───────────────────────────────────────────────────────────────────────────────────────────

export interface Scene { seed: number; mark: string; avatar?: Avatar; still: (r: Raster) => void; nets: Net[]; flashes: Flash[]; anim?: (r: Raster, t: number) => void }

function verify(): Scene {
  const net: Pt[] = [[100, 64], [142, 64], [142, 56], [196, 56]];
  return {
    seed: 11, mark: "BITFLOW  SKY130  POR",
    still(r) {
      r.rect(EDGE, 26, W - 2 * EDGE, 2, I.phosDim); r.rect(EDGE, 104, W - 2 * EDGE, 2, I.phosDim);   // power rails, up
      text(r, EDGE + 4, 30, "VDD", I.phosDim, "mini"); text(r, EDGE + 4, 97, "VSS", I.phosDim, "mini");
      macro(r, 36, 44, 64, 40, "U_INBOX");
      r.frame(50, 52, 36, 24, I.ghost);                                                                 // envelope
      for (let i = 0; i < 18; i++) { r.set(50 + i, 52 + Math.floor(i * 0.66), I.ghost); r.set(85 - i, 52 + Math.floor(i * 0.66), I.ghost); }
      wire(r, net);
      macro(r, 196, 38, 78, 42, "PAD_CONFIRM", I.phos);
      r.rect(199, 41, 72, 36, I.pad); r.rect(202, 44, 66, 30, I.surface);
      text(r, 235 - (textWidth("CONFIRM") >> 1), 55, "CONFIRM", I.phos);
    },
    nets: [{ path: net, t0: 0.1, t1: 0.42 }, { path: net, t0: 0.44, t1: 0.76 }],
    flashes: [
      ...[0.42, 0.76].map((t) => ({ t, draw: (r: Raster) => r.frame(199, 41, 72, 36, I.glow) })),
      ...[0.06, 0.4].map((t) => ({ t, draw: (r: Raster) => r.frame(50, 52, 36, 24, I.phos) })),
    ],
    anim(r, t) {   // power-on: a wavefront runs along both rails
      if (t >= 0.5) return;
      const x = EDGE + Math.floor(easeOut(t / 0.5) * (W - 2 * EDGE - 12));
      for (const y of [26, 104]) r.rect(x, y, 12, 2, I.glow);
    },
  };
}

function welcome(d: ArtData): Scene {
  const av = decodeAvatar(d.a) ?? defaultAvatar("bitflow");
  const blocks = [{ y: 30, name: "LEARN" }, { y: 58, name: "BUILD" }, { y: 86, name: "COMPETE" }];
  const paths: Pt[][] = [[[72, 52], [124, 52], [124, 39], [196, 39]], [[72, 60], [146, 60], [146, 67], [196, 67]], [[72, 68], [124, 68], [124, 95], [196, 95]]];
  return {
    seed: 23, mark: "BITFLOW  SKY130  HELLO", avatar: av,
    still(r) {
      avatarMacro(r, 32, 40, av, "U_YOU");
      paths.forEach((p) => wire(r, p));
      for (const b of blocks) { macro(r, 196, b.y, 80, 18); text(r, 236 - (textWidth(b.name) >> 1), b.y + 6, b.name, I.bright); }
    },
    nets: paths.map((path, i) => ({ path, t0: 0.24 + i * 0.1, t1: 0.52 + i * 0.1 })),
    flashes: blocks.map((b, i) => ({ t: 0.52 + i * 0.1, draw: (r: Raster) => { r.frame(196, b.y, 80, 18, I.glow); text(r, 236 - (textWidth(b.name) >> 1), b.y + 6, b.name, I.glow); } })),
    anim(r, t) {   // your avatar scans in, row by row, under a bright line
      if (t >= 0.22) return;
      const shown = Math.floor(easeOut(t / 0.22) * 12);
      r.rect(34, 42 + shown * 3, 36, (12 - shown) * 3, I.shaft);
      if (shown < 12) r.rect(34, 42 + shown * 3, 36, 1, I.glow);
      r.frame(32, 40, 40, 40, I.glow);
    },
  };
}

function digest(d: ArtData): Scene {
  const av = decodeAvatar(d.a) ?? defaultAvatar("bitflow");
  const n = d.n ?? 0;
  const rows = [{ k: "UPDATES", v: d.u ?? 0 }, { k: "NEW", v: d.p ?? 0 }, { k: "CONTESTS", v: d.c ?? 0 }];
  const toStreak: Pt[] = [[70, 52], [84, 52], [84, 64], [98, 64]];
  const toRows: Pt[][] = rows.map((_, i) => [[176, 62], [187, 62], [187, 43 + i * 18], [198, 43 + i * 18]]);
  return {
    seed: 37, mark: `BITFLOW  SKY130  ${d.w ?? "WEEKLY"}`, avatar: av,
    still(r) {
      avatarMacro(r, 28, 40, av, "U_YOU");
      wire(r, toStreak); toRows.forEach((p) => wire(r, p));
      macro(r, 98, 34, 78, 56, "U_STREAK", n ? I.phosDim : I.muted);
      digits(r, 137 - (digitsWidth(n, 2, 14) >> 1), 42, n, 2, 14, 26, 3, n ? I.phos : I.faint);
      text(r, 137 - (textWidth("DAY STREAK", "mini") >> 1), 78, "DAY STREAK", I.ghost, "mini");
      macro(r, 198, 30, 78, 58, "U_WEEK");
      rows.forEach((row, i) => {
        const y = 37 + i * 18;
        text(r, 204, y + 3, row.k, I.ghost, "mini");
        digits(r, 248, y - 1, row.v, 2, 8, 13, 2, row.v ? I.bright : I.faint);
      });
    },
    nets: [{ path: toStreak, t0: 0.06, t1: 0.34 }, ...toRows.map((path, i) => ({ path, t0: 0.36 + i * 0.08, t1: 0.58 + i * 0.08 }))],
    flashes: [
      { t: 0.34, draw: (r: Raster) => r.frame(98, 34, 78, 56, I.glow) },
      ...rows.map((_, i) => ({ t: 0.58 + i * 0.08, draw: (r: Raster) => r.frame(200, 35 + i * 18, 74, 15, I.phos) })),
    ],
    anim(r, t) {
      if (t < 0.08) r.frame(28, 40, 40, 40, I.glow);
      const places = Math.max(2, String(n).length);
      rollTo(t, 0.34, 0.12, n, (v, on) => digits(r, 137 - (digitsWidth(n, 2, 14) >> 1), 42, v, places, 14, 26, 3, on));
      rows.forEach((row, i) => rollTo(t, 0.58 + i * 0.08, 0.1, row.v, (v, on) => digits(r, 248, 37 + i * 18 - 1, v, 2, 8, 13, 2, on)));
    },
  };
}

function streak(d: ArtData): Scene {
  const n = d.n ?? 0;
  const cells: ("on" | "off" | "due")[] = d.d?.length === 7 ? d.d : ["off", "off", "off", "off", "off", "off", "due"];
  const cx = (i: number) => 144 + i * 19;
  const bus = (i: number): Pt[] => [[120, 62], [131, 62], [131, 40], [cx(i) + 7, 40], [cx(i) + 7, 49]];
  const lit = cells.flatMap((c, i) => (c === "on" ? [i] : []));
  const dueAt = cells.indexOf("due");
  return {
    seed: 41, mark: "BITFLOW  SKY130  STREAK",
    still(r) {
      macro(r, 26, 36, 94, 56, "U_STREAK", I.phosDim);
      digits(r, 73 - (digitsWidth(n, 2, 14) >> 1), 44, n, 2, 14, 26, 3);
      text(r, 73 - (textWidth("DAY STREAK", "mini") >> 1), 80, "DAY STREAK", I.ghost, "mini");
      macro(r, 140, 49, 136, 30, "U_DAYS");
      wire(r, [[120, 62], [131, 62], [131, 40], [cx(6) + 7, 40]]);
      cells.forEach((c, i) => {
        const x = cx(i);
        r.rect(x + 7, 41, 1, 8, I.m2);
        r.frame(x, 52, 15, 15, c === "due" ? I.warn : c === "on" ? I.phosDim : I.muted);
        r.rect(x + 2, 54, 11, 11, c === "on" ? I.phos : c === "due" ? I.warnDim : I.surface);
        const lab = i === 6 ? "NOW" : `-${6 - i}`;
        text(r, x + 8 - (textWidth(lab, "mini") >> 1), 70, lab, c === "due" ? I.warn : I.dim, "mini");
      });
      text(r, 140, 92, "LATCH CLOSES 00:00 UTC", I.dim, "mini");
    },
    nets: lit.map((i, k) => ({ path: bus(i), t0: 0.2 + k * 0.06, t1: 0.4 + k * 0.06 })),
    flashes: lit.map((i, k) => ({ t: 0.4 + k * 0.06, draw: (r: Raster) => r.rect(cx(i) + 2, 54, 11, 11, I.glow) })),
    anim(r, t) {
      rollTo(t, 0, 0.16, n, (v, on) => digits(r, 73 - (digitsWidth(n, 2, 14) >> 1), 44, v, Math.max(2, String(n).length), 14, 26, 3, on));
      // today's flip-flop isn't latched yet: it toggles, under 2 times a second
      if (dueAt >= 0 && Math.floor(t * FRAMES / 7) % 2 === 1) r.rect(cx(dueAt) + 2, 54, 11, 11, I.warn);
    },
  };
}

function notify(d: ArtData): Scene {
  const n = d.n ?? 0;
  const ev = (d.e?.length ? d.e : ["follow"]).slice(0, 6);
  const rowY = (i: number) => 30 + i * 13 + (6 - ev.length) * 6;
  const lines: Pt[][] = ev.map((_, i) => [[76, rowY(i) + 2], [150, rowY(i) + 2]]);
  const irq: Pt[] = [[184, 62], [214, 62]];
  const last = 0.3 + (ev.length - 1) * 0.06;
  return {
    seed: 53, mark: "BITFLOW  SKY130  IRQ",
    still(r) {
      ev.forEach((k, i) => {
        r.rect(17, rowY(i) - 2, 56, 9, I.pit);
        text(r, 20, rowY(i), EVENT_LABEL[k], I.ghost, "mini");
        wire(r, lines[i]);
      });
      macro(r, 150, 26, 34, 76, "U_LATCH");
      ev.forEach((_, i) => r.rect(160, rowY(i) + 1, 14, 5, I.phos));
      wire(r, irq);
      macro(r, 214, 36, 62, 50, "U_IRQ", I.phosDim);
      digits(r, 245 - (digitsWidth(n, 2, 14) >> 1), 42, n, 2, 14, 26, 3);
      text(r, 245 - (textWidth("NEW", "mini") >> 1), 74, "NEW", I.ghost, "mini");
    },
    nets: [...lines.map((path, i) => ({ path, t0: 0.05 + i * 0.06, t1: 0.3 + i * 0.06 })), { path: irq, t0: last + 0.04, t1: last + 0.24 }],
    flashes: [
      ...ev.map((_, i) => ({ t: 0.3 + i * 0.06, draw: (r: Raster) => r.rect(160, rowY(i) + 1, 14, 5, I.glow) })),
      { t: last + 0.24, draw: (r: Raster) => r.frame(214, 36, 62, 50, I.glow) },
    ],
    anim(r, t) {
      rollTo(t, last + 0.24, 0.06, n, (v, on) => digits(r, 245 - (digitsWidth(n, 2, 14) >> 1), 42, v, Math.max(2, String(n).length), 14, 26, 3, on), 0.04);
    },
  };
}

export function scene(kind: SceneKind, d: ArtData): Scene {
  switch (kind) {
    case "verify": return verify();
    case "welcome": return welcome(d);
    case "digest": return digest(d);
    case "streak": return streak(d);
    case "notify": return notify(d);
  }
}

/** The frames of a scene: the still picture, the moving ones, the still picture again. Same data, same frames. */
export function frames(s: Scene): Raster[] {
  const still = die(s.seed, s.mark);
  s.still(still);
  const out = [still];
  for (let k = 1; k < FRAMES; k++) {
    const t = k / FRAMES, r = still.clone();
    s.anim?.(r, t);
    scanPad(r, t);
    for (const f of s.flashes) if (t >= f.t && t < f.t + 0.12) f.draw(r);
    for (const net of s.nets) pulse(r, net, t);
    out.push(r);
  }
  out.push(still.clone());
  return out;
}

// ── static pieces of the email's frame ───────────────────────────────────────────────────────────────

/** One pitch of the die's left or right edge, to repeat down the side of the email. */
export function edgeTile(right: boolean): Raster {
  const r = new Raster(EDGE, PITCH, I.void);
  edgeColumn(r, 0, 0, PITCH, right);
  return r;
}

/** The top of the die without a scene, for a message that has no header art. */
export function topStrip(): Raster {
  const r = new Raster(W, EDGE, I.void);
  sealEnd(r, true);
  for (const x of topPads()) pad(r, x, 4);
  r.rect(EDGE - 1, EDGE - 1, W - 2 * EDGE + 2, 1, I.rim);
  r.set(1, EDGE - 1, I.muted); r.set(2, EDGE - 1, I.rim); r.set(W - 2, EDGE - 1, I.muted); r.set(W - 3, EDGE - 1, I.rim);
  return r;
}

/** The bottom of the die: IO-ring boundary, a row of pads, the seal ring with chamfered corners. */
export function bottomStrip(): Raster {
  const r = new Raster(W, EDGE, I.void);
  r.rect(EDGE - 1, 0, W - 2 * EDGE + 2, 1, I.rim);
  for (const x of topPads()) pad(r, x, 2);
  sealEnd(r, false);
  return r;
}

/** A faint stretch of standard-cell rows for behind the email's text; tiles both ways. */
export function cellTile(): Raster {
  const r = new Raster(64, 18, I.pit);
  const rnd = new Rng(7);
  for (let y = 0; y < 18; y += 9) {
    r.rect(0, y, 64, 1, I.tileB);
    let x = 0;
    while (x < 64) {
      const w = Math.min(3 + Math.floor(rnd.next() * 9), 64 - x);
      if (rnd.next() < 0.8) { r.rect(x, y + 2, w, 6, I.tileA); r.rect(x + w - 1, y + 2, 1, 6, I.tileB); }
      x += w;
    }
  }
  return r;
}
