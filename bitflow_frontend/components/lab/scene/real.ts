/**
 * components/lab/scene/real.ts — real boards drawn in code, for the Board Lab: each part where it is in its maker's own top view, in mm from the back left corner.
 * Chips and connectors come from parts.ts; pin names are the ones BitFlow builds with (lib/synth/boards.ts).
 */
import * as THREE from "three";
import type { ViewId } from "@/lib/lab/boards3d";
import { BOARDS } from "@/lib/synth/boards";
import { GREEN, SEGS, TANG_LED, TOP, WIDTH, noParts, times, type Kit, type Parts } from "./kit";
import { partsOf, type BoardParts, type Crumb } from "./parts";

const SANS = 'ui-sans-serif, "Helvetica Neue", Arial, sans-serif';
/** A real board, `L` × `D` mm: where things go, its parts, and what a learner presses. */
function realBoard(kit: Kit, L: number, D: number) {
  const mm = WIDTH / L, X = (x: number) => (x - L / 2) * mm, Z = (y: number) => (y - D / 2) * mm, q = partsOf(kit, mm, X, Z), p = noParts();
  /** A small LED between its two soldered ends. */
  const led = (colour: string, x: number, y: number, turned = false, body?: string) => { const g = q.at(x, y, turned ? 1 : 0); q.many(g, q.tin, 0.4, 0.42, 0.86, [[-0.82, 0, 0], [0.82, 0, 0]]); return kit.smdLed(colour, X(x), TOP, Z(y), (turned ? 0.8 : 1.15) * mm, (turned ? 1.15 : 0.8) * mm, body); };
  const press = (part: { cap: THREE.Object3D; press(down: boolean): void }, x: number, y: number, i: number) => { const hit = kit.hitBox(X(x), TOP + 1.8 * mm, Z(y), 7 * mm, 5 * mm, 6 * mm, { kind: "btn", i }); part.cap.userData = { kind: "btn", i }; p.pickable.push(hit, part.cap); return part.press; };
  /** Copper from a to b: at 45° first, then straight. */
  const way = (ax: number, ay: number, bx: number, by: number): [number, number][] => { const dx = bx - ax, dy = by - ay, k = Math.min(Math.abs(dx), Math.abs(dy)); return [[X(ax), Z(ay)], [X(ax + Math.sign(dx) * k), Z(ay + Math.sign(dy) * k)], [X(bx), Z(by)]]; };
  return { mm, X, Z, q, p, led, press, way };
}
/** 7-segment digits in one or more boxes: `at` is where each digit is, the rightmost first. Gives back the first four. */
function display(kit: Kit, q: BoardParts, X: (x: number) => number, Z: (y: number) => number, { x, y, w, d, h, size, at, gaps = 1, box = "#ece9e0", face = "#141517", off = "#3b3836" }: { x: number; y: number; w: number; d: number; h: number; size: number; at: number[]; gaps?: number; box?: string; face?: string; off?: string }) {
  const mm = X(1) - X(0), k = size * mm, body = kit.plastic(box, 0.5), front = kit.plastic(face, 0.34), each = w / gaps;
  for (let i = 0; i < gaps; i++) { const g = q.at(x + (i - (gaps - 1) / 2) * each, y); q.box(g, body, 0, 0, 0, each - 0.3, h - 0.4, d, 0.25); q.box(g, front, 0, h - 0.55, 0, each - 0.5, 0.5, d - 0.2, 0.1); }
  const top = TOP + (h + 0.02) * mm, flat = new THREE.BoxGeometry(0.43 * k, 0.1 * mm, 0.1 * k), up = new THREE.BoxGeometry(0.1 * k, 0.1 * mm, 0.43 * k), dot = new THREE.CylinderGeometry(0.065 * k, 0.065 * k, 0.1 * mm, 16), lean = 0.12, dark = kit.std(off, { roughness: 0.5 });
  const pool = kit.fake(kit.spill("#ff3b2f", (X(at[0]) + X(at[3])) / 2, TOP + 0.01, Z(y + d * 0.56), 1)), lit = Array(4).fill(0); pool.scale.set(4.6, 2, 1);
  return at.map((cx, n) => {
    const on = Array(8).fill(0), light = (i: number) => { if (n > 3) return [dark, () => {}] as const; const m = kit.shines(kit.std(off, { emissive: new THREE.Color("#ff2a1c"), emissiveIntensity: 0, roughness: 0.45, toneMapped: false })); return [m, (b: number) => { m.color.set(b > 0.05 ? "#5a0d08" : off); m.emissiveIntensity = b * 1.15; on[i] = b; lit[n] = on.reduce((s, v) => s + v, 0); pool.material.opacity = Math.min(0.3, lit.reduce((s, v) => s + v, 0) / 70); }] as const; };
    const segs = SEGS.map(([sx, sz, lies], i) => { const [m, set] = light(i), s = kit.add(lies ? flat : up, m, X(cx) + (sx - sz * lean) * k, top, Z(y) + sz * k); if (!lies) s.rotation.y = -lean; s.castShadow = false; return set; }), [m, set] = light(7);
    kit.add(dot, m, X(cx) + 0.42 * k, top, Z(y) + 0.52 * k).castShadow = false; return [...segs, set];
  }).slice(0, 4);
}

/** Sipeed's Tang Nano 9K (70 × 25.6 mm), laid out after the pin map on its wiki. */
function buildTang9k(kit: Kit): Parts {
  const L = 70, D = 25.6, { mm, X, Z, q, p, led, press, way } = realBoard(kit, L, D), rows = [1.35, D - 1.35], pin = (k: number) => 2.5 + k * 2.54;
  kit.pcb(WIDTH, D * mm, "#0c0d10", [...rows.flatMap((y) => times(24, (k): [number, number, number, number] => [X(pin(k)), Z(y), 0.5 * mm, 0.86 * mm])), ...[2.3, D - 2.3].map((y): [number, number, number, number] => [X(67.4), Z(y), 1.05 * mm, 1.85 * mm])], ({ text, trace, pad, via }) => {
    for (let k = 0; k < 22; k++) { trace(way(22 + k * 0.45, 7.6, pin(k), rows[0] + 1.2), 0.022); trace(way(22 + k * 0.45, 18.4, pin(k + 1), rows[1] - 1.2), 0.022); }
    for (let k = 0; k < 14; k++) trace(way(32.4, 9 + k * 0.5, 47 + k * 0.7, 16.4), 0.02);
    for (let k = 0; k < 8; k++) { trace(way(32.4, 9.4 + k * 0.36, 60, 9.6 + k * 0.8), 0.03); trace(way(21.4, 10 + k * 0.5, 14.8, 16 + k * 0.45), 0.02); }
    for (const [x, y] of [[8, 16], [10, 15], [16.5, 12], [20, 22], [34.5, 17], [36, 4], [45, 9], [47, 5], [51, 9.5], [55, 20], [60, 5], [61, 20], [64, 4], [35, 21.5], [20.5, 3.6], [43, 16]]) via(X(x), Z(y), 0.32 * mm);
    pad(X(pin(0)), Z(rows[0]), 1.7 * mm); pad(X(pin(0)), Z(rows[1]), 1.7 * mm);
    text("TANG NANO", X(26.8), Z(19.6), 1.75 * mm); text("9K", X(26.8), Z(22), 2.3 * mm); text("SiPEED", X(33.6), Z(12.9), 1.75 * mm, 1); text("S1", X(6.6), Z(4.7), 1.1 * mm, 1); text("S2", X(6.6), Z(20.9), 1.1 * mm, 1);
    for (let k = 0; k < 7; k++) for (let n = 0; n < 2; n++) pad(X(48.3 + k * 0.5), Z(n ? 15.5 : 10.2), 0.25 * mm, 0.8 * mm);
  }, { round: 2 * mm, thick: 1.6 * mm, copper: "rgba(190,205,215,.12)", gap: "rgba(0,0,0,.45)", font: SANS, across: 2400 });
  q.usbC(2.6, 12.8); q.hdmi(66.9, 12.8, 2);
  q.qfn(12.7, 18.2, 4.5, ["BL702"], 12); q.qfn(15, 7.4, 3, ["PMU"], 5); q.qfn(26.9, 13, 10, ["GW1NR-LV9", "QN88PC6/I5", "GOWIN"], 22); q.so(41.2, 5.6, 5.4, 4.2, 4, ["PUYA", "P25Q32"], 1);
  q.crystal(19.1, 20.6, 2.4, 1.9); q.crystal(37.7, 13.6, 2.7, 3.4); q.ffc(45.2, 20.2, 40, 0.5, 1); q.ffc(49.9, 12.8, 8, 0.5, 2, q.black);
  for (const [x, y] of [[11, 10], [11, 4.9], [19.3, 5.8]]) q.coil(x, y, 2.1, 1.3);
  q.coil(53, 5.2, 3, 1.6); q.so(56.6, 5.3, 1.9, 1.3, 1, [""], 1); for (const y of [10, 14.2]) q.qfn(58, y, 2.4, [""], 5, 1.2);
  q.crumbs([...times(13, (i): Crumb => [8.7, 4 + i * 1.45, i % 3 ? "r" : "c"]), ...times(5, (i): Crumb => [10.2 + i * 1.5, 22.4, i % 2 ? "c" : "r", true]), ...times(9, (i): Crumb => [13.2 + (i % 3) * 1.2, 11 + Math.floor(i / 3) * 1.1, i % 2 ? "r" : "c"]),
    ...times(12, (i): Crumb => [22 + (i % 6) * 1.75, i < 6 ? 5.2 : 3.4, i % 4 === 1 ? "r" : "c", true, 1.35]), ...times(4, (i): Crumb => [22 + [0, 1.6, 9.4, 11][i], 21.9, "c", true, 1.3]), ...times(4, (i): Crumb => [36.4 + (i % 2) * 1.5, 8.4 + Math.floor(i / 2) * 1.3, i % 2 ? "r" : "c"]),
    ...times(5, (i): Crumb => [42.4 + (i % 2) * 1.4, 10.4 + Math.floor(i / 2) * 1.6, i % 2 ? "c" : "r", false]), ...times(8, (i): Crumb => [55.8, 8.3 + i * 1.05, "r"]), ...times(6, (i): Crumb => [46 + i * 1.3, 3.6, i % 2 ? "c" : "r", true]), ...times(4, (i): Crumb => [57.6 + i * 1.3, 17.6, "r", true])]);
  p.leds = times(6, (i) => led(TANG_LED, 18.9, 17 - i * 1.55, false, "#e9e3b4"));
  p.buttons = [20.9, 4.7].map((y, i) => press(q.tab(3.4, y, 3.4, 4), 3.4, y, i));   // btn[0] is pin 3, S2
  return p;
}

/** Sipeed's Tang Nano 20K (54 × 22.5 mm), laid out after the drawing on its wiki. */
function buildTang20k(kit: Kit): Parts {
  const L = 54, D = 22.5, { mm, X, Z, q, p, led, press, way } = realBoard(kit, L, D), rows = [1.1, D - 1.1], pin = (k: number) => 2.65 + k * 2.54;
  kit.pcb(WIDTH, D * mm, "#0c0d10", rows.flatMap((y) => times(20, (k): [number, number, number, number] => [X(pin(k)), Z(y), 0.5 * mm, 0.86 * mm])), ({ text, trace, pad, via, line }) => {
    for (let k = 0; k < 18; k++) { trace(way(9.4 + k * 0.46, 5, pin(k), rows[0] + 1.1), 0.022); trace(way(9.4 + k * 0.46, 15.7, pin(k + 1), rows[1] - 1.1), 0.022); }
    for (let k = 0; k < 14; k++) trace(way(19, 6.4 + k * 0.5, 22 + k * 1.1, 14.4), 0.02);
    for (let k = 0; k < 8; k++) trace(way(19, 8 + k * 0.4, 44, 8 + k * 0.8), 0.03);
    for (const [x, y] of [[20, 16], [21.5, 8.5], [27.2, 14], [30, 14], [36.8, 9], [41, 13], [43, 5], [20.6, 19], [8, 16.6], [7.4, 6.4], [44, 14], [36.5, 14], [26, 7.8]]) via(X(x), Z(y), 0.3 * mm);
    pad(X(pin(0)), Z(rows[0]), 1.7 * mm); pad(X(pin(0)), Z(rows[1]), 1.7 * mm);
    text("SiPEED", X(12.3), Z(3.55), 2 * mm); text("TANG NANO", X(29), Z(3.55), 2 * mm); text("20K", X(40.4), Z(3.55), 1.75 * mm);
    for (const u of [-1, 1]) for (const v of [-1, 1]) line([[X(40.4 + u * 2.9), Z(3.5 + v * 0.55)], [X(40.4 + u * 2.9), Z(3.5 + v * 1.15)], [X(40.4 + u * 2.1), Z(3.5 + v * 1.15)]], 0.24 * mm);
    text("S2", X(6.7), Z(4), 1.2 * mm, 1); text("S1", X(6.7), Z(18.3), 1.2 * mm, 1); text("LED5", X(18.4), Z(16.9), 0.95 * mm, 1); text("UPDATE", X(40.9), Z(10.9), 0.85 * mm, 1); text("1", X(42.5), Z(13), 1.4 * mm);
    for (const x of [18, 20.3]) pad(X(x), Z(3.6), 1.7 * mm, 1.1 * mm); for (let k = 0; k < 4; k++) via(X(29.9 + k * 2), Z(5.8), 0.5 * mm); for (const y of [18, 19.6]) via(X(8.1), Z(y), 0.42 * mm);
  }, { round: 2 * mm, thick: 1.6 * mm, copper: "rgba(190,205,215,.12)", gap: "rgba(0,0,0,.45)", font: SANS, across: 2400 });
  q.usbC(2.6, 11.2); q.hdmi(50.2, 11.2, 2);
  q.qfn(13.6, 10.35, 10, ["GW2AR-LV18", "QN88C8/I7", "GOWIN"], 22); q.qfn(20.4, 6.35, 1.8, [""], 4); q.qfn(24.4, 10.8, 5, ["BL616"], 10); q.qfn(33, 11.1, 6, ["64 Mbit", "FLASH"], 4, 5);
  q.crystal(27, 6.35, 2, 1.6); q.coil(28.4, 12.1, 1.7, 1); q.pixel(38.4, 6.2, 2); q.tact(38.4, 10.8, 3, "#17181a", 0.7); for (const y of [8, 10.6]) q.qfn(42.4, y, 1.1, [""], 4, 2.2);
  q.ffc(31.3, 16.9, 40, 0.5, 1);
  q.crumbs([...times(8, (i): Crumb => [20.4, 8 + i * 0.95, i % 3 ? "c" : "r"]), ...times(8, (i): Crumb => [7.4, 7.2 + i * 1.05, i % 3 ? "r" : "c"]), ...times(10, (i): Crumb => [8.8 + i, 16.7, i % 3 ? "c" : "r", true]), ...times(8, (i): Crumb => [22.2 + (i % 4) * 0.95, 5.8 + Math.floor(i / 4) * 1, i % 2 ? "c" : "r", true]),
    ...times(3, (i): Crumb => [28.5, 8.2 + i * 0.95, "c"]), ...times(7, (i): Crumb => [29.8 + i, 8, i % 2 ? "c" : "r", true]), ...times(3, (i): Crumb => [40.9, 5.4 + i * 0.95, "r"]), ...times(2, (i): Crumb => [18.4, 19.4 + i, "r"])]);
  p.leds = times(6, (i) => led(TANG_LED, 9.7 + i * 1.47, 18.85, true, "#e9e3b4"));
  p.buttons = [18.4, 4].map((y, i) => press(q.tab(3.3, y, 3.9, 2.9), 3.3, y, i));
  return p;
}
/**
 * Digilent's Basys 3 (132 × 76 mm), laid out after the walk-around in its reference manual.
 * led[i] is LD i and sw[i] is SW i, counting from the right; btn[0] is BTNC, btn[1] is BTNU; hex0 is the rightmost digit.
 */
function buildBasys3(kit: Kit): Parts {
  const L = 132, D = 76.2, { mm, X, Z, q, p, led, press, way } = realBoard(kit, L, D), pins = BOARDS.basys3, ledX = (i: number) => 120 - i * 7.12, swX = (i: number) => 121.2 - i * 7.35;
  const corners: [number, number][] = [[4.4, 4.2], [127.6, 4.2], [4.4, 72.6], [127.6, 72.6]];
  kit.pcb(WIDTH, D * mm, "#0a3670", corners.map(([x, y]) => [X(x), Z(y), 1.6 * mm, 2.6 * mm]), ({ text, plate, trace, via, box, line }) => {
    for (let i = 0; i < 16; i++) { const k = 15 - i; trace([[X(61.6 + k * 0.56), Z(36.4)], [X(61.6 + k * 0.56), Z(37.6 + Math.abs(7.5 - k) * 0.42)], [X(ledX(i) - 1.4), Z(37.6 + Math.abs(7.5 - k) * 0.42 + 8)], [X(ledX(i) - 1.4), Z(57)]], 0.02); trace([[X(61.8 + k * 0.56), Z(36.4)], [X(61.8 + k * 0.56), Z(40.4 + Math.abs(7.5 - k) * 0.42)], [X(swX(i) + 2), Z(48.6 + Math.abs(7.5 - k) * 0.42)], [X(swX(i) + 2), Z(62)]], 0.02); }
    for (let k = 0; k < 8; k++) { trace(way(61, 27 + k * 0.6, 11, 14.5 + k * 1.5), 0.022); trace(way(61, 29 + k * 0.6, 11, 40 + k * 1.5), 0.022); trace(way(71, 27 + k * 0.6, 121, 14.5 + k * 1.5), 0.022); trace(way(71, 29 + k * 0.6, 121, 40 + k * 1.5), 0.022); }
    for (let k = 0; k < 10; k++) { trace(way(62 + k * 0.8, 26, 58 + k * 1.6, 13.5), 0.022); trace(way(61, 26.6 + k * 0.45, 39.6, 10 + k * 0.7), 0.02); trace(way(71, 26.6 + k * 0.45, 92, 20 + k * 0.7), 0.02); }
    for (let i = 0; i < 70; i++) via(X(12 + ((i * 37.7) % 108)), Z(9 + ((i * 23.3) % 46)), 0.34 * mm);
    plate("BASYS 3", X(70.6), Z(51.2), 3.3 * mm, 25 * mm); text("DIGILENT", X(41), Z(22.6), 3 * mm); text("www.digilentinc.com", X(41), Z(25), 1.15 * mm); text("ARTIX-7", X(66), Z(39.2), 1.3 * mm); text("CLK100MHz (W5)", X(61.4), Z(44.8), 1.25 * mm);
    for (let i = 0; i < 16; i++) { text(`LD${i}`, X(ledX(i)), Z(54.4), 1.3 * mm); text(`(${pins.leds[i].pin})`, X(ledX(i) + 2.7), Z(57.6), 1.05 * mm); text(`SW${i}`, X(swX(i)), Z(60.2), 1.25 * mm); text(`(${pins.switches![i].pin})`, X(swX(i)), Z(74.9), 1.15 * mm); }
    for (const [name, k, x, y] of [["BTNC", 0, 106.4, 40], ["BTNU", 1, 106.2, 36.4], ["BTNL", 2, 87.4, 49], ["BTNR", 3, 108.4, 49], ["BTND", 4, 88.8, 52.6]] as const) text(`${name} (${pins.buttons[k].pin})`, X(x), Z(y), 1.15 * mm);
    for (const [name, x, y] of [["JA", 13.4, 11.6], ["JXADC", 14.4, 36.4], ["JB", 118.6, 11.6], ["JC", 118.6, 36.4], ["PROG", 116.8, 10.4], ["DONE", 122.4, 9.6], ["POWER", 21.2, 15.4], ["JP2", 11.3, 9.2], ["JP1", 110.4, 11.6], ["OFF", 27, 10.6], ["ON", 27, 4], ["J6", 26.4, 19], ["USB", 84.6, 4.4]] as const) text(name, X(x), Z(y), 1.3 * mm);
    for (const [y0, side] of [[13.4, 0], [38.7, 0], [13.4, 1], [38.7, 1]]) for (const [k, t] of [[0, "3V3"], [1, "GND"]] as const) text(t, X(side ? 116.2 : 15.8), Z(y0 + k * 2.6 + 0.4), 1.05 * mm);
    box(X(66), Z(31.3), 11 * mm, 11 * mm); line([[X(16), Z(58.9)], [X(125), Z(58.9)]], 0.12 * mm);
    text("7-SEGMENT DISPLAY", X(35.2), Z(40.6), 1.15 * mm);
  }, { round: 0.6 * mm, thick: 1.6 * mm, copper: "rgba(120,185,255,.2)", gap: "rgba(2,14,40,.42)", font: SANS, across: 3072 });
  q.vga(65.6, -0.4, -1); q.usbA(97.8, 6.6, -1); q.microUsb(34, 2, -1);
  q.pmod(1, 20.3); q.pmod(1, 45.6); q.pmod(131, 20.3, 2); q.pmod(131, 45.6, 2);
  q.qfp(34, 14.6, 10, ["FT2232HQ", "USB"], 16); q.qfp(97.5, 24.6, 9, ["PIC24FJ", "USB HID"], 11); q.qfn(66, 31.3, 10, ["XILINX", "ARTIX-7", "XC7A35T"], 2);
  q.slide(21.2, 7.2, 7, 12).set(true); q.jumper(11.3, 5, 3, 1); q.jumper(110.4, 5.6, 4, 1); q.box(q.at(21.7, 19), q.black, 0, 0, 0, 5, 8.2, 2.5, 0.15); q.crystal(41.6, 19.4, 3.2, 2.5); q.crystal(76.4, 22.6, 3.2, 2.5); q.crystal(104.8, 22, 3.2, 2.5);
  q.so(80.6, 36.4, 5.2, 4, 4, ["SPI", "FLASH"]); for (const [x, y, s] of [[46.5, 32, 4], [21, 29.6, 4], [30, 29.6, 4]]) q.coil(x, y, s, 2.2); q.qfn(25.4, 30, 4, ["LTC"], 6); q.qfn(41, 32, 4, ["LTC"], 6);
  q.crumbs([...[[57.2, 24.6], [74.8, 24.6], [57.2, 38.6], [74.8, 38.6]].flatMap(([x, y]) => times(8, (i): Crumb => [x + (i % 4) * 1.5 - 2.2, y + Math.floor(i / 4) * 2.4 - 1.2, "c", true, 1.5])), ...[53.2, 78.6].flatMap((x) => times(5, (i): Crumb => [x, 27.6 + i * 1.7, "c", false, 1.5])),
    ...times(16, (i): Crumb => [ledX(i) - 2.6, 57.6, "r", true, 1.2]), ...times(9, (i): Crumb => [104.6 + (i % 3) * 1.8, 25.6 + Math.floor(i / 3) * 1.8, "r", false, 1.3]), ...times(12, (i): Crumb => [20 + (i % 6) * 2.6, 33.6 + Math.floor(i / 6) * 2.2, i % 3 ? "c" : "r", true, 1.5]),
    ...times(8, (i): Crumb => [24.6 + (i % 2) * 1.8, 12 + Math.floor(i / 2) * 1.7, i % 2 ? "c" : "r", false, 1.3]), ...times(8, (i): Crumb => [57 + i * 2.4, 16.2, "r", true, 1.3]), ...times(4, (i): Crumb => [30 + i * 2.6, 8, "c", true, 1.3]), ...times(6, (i): Crumb => [88 + (i % 3) * 1.8, 18.6 + Math.floor(i / 3) * 2.2, i % 2 ? "c" : "r", true, 1.3])]);
  led("#39ff9c", 6.4, 9.4)(0.7); led("#39ff9c", 122.4, 6)(0.7);                                      // power good, configuration done

  p.digits = display(kit, q, X, Z, { x: 35.2, y: 48.4, w: 37, d: 12.4, h: 7.1, size: 7.6, at: times(4, (i) => 48.2 - i * 8.65) });
  p.leds = times(16, (i) => led(GREEN, ledX(i), 57.6, true));
  p.switches = times(16, (i) => { const s = q.slide(swX(i), 67.6, 5.8, 13.4); s.body.traverse((o) => { o.userData = { kind: "sw", i }; }); p.pickable.push(...s.body.children); return s.set; });
  const buttons = [[97.8, 44.4], [97.8, 36.9], [88.4, 44.4], [107.2, 44.4], [97.8, 51.9]].map(([x, y]) => ({ x, y, part: q.tact(x, y, 6) }));
  p.buttons = buttons.slice(0, 2).map(({ x, y, part }, i) => press(part, x, y, i)); q.tact(116.8, 5.6, 6, "#d8322a");   // left, right and down aren't wired in the lab; the red one reloads the chip
  return p;
}

/** Lattice's iCEstick (88 × 25 mm): a USB stick with an iCE40 and five LEDs. No buttons. */
export function buildIcestick(kit: Kit): Parts {
  const L = 88, D = 25, { mm, X, Z, q, p, led, way } = realBoard(kit, L, D), rows = [1.7, 23.3], pin = (k: number) => 62.9 + k * 2.54;
  kit.pcb(WIDTH, D * mm, "#054a2c", [...rows.flatMap((y) => times(10, (k): [number, number, number, number] => [X(pin(k)), Z(y), 0.5 * mm, 0.84 * mm])), ...[[8.2, 2.9], [5.1, 20.5], [84.9, 4.8]].map(([x, y]): [number, number, number, number] => [X(x), Z(y), 0.7 * mm, 1.3 * mm]), ...[2.2, 9.1, 12.4].map((y): [number, number, number, number] => [X(35.1), Z(y), 0.35 * mm, 0.75 * mm])], ({ text, trace, pad, via, box, line }) => {
    for (let k = 0; k < 10; k++) { trace(way(60.4, 5 + k * 0.5, pin(k), 2.8), 0.024); trace(way(60.4, 15 + k * 0.5, pin(k), 22.2), 0.024); trace(way(19.9, 9.4 + k * 0.6, 38, 8 + k * 0.9), 0.022); }
    for (let k = 0; k < 8; k++) trace(way(60.4, 8.4 + k * 0.5, 66, 7.4 + k * 1.3), 0.024);
    for (const [x, y] of [[23, 9], [31, 17.4], [36.6, 6], [36.6, 19.6], [62.4, 6], [62.6, 19.4], [76, 5.4], [76, 20], [11, 5], [20.6, 18.6], [84, 19.4]]) via(X(x), Z(y), 0.3 * mm);
    text("119-112  GND  3.3V", X(76.4), Z(3.9), 1.15 * mm); text("44,45,47,48,56,60-62  GND  3.3V", X(75.6), Z(21.2), 1.05 * mm);
    for (const [t, x, y] of [["U1", 7.6, 12.8], ["U2", 24.4, 6.4], ["U3", 38.2, 23.9], ["U6", 20.6, 20.4], ["J1", 72.6, 5.8], ["J2", 74.8, 12.5], ["J3", 72.6, 19.4], ["U4", 83.4, 12.5], ["J4", 4.8, 6.4], ["TP1", 32.8, 2.2], ["GND", 32.6, 9.1], ["1.2V", 33.6, 10.6], ["X1", 7.6, 5.2]] as const) text(t, X(x), Z(y), 1.15 * mm);
    for (const [t, x, y] of [["D1", 69.9, 5.2], ["D4", 65.4, 12.4], ["D5", 69.9, 9.9], ["D2", 72.8, 9.9], ["D3", 69.9, 14.9]] as const) text(t, X(x), Z(y), 1 * mm);
    box(X(49.1), Z(12.5), 20.6 * mm, 20.6 * mm); box(X(14.2), Z(12.9), 10.6 * mm, 10.6 * mm); for (const y of rows) line([[X(61.4), Z(y - 1.35)], [X(87.2), Z(y - 1.35)], [X(87.2), Z(y + 1.35)], [X(61.4), Z(y + 1.35)], [X(61.4), Z(y - 1.35)]], 0.16 * mm);
    pad(X(pin(9)), Z(rows[0]), 1.68 * mm); pad(X(pin(9)), Z(rows[1]), 1.68 * mm);
  }, { round: 0.4 * mm, thick: 1.6 * mm, copper: "rgba(150,255,200,.16)", gap: "rgba(0,18,8,.4)", font: SANS, across: 2400, nose: [9 * mm, 5.4 * mm] });
  q.usbPlug(-6.2, 12.6); q.qfp(14.2, 12.9, 10, ["FTDI", "FT2232HL"], 16); q.qfp(49.1, 12.5, 20, ["LATTICE", "iCE40HX1K", "TQ144"], 36);
  q.so(20.2, 3.6, 5, 3.9, 4, ["93LC56"], 1); q.so(27.5, 12.6, 5, 3.9, 4, ["N25Q032"], 1); q.so(25.3, 20.4, 6.5, 4.4, 10, ["LT3030"], 1, 0.65); q.crystal(7.3, 7.2, 1.6, 2.2); q.socket(79.1, 12.6, 2, 6, 5); q.irda(86.8, 12.5);
  q.crumbs([...times(14, (i): Crumb => [27.1 + (i % 2) * 3.4, 2 + Math.floor(i / 2) * 1.75, "r", false, 1.4]).filter(([, y]) => y < 8.6), ...times(7, (i): Crumb => [8.3 + i * 1.5, 21.2, "r", true, 1.4]), ...times(3, (i): Crumb => [14.5, 1.6 + i * 1.6, "r", false, 1.3]), ...times(9, (i): Crumb => [31.6 + (i % 3) * 1.7, 14.6 + Math.floor(i / 3) * 3.1, i % 4 ? "c" : "r", true, 1.6]), ...times(6, (i): Crumb => [63.7, 8 + i * 1.1, "r", false, 1.2]), ...[7.3, 19.6].map((y): Crumb => [61.5, y, "c", true, 1.5]), [17.7, 21.2, "c", true, 1.5], [64.1, 4.8, "d", false, 1.6]]);
  led("#39ff9c", 75.4, 16.6, true)(0);
  p.leds = [[69.9, 7.4], [72.8, 12.4], [69.9, 17.4], [67.1, 12.4], [69.9, 12.4]].map(([x, y], i) => led(i === 4 ? GREEN : "#ff3a30", x, y, true, "#e9e3cf"));
  return p;
}

/** Terasic's DE10-Lite (98 × 80 mm), laid out after its maker's top view. led[i] is LEDR i, btn[i] KEY i, hex0 HEX0. */
export function buildDe10Lite(kit: Kit): Parts {
  const L = 98, D = 80, { mm, X, Z, q, p, led, press, way } = realBoard(kit, L, D), col = (i: number) => 94.6 - i * 4.86;
  kit.pcb(WIDTH, D * mm, "#0a3f7d", [...[[3.3, 3.3], [94.6, 3.3], [13.4, 61], [65.2, 61]].map(([x, y]): [number, number, number, number] => [X(x), Z(y), 1.6 * mm, 3 * mm]), ...times(10, (i): [number, number, number, number] => [X(2.4 + (i % 5) * 2.54), Z(9.4 + Math.floor(i / 5) * 2.54), 0.5 * mm, 0.85 * mm]), ...times(6, (i): [number, number, number, number] => [X(92.4 + (i % 2) * 2.54), Z(41.4 + Math.floor(i / 2) * 2.54), 0.5 * mm, 0.85 * mm])], ({ text, plate, trace, via, box }) => {
    for (let k = 0; k < 20; k++) { trace(way(40.4 + k * 1.14, 26.6, 25 + k * 2.54, 8), 0.02); trace(way(39.6, 28 + k * 1.05, 31, 33 + k * 0.9), 0.02); }
    for (let i = 0; i < 10; i++) { trace(way(56 - i * 0.7, 50, col(i), 64.6), 0.02); trace(way(63 - i * 0.3, 46 + i * 0.3, col(i) + 1.6, 68), 0.02); } for (let k = 0; k < 12; k++) trace(way(62.8, 30 + k * 0.9, 81, 14 + k * 1.3), 0.02); for (let k = 0; k < 14; k++) trace(way(45 - k * 0.4, 50, 6 + k * 2.9, 64.4), 0.02);
    for (let i = 0; i < 60; i++) via(X(5 + ((i * 31.7) % 86)), Z(10 + ((i * 19.3) % 52)), 0.32 * mm);
    text("DE10-Lite", X(44.4), Z(53.6), 4.3 * mm); text("for Intel FPGA University Program", X(44.4), Z(56.8), 1.55 * mm); plate("terasIC", X(60.2), Z(19.4), 2.6 * mm, 11 * mm); text("www.terasic.com", X(60.2), Z(22.4), 1.15 * mm);
    for (let i = 0; i < 10; i++) { text(`LEDR${i}`, X(col(i)), Z(64.2), 1.05 * mm); text(`SW${i}`, X(col(i)), Z(68), 1.05 * mm); }
    for (let i = 0; i < 6; i++) text(`HEX${i}`, X([44.4, 36.7, 28.4, 20.5, 12.1, 4.4][i]), Z(64.4), 1.1 * mm);
    for (const [t, x, y] of [["KEY0", 87.4, 54.6], ["KEY1", 87.4, 56.4], ["LOAD", 11.8, 3.4], ["CONF_D", 16.7, 3.4], ["J1", 7.4, 7.4], ["USB BLASTER", 15.2, 23.9], ["POWER GOOD", 6.4, 41.8], ["5V", 5, 34.6], ["DC 5V", 5, 63], ["ICSP", 71.2, 31.2], ["VGA", 82, 8.4], ["GPIO", 79.4, 8.4], ["JP1", 76.6, 9.8], ["JP2", 34.6, 16], ["JP3", 69.6, 16], ["X4 50MHz", 74.4, 19.4], ["U5", 39.4, 26], ["U4 SDRAM", 32.6, 41.5], ["5V  3V3", 38, 63.6], ["TP1 TP2", 76.6, 59]] as const) text(t, X(x), Z(y), 1.15 * mm, t.startsWith("USB") || t.startsWith("U4") ? 1 : 0);
    box(X(71.2), Z(36.2), 5.8 * mm, 8.4 * mm);
  }, { round: 0.5 * mm, thick: 1.6 * mm, copper: "rgba(120,190,255,.2)", gap: "rgba(2,14,40,.42)", font: SANS, across: 3072 });
  q.pins(48.8, 3.4, 20, 2, true); q.socket(36.5, 12.4, 10); q.socket(61.1, 12.4, 8); q.socket(43.1, 61, 8); q.socket(63.8, 61, 6); q.pins(71.2, 36.2, 2, 3); q.usbB(5.1, 23.9); q.vga(98.6, 21.7, 2);
  q.qfp(26, 25, 14, ["MAX 10", "USB-BLASTER"], 25); q.so(45.8, 20, 5, 3, 7, ["ADXL345"], 0, 0.65); q.so(19.7, 41.5, 22.2, 10.16, 27, ["ISSI", "IS42S16320F", "SDRAM"], 0, 0.8); q.so(62.6, 54.6, 8.7, 3.9, 7, ["74HC245"]); q.so(73.8, 54.6, 8.7, 3.9, 7, ["74HC245"]); q.qfn(23.7, 57.4, 4, ["PWR"], 6); q.qfn(85.7, 46, 4, ["PWR"], 6);
  const chip = q.at(51.2, 38.3); q.box(chip, q.black, 0, 0.5, 0, 23, 0.7, 23, 0.1); q.box(chip, q.black, 0, 1.1, 0, 21.4, 1.1, 21.4, 0.5); q.etched(chip, ["ALTERA", "MAX 10", "10M50DAF484"], 0, 2.22, 0, 18); q.box(chip, q.dark, 0, 0, 0, 21, 0.5, 21);
  q.crystal(70.4, 19.4, 3.2, 2.5); q.crystal(72.2, 24.4, 3.2, 2.5); q.coil(81.4, 41.8, 4.2); q.coil(28.2, 56.8, 4); q.jst(3.4, 58.6);
  q.crumbs([...times(16, (i): Crumb => [66.4 + (i % 8) * 1.2, 47.6 + Math.floor(i / 8) * 2, "r", true, 1.3]), ...times(12, (i): Crumb => [2.2 + (i % 6) * 2.1, 48.4 + Math.floor(i / 6) * 3.2, i % 3 ? "r" : "c", true, 1.5]), ...times(10, (i): Crumb => [15.6 + (i % 5) * 2.5, 51 + Math.floor(i / 5) * 2.4, i % 2 ? "c" : "r", true, 1.5]), ...times(6, (i): Crumb => [44.2 + i * 1.2, 23.4, "c", true, 1.3]), ...times(12, (i): Crumb => [79.2, 19 + i * 1.4, "r", false, 1.4]), ...times(8, (i): Crumb => [74 + (i % 4) * 2, 40 + Math.floor(i / 4) * 4, "c", true, 1.7]), ...times(6, (i): Crumb => [82.6 + (i % 2) * 2.2, 48.8 + Math.floor(i / 2) * 2, i % 2 ? "c" : "r", false, 1.4]), ...times(4, (i): Crumb => [15.4 + (i % 2) * 1.6, 12.6 + Math.floor(i / 2) * 2.4, "r", true, 1.4])]);
  led("#39ff9c", 4.9, 39.7)(0.5); led("#4aa3ff", 4.9, 37)(0); led("#ffb030", 11.8, 5.6)(0); led("#39ff9c", 16.7, 5.6)(0.4);
  p.digits = display(kit, q, X, Z, { x: 24.3, y: 72.2, w: 48.6, d: 14.4, h: 8, size: 8, gaps: 3, at: [44.4, 36.7, 28.4, 20.5, 12.1, 4.4], box: "#7f8b95", face: "#8d9aa4", off: "#b9c1c4" });
  p.leds = times(10, (i) => led("#ff3a30", col(i), 66.3, false, "#e6dfca"));
  p.switches = times(10, (i) => { const s = q.slot(col(i), 73.4); s.body.traverse((o) => { o.userData = { kind: "sw", i }; }); p.pickable.push(...s.body.children); return s.set; });
  p.buttons = [50.6, 58.6].map((y, i) => press(q.tact(92.8, y, 6), 92.8, y, i));
  return p;
}

/** Digilent's Nexys A7 (122 × 110 mm), laid out after the call-outs in its reference manual. */
export function buildNexys(kit: Kit): Parts {
  const L = 122, D = 110, { mm, X, Z, q, p, led, press, way } = realBoard(kit, L, D), pins = BOARDS["nexys-a7-100t"], ledX = (i: number) => 109.6 - i * 6.55, swX = (i: number) => 110.8 - i * 6.6;
  kit.pcb(WIDTH, D * mm, "#06503f", [[4, 3.8], [118, 3.8], [4, 105.9], [118, 105.9]].map(([x, y]) => [X(x), Z(y), 1.6 * mm, 2.4 * mm]), ({ text, plate, trace, via, box }) => {
    for (let i = 0; i < 16; i++) { const k = 15 - i, y = 64 + Math.abs(7.5 - k) * 0.5; trace([[X(56 + k * 0.66), Z(63.4)], [X(56 + k * 0.66), Z(y)], [X(ledX(i) - 1.3), Z(y + 10)], [X(ledX(i) - 1.3), Z(91)]], 0.02); }
    for (let k = 0; k < 8; k++) { trace(way(53, 50 + k * 0.7, 12, 49.6 + k * 1.6), 0.02); trace(way(53, 57 + k * 0.7, 12, 73 + k * 1.6), 0.02); trace(way(69, 48 + k * 0.6, 110, 26 + k * 1.6), 0.02); trace(way(69, 52 + k * 0.7, 110, 49.6 + k * 1.6), 0.02); trace(way(69, 57.6 + k * 0.6, 110, 73 + k * 1.6), 0.02); trace(way(57 + k * 0.8, 47.6, 54 + k * 1.6, 22), 0.02); trace(way(63 + k * 0.6, 47.6, 82 + k * 1.8, 17), 0.02); }
    for (let i = 0; i < 90; i++) via(X(12 + ((i * 37.7) % 98)), Z(20 + ((i * 23.3) % 58)), 0.34 * mm);
    text("NEXYS A7", X(62), Z(34), 3.7 * mm); text("DIGILENT", X(99.6), Z(50.6), 3.2 * mm); text("XILINX", X(27), Z(56.4), 3.6 * mm);
    for (let i = 0; i < 16; i++) { text(`${i}`, X(ledX(i) + 1.9), Z(91.4), 1.2 * mm); text(`(${pins.leds[i].pin})`, X(ledX(i)), Z(93.8), 1.1 * mm); text(`(${pins.switches![i].pin})`, X(swX(i)), Z(95.8), 1.1 * mm); } text("LD", X(5.4), Z(93.8), 1.1 * mm); text("SW", X(5.4), Z(95.8), 1.1 * mm);
    const b = pins.buttons.filter((x) => !x.activeLow); for (const [t, k, x, y] of [["BTNU", 1, 95.8, 62.6], ["BTNL", 2, 86.3, 71.8], ["BTNC", 0, 95.8, 71.8], ["BTNR", 3, 105.4, 71.8], ["BTND", 4, 95.8, 81.4]] as const) text(`${t} (${b[k].pin})`, X(x), Z(y), 1.15 * mm);
    for (const [t, x, y, w] of [["ETHERNET", 61, 23.4, 11], ["USB HOST", 41.4, 16.8, 10], ["VGA", 98.6, 16.8, 5], ["POWER", 22.2, 14.6, 8], ["MONO AUDIO OUT", 111, 16.2, 17], ["PROG UART", 4.8, 33.4, 8], ["CPU RESET", 86.3, 45.6, 10], ["PROG", 104.5, 45.6, 6], ["MIC", 15, 69.4, 4.4], ["TEMP", 117, 95, 6]] as const) plate(t, X(x), Z(y), 1.2 * mm, w * mm);
    for (const [t, x, y] of [["JD", 14.6, 48.6], ["JC", 14.6, 88], ["JXADC", 106.4, 24.4], ["JA", 107, 48.6], ["JB", 107, 87], ["JP3", 6.6, 21.4], ["JP1", 92, 31.6], ["MODE", 100.8, 28.2], ["SD", 22.6, 41], ["USB", 23, 45], ["DONE", 78, 41.4], ["BUSY", 39, 27.6], ["DDR2", 70.4, 77.4], ["TX  RX", 10.4, 36.4], ["ON", 28.4, 3.4], ["OFF", 28.6, 12.4]] as const) text(t, X(x), Z(y), 1.25 * mm);
    box(X(61), Z(55.5), 16 * mm, 16 * mm); for (let k = 0; k < 6; k++) { via(X(29.4), Z(16.4 + k * 2.54), 0.8 * mm); via(X(91 + k * 2.54), Z(84.6), 0.8 * mm); } for (const y of [50, 52.5, 64, 66.5, 72, 74.5]) via(X(35.6), Z(y), 0.8 * mm);
  }, { round: 0.6 * mm, thick: 1.6 * mm, copper: "rgba(130,255,215,.17)", gap: "rgba(0,22,16,.42)", font: SANS, across: 3072 });
  q.jack(12.1, 6.2, -1); q.slide(22.2, 7.4, 7, 12).set(true); q.usbA(37.7, 6.4, -1); q.rj45(61, 9.4, -1); q.vga(88.6, -0.6, -1); q.audio(111.4, 6.2, -1); q.microUsb(2, 27.3);
  q.pmod(1, 55.5); q.pmod(1, 78.8); q.pmod(121, 31.7, 2); q.pmod(121, 55.5, 2); q.pmod(121, 78.8, 2); q.jumper(6.8, 18.1, 3); q.jumper(92, 28.2, 4); q.jumper(19, 42.6, 3, 1);
  q.qfn(61, 55.5, 15, ["XILINX", "ARTIX-7", "XC7A100T"], 2); const bed = q.at(62.2, 72.6); q.box(bed, kit.plastic("#0b7a4c", 0.45), 0, 0, 0, 20, 0.1, 11.4); q.qfn(62.2, 72.6, 12.5, ["DDR2", "1 Gbit"], 2, 8); q.qfp(14, 42.6, 7, ["FT2232"], 12); q.qfn(39, 21.6, 6, ["PIC24"], 7); q.qfn(66, 27.6, 5, ["LAN8720"], 6); q.qfn(116.6, 90.8, 4, ["ADT7420"], 4); q.so(48, 62.4, 5.2, 4, 4, ["FLASH"]); q.crystal(48.4, 44.6, 3.2, 2.5); q.crystal(73.6, 31.4, 3.2, 2.5); q.crystal(14.6, 34.2, 3.2, 2.5); for (const [x, y] of [[45.8, 30], [30, 30.6], [24.4, 34]]) q.coil(x, y, 4, 2.2);
  q.tact(86.3, 41.7, 6, "#d8322a"); q.tact(104.5, 41.7, 6, "#d8322a"); for (const x of [73, 77.6]) q.pixel(x, 67.9, 1.8);
  q.crumbs([...[48.6, 73.4].flatMap((x) => times(10, (i): Crumb => [x + (i % 2) * 1.9 - 0.9, 50.4 + Math.floor(i / 2) * 2.2, "c", false, 1.5])), ...times(8, (i): Crumb => [56.4 + (i % 4) * 2.6, 43 + Math.floor(i / 4) * 2.2, "c", true, 1.5]), ...times(12, (i): Crumb => [47.6 + (i > 5 ? 26.6 : 0), 68.4 + (i % 6) * 1.7, i % 3 ? "c" : "r", false, 1.4]), ...times(16, (i): Crumb => [ledX(i) - 2.4, 89.6, "r", true, 1.2]), ...times(9, (i): Crumb => [16 + (i % 3) * 2, 25.6 + Math.floor(i / 3) * 1.9, i % 2 ? "c" : "r", false, 1.4]), ...times(8, (i): Crumb => [50 + i * 2.8, 25.6, "r", true, 1.3]), ...times(8, (i): Crumb => [80 + i * 2.1, 20.4, "r", true, 1.3]), ...times(6, (i): Crumb => [32 + (i % 3) * 2.2, 37 + Math.floor(i / 3) * 2.4, i % 2 ? "c" : "r", true, 1.4])]);
  led("#39ff9c", 78, 43.8)(0.6); led("#ff3a30", 22.4, 17)(0.4); led("#ffb030", 39, 29.8)(0);
  p.digits = display(kit, q, X, Z, { x: 54.2, y: 85.5, w: 66, d: 10.4, h: 7.1, size: 6.6, gaps: 2, at: [82.8, 74.7, 66.6, 58.5, 49.8, 41.7, 33.6, 25.5] });
  p.leds = times(16, (i) => led(GREEN, ledX(i), 91.5, true)); p.switches = times(16, (i) => { const s = q.slide(swX(i), 103, 5.6, 13); s.body.traverse((o) => { o.userData = { kind: "sw", i }; }); p.pickable.push(...s.body.children); return s.set; });
  const buttons = [[95.8, 67.6], [95.8, 58.4], [86.3, 67.6], [105.4, 67.6], [95.8, 77.2]].map(([x, y]) => ({ x, y, part: q.tact(x, y, 6) })); p.buttons = buttons.slice(0, 2).map(({ x, y, part }, i) => press(part, x, y, i));
  return p;
}

/** Digilent's Arty A7 (109 × 87 mm): white, its chip set at an angle; after the call-outs in its reference manual. led[0..3] are LD4 to LD7. */
export function buildArty(kit: Kit): Parts {
  const L = 109, D = 87, { mm, X, Z, q, p, led, press, way } = realBoard(kit, L, D), pins = BOARDS["arty-a7-35t"], lx = [30, 22.9, 15.8, 8.9];
  kit.pcb(WIDTH, D * mm, "#d9dad8", [], ({ text, plate, trace, via, line }) => {
    for (let k = 0; k < 10; k++) { trace(way(60 + k * 0.7, 38.4 - k * 0.7, 56 + k * 2.1, 26), 0.02); trace(way(70 + k * 0.7, 38.4 + k * 0.6, 86 + k * 2, 26), 0.02); trace(way(60 + k * 0.6, 53 + k * 0.6, 42 + k * 2.6, 72), 0.02); trace(way(72 + k * 0.5, 53 - k * 0.5, 74 + k * 3, 64.6), 0.02); trace(way(75 + k * 0.4, 46 + k * 0.35, 86, 40 + k * 1.3), 0.02); trace(way(59 - k * 0.3, 46 - k * 0.3, 37, 39 + k * 0.7), 0.02); }
    for (let i = 0; i < 70; i++) via(X(38 + ((i * 29.3) % 66)), Z(28 + ((i * 17.9) % 34)), 0.26 * mm);
    text("ARTY", X(46.6), Z(31.7), 4 * mm); plate("A7", X(59.6), Z(31.7), 3.2 * mm, 7.4 * mm); text("DIGILENT", X(91), Z(31.7), 2.7 * mm); text("AVNET", X(91.4), Z(57.4), 3.4 * mm);
    for (let i = 0; i < 4; i++) { plate(`LD${i}`, X(lx[i]), Z(86), 1.15 * mm, 3.4 * mm); plate(`LD${i + 4}`, X(lx[i]), Z(75.4), 1.15 * mm, 3.4 * mm); text(`SW${i}`, X(68.8 - i * 8.2), Z(79.8), 1.3 * mm, -1); plate(`BTN${i}`, X([102.3, 93.8, 84.4, 75.5][i]), Z(85.6), 1.2 * mm, 5 * mm); text(`(${pins.switches![i].pin})`, X(64.7 - i * 8.2), Z(71.4), 1.1 * mm); }
    for (const [t, x, y, w] of [["PROG", 5.7, 1.4, 4.6], ["DONE", 5.7, 8.4, 4.6], ["RESET", 104.3, 1.4, 5.4], ["MODE", 105, 15.4, 5], ["CK_RST", 105, 34.6, 6], ["POWER", 3.4, 82.6, 5.4], ["GND VCC", 24.4, 16, 8], ["GND VCC", 47.8, 16, 8], ["GND VCC", 71.2, 16, 8], ["GND VCC", 94.8, 16, 8]] as const) plate(t, X(x), Z(y), 1.05 * mm, w * mm);
    for (const [t, x, y] of [["JA", 29.4, 2], ["JB", 52.6, 2], ["JC", 76.2, 2], ["JD", 99.4, 2], ["J10", 2.6, 16.8], ["J9", 24.4, 33.4], ["J13", 12.6, 60.8], ["IC1", 65.6, 34], ["IC7", 91.4, 38], ["J6", 103.6, 39.2], ["J2", 57.6, 24.8], ["J7", 63.4, 69.4], ["LD11", 2.8, 77.6]] as const) text(t, X(x), Z(y), 1.2 * mm);
    line([[X(80), Z(36.6)], [X(80), Z(37)]], 0.1 * mm);
  }, { round: 0.5 * mm, thick: 1.6 * mm, copper: "rgba(255,255,255,.55)", gap: "rgba(90,96,100,.16)", font: SANS, across: 3072, ink: "24,26,28" });
  for (const x of [19.7, 43, 66.6, 90]) q.pmod(x, 4, -1); q.microUsb(2, 22); q.rj45(10.9, 43.5, 0, "ETHERNET"); q.jack(6.6, 66.3);
  q.socket(72, 21.7, 8, 2); q.socket(59.3, 20.4, 2); q.socket(95.2, 21.7, 8, 2); q.socket(81.6, 68.2, 4, 2); q.socket(71.4, 69.5, 4); q.socket(97.2, 68.2, 6, 2); q.pins(103.7, 44.4, 2, 3); q.jumper(105, 12.8, 2); q.jumper(105, 31.8, 2);
  q.qfp(13.9, 23.1, 9, ["FTDI", "FT2232HQ"], 16); q.so(29.8, 22.9, 10.3, 7.5, 8, ["ISO", "7341"], 1); q.qfn(33, 42.1, 7, ["DP83848J"], 10); q.qfn(42.3, 61.6, 6.6, ["ADP5052"], 10); q.qfn(67.5, 45.8, 15, ["XILINX", "ARTIX-7", "XC7A35T"], 2).rotation.y = Math.PI / 4; q.qfn(91.6, 46, 9, ["MICRON", "DDR3L"], 2, 14); q.coil(21.7, 70.7, 7, 3.4); for (const [x, y] of [[35.6, 61.4], [39.6, 68], [34, 57]]) q.coil(x, y, 2.6, 1.8); q.crystal(22.6, 33, 3.2, 2.5); q.crystal(80, 37.6, 3.2, 2.5);
  q.tact(5.7, 5, 5, "#d8322a"); q.tact(104.3, 5, 5, "#d8322a");
  q.crumbs([...times(12, (i): Crumb => [16 + (i % 4) * 2.6, 52.8 + Math.floor(i / 4) * 2.6, i % 3 ? "c" : "r", true, 1.8]), ...times(12, (i): Crumb => [26.6 + (i % 4) * 2.6, 63.4 + Math.floor(i / 4) * 2.6, i % 2 ? "c" : "r", true, 1.8]), ...times(8, (i): Crumb => [48.6 + (i % 2) * 2.4, 56.4 + Math.floor(i / 2) * 2.4, "c", false, 1.8]), ...times(9, (i): Crumb => [38.8 + (i % 3) * 1.6, 38.6 + Math.floor(i / 3) * 2, "r", true, 1.4]), ...times(8, (i): Crumb => [6.4, 11.6 + i * 1.7, i % 2 ? "c" : "r", false, 1.4]), ...times(6, (i): Crumb => [56 + (i % 2) * 1.5, 50 + Math.floor(i / 2) * 2, "c", true, 1.4]), ...times(6, (i): Crumb => [77.6 + (i % 2) * 1.5, 35 + Math.floor(i / 2) * 2, "c", true, 1.4]), ...lx.flatMap((x): Crumb[] => [[x + 3, 78, "r", true, 1.3], [x + 3, 81, "r", true, 1.3], [x + 3, 84, "r", true, 1.3]])]);
  led("#39ff9c", 5.7, 10.6)(0.6); led("#ff3a30", 3.4, 80)(0.5);
  p.leds = lx.map((x) => led(GREEN, x, 77.6, false, "#e8e4d0")); for (const x of lx.slice(1)) q.pixel(x, 83.2, 2.4);
  const lens = q.pixel(lx[0], 83.2, 2.4), glows = kit.shines(kit.std("#d8d4c4", { emissive: new THREE.Color(0, 0, 0), emissiveIntensity: 1.6, roughness: 0.35 })), light = { at: new THREE.Vector3(X(lx[0]), TOP + 2 * mm, Z(83.2)), colour: new THREE.Color(1, 1, 1), level: 0, size: 0.01 }, halo = kit.fake(kit.glow("#ffffff", X(lx[0]), TOP + 2 * mm, Z(83.2), 14 * mm)); lens.material = glows; kit.lamps.push(light);
  p.rgb = (r, g, b) => { light.level = Math.max(r, g, b); if (light.level) light.colour.setRGB(r / light.level, g / light.level, b / light.level); glows.emissive.setRGB(r, g, b); halo.material.color.setRGB(r, g, b); halo.material.opacity = light.level * 0.8; };
  p.switches = times(4, (i) => { const s = q.slide(64.7 - i * 8.2, 79.8, 5.9, 13); s.body.traverse((o) => { o.userData = { kind: "sw", i }; }); p.pickable.push(...s.body.children); return s.set; });
  const buttons = [102.3, 93.8, 84.4, 75.5].map((x) => ({ x, part: q.tact(x, 80.4, 6) })); p.buttons = buttons.slice(0, 2).map(({ x, part }, i) => press(part, x, 80.4, i));
  return p;
}

/** 1BitSquared's iCEBreaker (50 × 37 mm, and the snap-off board with its LEDs and buttons), laid out after the legend its makers publish. */
export function buildIcebreaker(kit: Kit): Parts {
  const L = 73, D = 36.8, W1 = 49.9, X2 = 51.9, Y2 = 8.2, W2 = 21.1, D2 = 20.4, { mm, X, Z, q, p, led, press, way } = realBoard(kit, L, D), blue = "#0b3f8c", look = { thick: 1.6 * mm, copper: "rgba(130,190,255,.2)", gap: "rgba(2,14,44,.42)", font: SANS };
  type Hole = [number, number, number, number]; const grid = (cols: number, rows: number, x: number, y: number): [number, number][] => times(cols * rows, (i) => [x + (i % cols) * 2.54, y + Math.floor(i / cols) * 2.54]);
  /** One of the two boards: what's drawn on it is in the same mm as everything else. */
  const piece = (x0: number, y0: number, w: number, d: number, bare: [number, number][], pads: [number, number][], squares: [number, number][], draw: Parameters<Kit["pcb"]>[4], round: number, across: number) => {
    const U = (x: number) => (x - x0 - w / 2) * mm, V = (y: number) => (y - y0 - d / 2) * mm, m = kit.pcb(w * mm, d * mm, blue, [...bare.map(([x, y]): Hole => [U(x), V(y), 1.8 * mm, 0]), ...pads.map(([x, y]): Hole => [U(x), V(y), 0.5 * mm, 0.88 * mm])], (ink) => {
      const s = { ...ink, text: (t: string, x: number, z: number, size?: number, turn?: number) => ink.text(t, U(x), V(z), size, turn), trace: (pts: [number, number][], width?: number) => ink.trace(pts.map(([x, z]) => [x - X(x0 + w / 2), z - Z(y0 + d / 2)]), width), via: (x: number, z: number, r?: number) => ink.via(U(x), V(z), r), box: (x: number, z: number, bw: number, bd: number) => ink.box(U(x), V(z), bw * mm, bd * mm) };
      draw(s); for (const [x, y] of squares) ink.pad(U(x), V(y), 1.76 * mm);
    }, { ...look, round: round * mm, across }); m.position.x = X(x0 + w / 2); m.position.z = Z(y0 + d / 2);
  };
  const a = grid(6, 2, 7.17, 1.9), b = grid(6, 2, 30.04, 1.9), c = grid(2, 6, 45.4, 12), rgb = grid(4, 2, 12.25, 32.3), flash = grid(7, 1, 25, 34.8);
  piece(0, 0, W1, D, [[2.9, 2.9], [47, 2.9], [2.9, 34], [47, 34]], [...a, ...b, ...c, ...rgb, ...flash, ...grid(1, 2, 25, 1.9), ...grid(2, 1, 45.4, 29.8), ...grid(1, 2, 40.2, 27.2)], [[7.17, 4.44], [30.04, 4.44], [45.4, 12], [12.25, 34.8], [25, 34.8], [25, 4.44], [45.4, 29.8], [40.2, 27.2]], ({ text, trace, via, box }) => {
    for (let k = 0; k < 6; k++) { trace(way(27 + k * 0.7, 14 - k * 0.6, 7.2 + k * 2.54, 5.6), 0.03); trace(way(33 + k * 0.7, 13.4 + k * 0.6, 30 + k * 2.54, 5.6), 0.03); trace(way(36.6, 16.6 + k * 0.6, 44.2, 12 + k * 2.54), 0.03); trace(way(27.4 + k * 0.7, 20 + k * 0.6, 25 + k * 2.54, 33.6), 0.03); trace(way(19, 15 + k * 1.1, 26.6, 16.6 + k * 0.5), 0.03); }
    for (const [x, y] of [[21, 13], [24, 16], [23.4, 21.6], [20.6, 24.6], [38.6, 9.4], [40.4, 22.6], [18, 30.4], [6, 30.6], [42.4, 8.6], [36.6, 26]]) via(x, y, 0.34 * mm);
    text("iCEBreaker", 22.1, 8.9, 2 * mm); text("V1.0b", 22.1, 11, 1.8 * mm); text("(C) 2018", 22.4, 12.7, 1.05 * mm); text("1BitSquared", 22.4, 14, 1.05 * mm);
    for (const [t, x, y, s = 1.35, turn = 0] of [["PMOD1A", 11, 6.7], ["PMOD1B", 34.5, 6.7], ["+5V", 25, 6.7], ["PMOD2", 42.7, 15.8, 1.35, -1], ["PWR", 1.6, 8.2, 1.2, -1], ["UBUTTON", 4.4, 26.8, 1.2, -1], ["RGBLED", 10.3, 33.6, 1.2, -1], ["FLASH", 42.7, 34, 1.3, -1], ["CRESET", 38.2, 28.4, 1.2, -1], ["+5V", 43.2, 29.8, 1.2, -1], ["CDONE", 26.6, 27.6, 1], ["G", 8.8, 25.9, 1.3], ["R", 8.8, 27.5, 1.3], ["7", 5.6, 1.9], ["1", 5.6, 4.5], ["12", 22, 1.9], ["6", 21.6, 4.5], ["7", 28.4, 1.9], ["1", 28.4, 4.5], ["12", 44.6, 1.3], ["6", 44.4, 4.5], ["3v3", 21.8, 32.3, 1.1], ["5v0", 21.8, 34.8, 1.1], ["VPLL", 40.2, 13, 1.1, -0.5]] as [string, number, number, number?, number?][]) text(t, x, y, s * mm, turn);
    ["CS", "SCK", "IO0", "IO1", "IO2", "IO3", "GND"].forEach((t, i) => text(t, 25 + i * 2.54, 32.9, 1.05 * mm));
    for (const [x, y, w, d] of [[13.5, 3.2, 15.4, 5.2], [36.4, 3.2, 15.4, 5.2], [46.7, 18.3, 5.2, 15.4], [16, 33.6, 10.2, 5.2], [32.6, 34.8, 17.8, 2.6], [25, 3.2, 2.6, 5.2], [46.7, 29.8, 5.2, 2.6], [40.2, 28.5, 2.6, 5.2]]) box(x, y, w, d);
  }, 2.6, 2400);
  piece(X2, Y2, W2, D2, [[X2 + 10.1, Y2 + 2.7], [X2 + 10.1, Y2 + 17.8]], grid(2, 6, X2 + 2.3, Y2 + 3.8), [[X2 + 4.84, Y2 + 3.8]], ({ text, box, trace }) => {
    for (let k = 0; k < 5; k++) trace(way(X2 + 5.8, Y2 + 4 + k * 2.54, X2 + 9.4, Y2 + 7 + k * 1.6), 0.03);
    text("PMOD", X2 + 3.4, Y2 + 1.2, 1.2 * mm); box(X2 + 3.6, Y2 + 10.1, 5.2, 15.4);
    for (let i = 0; i < 3; i++) text(`Button ${i + 1}`, X2 + 17, Y2 + [0.9, 7.6, 14.5][i], 1.15 * mm);
    for (const [t, x, y] of [["L1", 10.4, 8.8], ["L2", 7.6, 12], ["L3", 13.6, 8.8], ["L4", 10.4, 5.8], ["L5", 12.4, 13.2]] as const) text(t, X2 + x, Y2 + y, 1 * mm);
  }, 1.4, 1200);
  for (const y of [12.6, 18.4, 24.2]) q.box(q.at((W1 + X2) / 2, y), kit.std("#0a3a80", { roughness: 0.6 }), 0, -1.6, 0, X2 - W1 + 0.4, 1.58, 1.5);
  q.microUsb(1.9, 18.1); q.qfn(14.2, 18.2, 9, ["FTDI", "FT2232HQ"], 16); q.qfn(32.1, 18.3, 7, ["LATTICE", "ICE40UP5K", "SG48"], 12).rotation.y = Math.PI / 4; q.so(32.8, 29.6, 5.2, 5.2, 4, ["WINBOND", "25Q128JV"], 1); q.crystal(7, 10.3, 2.5, 2); q.so(12.6, 10.3, 2.9, 1.7, 2, [""], 0, 0.95); q.so(14.2, 27.9, 2.9, 1.7, 2, [""], 1, 0.95); q.so(22.5, 27.2, 2.9, 1.7, 2, [""], 1, 0.95); q.tab(1.8, 26.8, 3.4, 4.4, "#e8e0c8");
  q.crumbs([...times(10, (i): Crumb => [7.1, 12.7 + i * 1.22, i % 3 ? "r" : "c"]), ...times(5, (i): Crumb => [20.4, 15.4 + i * 1.3, "c"]), ...times(4, (i): Crumb => [9.9 + i * 1.5, 8.2, i % 2 ? "c" : "r", true]), ...times(4, (i): Crumb => [16 + i * 1.3, 10.6, i % 2 ? "r" : "c", true, 1.2]), ...times(4, (i): Crumb => [11.4 + (i % 2) * 5.6, 26.6 + Math.floor(i / 2) * 1.8, "c", true, 1.1]), ...times(4, (i): Crumb => [19.8 + (i % 2) * 5.4, 26 + Math.floor(i / 2) * 1.8, "c", true, 1.1]), ...times(12, (i): Crumb => [32.1 + Math.cos(i * 0.5236 + 0.26) * 7.4, 18.3 + Math.sin(i * 0.5236 + 0.26) * 7.4, i % 3 ? "c" : "r", i % 2 === 0]), ...times(5, (i): Crumb => [29 + i * 1.7, 25.4, i % 2 ? "r" : "c", true]), ...[[7.6, 7.4], [13.4, 13], [13.4, 7.2]].flatMap(([x, y]) => times(3, (i): Crumb => [X2 + x + (i - 1) * 0.75, Y2 + y, "r", true, 0.9]))]);
  led("#39ff9c", 1.5, 11.3, true)(0.6); led("#39ff9c", 26.7, 29.1, true)(0.5); led(GREEN, 6.9, 25.9, false, "#e9e3cf")(0); led("#ff3a30", 6.9, 27.4, false, "#e9e3cf")(0);
  p.leds = [[10.4, 10.2], [7.4, 10.2], [13.4, 10.2], [10.4, 7.2], [10.4, 13.2]].map(([x, y], i) => led(i ? GREEN : "#ff3a30", X2 + x, Y2 + y, false, "#e9e3cf"));
  const buttons = [3.4, 10.2, 17.2].map((y) => ({ y: Y2 + y, part: q.tab(X2 + 17.5, Y2 + y, 4.4, 3.4, "#e8e0c8") })); p.buttons = buttons.slice(0, 2).map(({ y, part }, i) => press(part, X2 + 17.5, y, i));
  return p;
}

export const REAL: Partial<Record<ViewId, (kit: Kit) => Parts>> = { tangnano9k: buildTang9k, tangnano20k: buildTang20k, basys3: buildBasys3, icestick: buildIcestick, icebreaker: buildIcebreaker, "de10-lite": buildDe10Lite, "nexys-a7": buildNexys, "arty-a7": buildArty };
