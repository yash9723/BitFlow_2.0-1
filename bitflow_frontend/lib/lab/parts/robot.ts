/**
 * lib/lab/parts/robot.ts — a small robot on a mat, driven by two motors: its position follows from how long each motor pin
 * is on, and what its sensors see goes back into the design.
 *   motor_l, motor_r  [1] forwards, [0] backwards; switch them fast (PWM) to go slower
 *   line[2:0]         left, middle, right sensor over the dark line
 *   trig → echo       an HC-SR04 distance sensor: pulse trig, and echo stays high for 5.83 µs per millimetre
 */
import type { PartSpec } from "./index";

/** The mat, in millimetres; the robot starts on the line. */
export const MAT = { w: 1200, h: 800, line: 24 }, WHEELBASE = 120, RADIUS = 75, TOP_SPEED = 420;
export interface Box { x: number; y: number; w: number; h: number }
export const BOXES: Box[] = [{ x: 540, y: 340, w: 120, h: 120 }];
const US_PER_MM = 5.83, SENSOR_AHEAD = 62, SENSOR_GAP = 20, MAX_RANGE = 1500, STEP_HZ = 1000;

/** The line: a loop with bends of different sizes, as points a few millimetres apart. */
export const TRACK: [number, number][] = Array.from({ length: 240 }, (_, i) => {
  const a = (i / 240) * 2 * Math.PI, r = 1 + 0.13 * Math.sin(3 * a);
  return [600 + 430 * r * Math.cos(a), 400 + 270 * r * Math.sin(a)];
});
const CELL = 4, GW = Math.ceil(MAT.w / CELL), GH = Math.ceil(MAT.h / CELL);
let grid: Uint8Array | null = null;
/** Is this point of the mat dark? Drawn once onto a grid, so a sensor reading is a lookup. */
export function dark(x: number, y: number): number {
  if (!grid) {
    grid = new Uint8Array(GW * GH);
    TRACK.forEach(([ax, ay], i) => {
      const [bx, by] = TRACK[(i + 1) % TRACK.length], n = Math.ceil(Math.hypot(bx - ax, by - ay) / 2), r = MAT.line / 2;
      for (let k = 0; k <= n; k++) { const px = ax + ((bx - ax) * k) / n, py = ay + ((by - ay) * k) / n;
        for (let gy = Math.floor((py - r) / CELL); gy <= (py + r) / CELL; gy++) for (let gx = Math.floor((px - r) / CELL); gx <= (px + r) / CELL; gx++)
          if (Math.hypot((gx + 0.5) * CELL - px, (gy + 0.5) * CELL - py) <= r && gx >= 0 && gy >= 0 && gx < GW && gy < GH) grid![gy * GW + gx] = 1; }
    });
  }
  const gx = Math.floor(x / CELL), gy = Math.floor(y / CELL);
  return gx >= 0 && gy >= 0 && gx < GW && gy < GH ? grid[gy * GW + gx] : 0;
}
/** Millimetres from a point, in direction `a`, to the nearest wall or box. */
export function range(x: number, y: number, a: number): number {
  const dx = Math.cos(a), dy = Math.sin(a), hits: number[] = [];
  if (dx) hits.push((dx > 0 ? MAT.w - x : -x) / dx);
  if (dy) hits.push((dy > 0 ? MAT.h - y : -y) / dy);
  for (const b of BOXES) {
    const tx = dx ? [(b.x - x) / dx, (b.x + b.w - x) / dx].sort((p, q) => p - q) : x >= b.x && x <= b.x + b.w ? [-Infinity, Infinity] : [Infinity, -Infinity];
    const ty = dy ? [(b.y - y) / dy, (b.y + b.h - y) / dy].sort((p, q) => p - q) : y >= b.y && y <= b.y + b.h ? [-Infinity, Infinity] : [Infinity, -Infinity];
    const near = Math.max(tx[0], ty[0]), far = Math.min(tx[1], ty[1]);
    if (near <= far && near > 0) hits.push(near);
  }
  return Math.min(MAX_RANGE, ...hits.filter((h) => h >= 0));
}
export interface RobotView { x: number; y: number; a: number; line: number; mm: number; left: number; right: number; bumped: boolean }
export const START = { x: TRACK[0][0], y: TRACK[0][1], a: Math.atan2(TRACK[1][1] - TRACK[0][1], TRACK[1][0] - TRACK[0][0]) };

export const ROBOT: PartSpec = {
  name: "Robot", what: "Two wheels, three line sensors and a distance sensor, on a mat with a line to follow and a box to avoid.",
  pins: [
    { name: "motor_l", dir: "in", width: 2, what: "[1] forwards, [0] backwards" }, { name: "motor_r", dir: "in", width: 2, what: "[1] forwards, [0] backwards" },
    { name: "line", dir: "out", width: 3, optional: true, what: "1 over the line: left, middle, right" },
    { name: "trig", dir: "in", width: 1, optional: true, what: "pulse it to measure" }, { name: "echo", dir: "out", width: 1, optional: true, what: "high for 5.83 µs per mm" },
  ],
  auto: { motor_l: "motor_l", motor_r: "motor_r", line: "line", trig: "trig", echo: "echo" },
  make(io) {
    const l = io.read("motor_l"), r = io.read("motor_r"), line = io.drive("line"), trig = io.read("trig"), echo = io.drive("echo");
    const per = Math.max(1, Math.round(io.hz / STEP_HZ)), dt = per / io.hz;
    let { x, y, a } = START, n = 0, sl = 0, sr = 0, vl = 0, vr = 0, seen = 0, bumped = false, lastTrig = 0, high = 0;
    const net = (v: number) => ((v >> 1) & 1) - (v & 1);
    const look = () => {
      const fx = x + SENSOR_AHEAD * Math.cos(a), fy = y + SENSOR_AHEAD * Math.sin(a), sx = -Math.sin(a) * SENSOR_GAP, sy = Math.cos(a) * SENSOR_GAP;
      seen = (dark(fx - sx, fy - sy) << 2) | (dark(fx, fy) << 1) | dark(fx + sx, fy + sy);
      line?.(seen);
    };
    const inBox = (px: number, py: number) => BOXES.some((b) => Math.hypot(px - Math.max(b.x, Math.min(b.x + b.w, px)), py - Math.max(b.y, Math.min(b.y + b.h, py))) < RADIUS);
    look();
    return {
      before: echo ? () => { if (high > 0) { high--; echo(1); } else echo(0); } : undefined,
      after() {
        if (trig) { const t = trig(); if (!t && lastTrig) high = Math.max(1, Math.round((range(x, y, a) * US_PER_MM * io.hz) / 1e6)); lastTrig = t; }
        sl += l ? net(l()) : 0; sr += r ? net(r()) : 0;
        if (++n < per) return;
        // Motors take a moment to follow, as real ones do.
        vl += ((sl / n) * TOP_SPEED - vl) * 0.03; vr += ((sr / n) * TOP_SPEED - vr) * 0.03;
        n = sl = sr = 0;
        const v = (vl + vr) / 2, nx = x + v * Math.cos(a) * dt, ny = y + v * Math.sin(a) * dt;
        a += ((vl - vr) / WHEELBASE) * dt;
        const cx = Math.max(RADIUS, Math.min(MAT.w - RADIUS, nx)), cy = Math.max(RADIUS, Math.min(MAT.h - RADIUS, ny)), hit = inBox(cx, cy);
        bumped = hit || cx !== nx || cy !== ny;
        if (!hit) { x = cx; y = cy; }
        look();
      },
      view: (): RobotView => ({ x, y, a, line: seen, mm: Math.round(range(x, y, a)), left: vl / TOP_SPEED, right: vr / TOP_SPEED, bumped }),
      send(m: { reset?: true; x?: number; y?: number; a?: number }) {
        ({ x, y, a } = m.reset ? START : { x: m.x ?? x, y: m.y ?? y, a: m.a ?? a });
        vl = vr = 0; bumped = false; look();
      },
    };
  },
};
