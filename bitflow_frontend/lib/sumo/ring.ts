/**
 * lib/sumo/ring.ts — a sumo match between two robots: the ring, how they move, push and see. Pure, and whole numbers only,
 * so the server, every browser and every replay get the same match to the last digit. Both robots always move from the same
 * moment, and every division rounds towards zero, so swapping their sides turns the match round and changes nothing else.
 *
 *   bout(start, a, b)          run one bout; a pilot turns what its robot sees into motor commands
 *   replay(start, ta, tb)      every moment of a bout again, from the motor commands alone
 *
 * Lengths are in 1/256 mm, headings in 1/65536 of a turn, anticlockwise from +x, and a tick is 1/100 s.
 * Raise RULES when anything here changes: older results can't be compared then. Self-check: scripts/sumo.check.ts.
 */
export const RULES = 1, HZ = 100, TICKS = 30 * HZ;
/** In mm: the ring to its edge, the white rim inside that edge, a robot, and where its corner sensors are (forwards and sideways). */
export const RING = 385, RIM = 30, ROBOT = 50, CORNER = 32;
/** The fastest a wheel turns is 7 mm a tick, 0.7 m/s. */
export const TOP = 7;
const MM = 256, TURN = 65536, STEPS = 4096, ONE = 16384;

/** x / y towards zero. */
const div = (x: number, y: number) => Math.trunc(x / y);
/** The whole part of a square root, whatever the last bit of Math.sqrt does. */
function root(n: number): number {
  let r = Math.floor(Math.sqrt(n));
  while (r * r > n) r--;
  while ((r + 1) * (r + 1) <= n) r++;
  return r;
}

/** sin × 16384 for 4096 headings. Math.sin may differ between browsers; plain sums and products can't. One quarter is worked out, the rest mirrored. */
export const SIN = (() => {
  const t = new Int32Array(STEPS), q = STEPS / 4;
  for (let i = 0; i <= q; i++) {
    const x = (i / STEPS) * 6.283185307179586;
    let term = x, sum = x;
    for (let k = 1; k < 12; k++) { term = (-term * x * x) / (2 * k * (2 * k + 1)); sum += term; }
    const v = Math.round(sum * ONE);
    t[i] = v; t[2 * q - i] = v; t[(2 * q + i) % STEPS] = -v || 0; t[(4 * q - i) % STEPS] = -v || 0;
  }
  return t;
})();
const sin = (h: number) => SIN[(h & (TURN - 1)) >> 4], cos = (h: number) => SIN[((h + TURN / 4) & (TURN - 1)) >> 4];

export interface Body { x: number; y: number; h: number; vl: number; vr: number }
/** What a robot sees. rim: 1 over the white rim, front left, front right, back left, back right. The rest: 0 nothing, 1 far to 7 touching. */
export interface Senses { rim: number; left: number; ahead: number; right: number }
/** Motor commands from what it sees, packed by `pack`. `rst` is 1 for the first two ticks. */
export type Pilot = (s: Senses, rst: number) => number;
export const pack = (l: number, r: number) => ((l + 8) << 4) | (r + 8);
export const motors = (m: number): [number, number] => [(m >> 4) - 8, (m & 15) - 8];

/** Three ways to start. The second robot is always the first one turned round the middle, so neither side is better. */
export const STARTS = [
  { id: "face", name: "Face to face", h: 0 },
  { id: "back", name: "Back to back", h: TURN / 2 },
  { id: "side", name: "Side on", h: TURN / 4 },
] as const;
const APART = 130 * MM;
export function line(start: number): [Body, Body] {
  const { h } = STARTS[start];
  return [{ x: -APART, y: 0, h, vl: 0, vr: 0 }, { x: APART, y: 0, h: (h + TURN / 2) % TURN, vl: 0, vr: 0 }];
}

const NEAR = ((RING - RIM) * MM) ** 2;
const white = (x: number, y: number) => (x * x + y * y > NEAR ? 1 : 0);
export function sense(me: Body, other: Body): Senses {
  const c = cos(me.h), s = sin(me.h);
  // The corners are a quarter turn apart: (u, v) is the front left one, and (v, -u), (-v, u), (-u, -v) are the others.
  const u = div(CORNER * MM * (c - s), ONE), v = div(CORNER * MM * (s + c), ONE);
  const rim = (white(me.x + u, me.y + v) << 3) | (white(me.x + v, me.y - u) << 2) | (white(me.x - v, me.y + u) << 1) | white(me.x - u, me.y - v);
  // The other robot from here: `f` in front, `l` to the left. The three cones overlap a little.
  const dx = other.x - me.x, dy = other.y - me.y, f = div(dx * c + dy * s, ONE), l = div(dy * c - dx * s, ONE), r = ROBOT * MM;
  const gap = Math.max(0, root(dx * dx + dy * dy) - 2 * r), level = 7 - Math.min(6, div(gap, 100 * MM));
  const wide = Math.abs(l), beside = 20 * wide >= 5 * r + f && 4 * (f + r) >= wide;
  return { rim, left: beside && l > 0 ? level : 0, ahead: f > 0 && 10 * wide <= 6 * r + f ? level : 0, right: beside && l < 0 ? level : 0 };
}

/** One robot's own movement in a tick. Wheels take a moment to follow the motors. */
function drive(b: Body, m: number) {
  b.vl += div(Math.max(-TOP, (m >> 4) - 8) * MM - b.vl, 5); b.vr += div(Math.max(-TOP, (m & 15) - 8) * MM - b.vr, 5);
  b.h = (b.h + div((b.vr - b.vl) * 3, 16) + TURN) % TURN;
  const v = b.vl + b.vr;
  b.x += div(v * cos(b.h), 2 * ONE); b.y += div(v * sin(b.h), 2 * ONE);
}
/**
 * Both robots a tick on. Where they overlap, each is pushed back by half: equal pushes hold, and a robot that isn't pushing back
 * is moved. Their sides grip as well, so they lose three quarters of the speed at which they slide past each other.
 */
export function step(a: Body, b: Body, ma: number, mb: number) {
  const ax = a.x, ay = a.y, bx = b.x, by = b.y;
  drive(a, ma); drive(b, mb);
  const dx = b.x - a.x, dy = b.y - a.y, d = root(dx * dx + dy * dy), over = 2 * ROBOT * MM - d;
  if (over <= 0 || d === 0) return;
  const slide = div(((a.x - ax) - (b.x - bx)) * -dy + ((a.y - ay) - (b.y - by)) * dx, d);      // how far a went past b, sideways
  const px = div(dx * over, 2 * d) + div(-dy * slide * 3, 8 * d), py = div(dy * over, 2 * d) + div(dx * slide * 3, 8 * d);
  a.x -= px; a.y -= py; b.x += px; b.y += py;
}
/** A robot is out when its middle is over the edge. */
export const isOut = (b: Body) => b.x * b.x + b.y * b.y > RING * RING * MM * MM;

/** When time runs out, a robot this many mm nearer the middle takes the bout. */
export const NEARER = 20;
/** How a bout ended: the first robot pushed the other out (W) or was nearer the middle on time (w), the same for the second (L, l), or neither (=). */
export type Ending = "W" | "w" | "L" | "l" | "=";
export const POINTS: Record<Ending, number> = { W: 3, w: 1, "=": 0, l: 0, L: 0 };
export const turned = (e: Ending): Ending => ({ W: "L", w: "l", L: "W", l: "w", "=": "=" } as const)[e];
/** tapes: each robot's motor commands, one a tick. */
export interface Bout { ending: Ending; ticks: number; tapes: [Uint8Array, Uint8Array] }
export function bout(start: number, pa: Pilot, pb: Pilot): Bout {
  const [a, b] = line(start), ta = new Uint8Array(TICKS), tb = new Uint8Array(TICKS);
  for (let t = 0; t < TICKS; t++) {
    const rst = t < 2 ? 1 : 0, sa = sense(a, b), sb = sense(b, a);
    ta[t] = pa(sa, rst); tb[t] = pb(sb, rst);
    step(a, b, ta[t], tb[t]);
    const oa = isOut(a), ob = isOut(b);
    if (oa || ob) return { ending: oa && ob ? "=" : oa ? "L" : "W", ticks: t + 1, tapes: [ta.slice(0, t + 1), tb.slice(0, t + 1)] };
  }
  const edge = root(b.x * b.x + b.y * b.y) - root(a.x * a.x + a.y * a.y);
  return { ending: edge >= NEARER * MM ? "w" : edge <= -NEARER * MM ? "l" : "=", ticks: TICKS, tapes: [ta, tb] };
}

/** One robot at one moment, in mm and radians, for drawing. */
export interface Moment { x: number; y: number; a: number; senses: Senses; l: number; r: number }
export function replay(start: number, ta: Uint8Array, tb: Uint8Array): [Moment, Moment][] {
  const [a, b] = line(start), out: [Moment, Moment][] = [];
  const see = (me: Body, other: Body, m: number): Moment => { const [l, r] = motors(m); return { x: me.x / MM, y: me.y / MM, a: (me.h / TURN) * 2 * Math.PI, senses: sense(me, other), l, r }; };
  for (let t = 0; t < ta.length; t++) { out.push([see(a, b, ta[t]), see(b, a, tb[t])]); step(a, b, ta[t], tb[t]); }
  const n = ta.length - 1;
  if (n >= 0) out.push([see(a, b, ta[n]), see(b, a, tb[n])]);
  return out;
}
