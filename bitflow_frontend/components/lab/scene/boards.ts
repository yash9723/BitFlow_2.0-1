/**
 * components/lab/scene/boards.ts — the Board Lab's boards: the all-parts lab board and the Tang Nano 9K / 20K and Basys 3,
 * built in code to their real layout, and boards exported from their own KiCad files (public/models). Each returns the
 * lights, buttons and switches Board3D drives.
 */
import * as THREE from "three";
import { dress } from "@/lib/3d/boardlook";
import type { ModelParts, VIEWS } from "@/lib/lab/boards3d";
import { BOARDS } from "@/lib/synth/boards";
import { BTN_X, CHIP_X, CHIP_Z, DIGIT_X, DISPLAY_Z, FRONT, GREEN, LED_X, LED_Z, SEGS, SW_X, TANG_LED, TOP, WIDTH, noParts, type Kit, type Parts } from "./kit";
import { partsOf, type Crumb } from "./parts";

// ── The lab board ─────────────────────────────────────────────────────
/** The header along the lab board's back edge, where wires to other parts plug in. */
export const SOCKETS = 32, SOCKET_Y = TOP + 0.5;
export const socketAt = (i: number): [number, number] => [-5.05 + i * 0.326, -3.28];

export function buildLab(kit: Kit, colours: string): Parts {
  const { std, plastic, metal, add, rounded, many, flatOnTop, lamp, chip, pcb, passives } = kit;
  const p = noParts();
  const corners: [number, number][] = [[-5.65, -3.25], [5.65, -3.25], [-5.65, 3.25], [5.65, 3.25]];
  pcb(12, 7.2, "#0a2a1e", corners, (ink) => {
    const { text, trace, pad, via, box } = ink;
    // Copper: the header down to the chip, the chip out to what it drives.
    for (let i = 0; i < 14; i++) { const [x, z] = socketAt(i); trace([[x, z], [x, z + 0.35 + i * 0.035], [CHIP_X - 0.9 + i * 0.14, -2.35 + i * 0.012], [CHIP_X - 0.9 + i * 0.14, CHIP_Z - 1.1]]); }
    for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) { const y = CHIP_Z - 0.75 + i * 0.32 + k * 0.05; trace([[CHIP_X + 1.1, y], [0.1 - k * 0.05, y], [0.45, DISPLAY_Z + 0.1 + i * 0.2 + k * 0.05]]); }
    for (let i = 0; i < 6; i++) { const y = 0.02 - i * 0.055; trace([[CHIP_X + 1.1, y - 0.1], [-1.4, y - 0.1], [-1.2, y], [LED_X(i) - 0.12, y], [LED_X(i), y + 0.12], [LED_X(i), LED_Z - 0.2]]); via(LED_X(i), y + 0.16, 0.03); }
    for (let k = 0; k < 3; k++) trace([[CHIP_X + 1.1, 0.12 + k * 0.06], [-1.3, 0.12 + k * 0.06], [-0.8 + k * 0.12, LED_Z - 0.1]]);
    for (let i = 0; i < 4; i++) trace([[CHIP_X + 0.75 - i * 0.4, CHIP_Z + 1.1], [CHIP_X + 0.75 - i * 0.4, 0.75 + i * 0.12], [SW_X(i), 1.05 + i * 0.12], [SW_X(i), FRONT - 0.55]]);
    for (let i = 0; i < 2; i++) trace([[-2.1, 0.4 + i * 0.08], [-1.6, 1.25 + i * 0.08], [BTN_X(i) - 0.5, 1.25 + i * 0.08], [BTN_X(i), 1.6 + i * 0.08], [BTN_X(i), FRONT - 0.4]]);
    for (const [x, z] of [[-1.4, 1.0], [-1.1, -0.4], [0.1, 0.9], [2.1, 1.05], [-4.9, 0.7], [-4.7, 0.95], [2.6, 1.55], [0.6, 1.6], [-1.3, 2.9], [5.5, 1.3]] as [number, number][]) via(x, z);
    // Printing
    for (let i = 0; i < SOCKETS; i++) { const [x, z] = socketAt(i); pad(x, z, 0.2); }
    for (let i = 0; i < 6; i++) { text(`LED${i}`, LED_X(i), LED_Z + 0.46, 0.15); box(LED_X(i), LED_Z, 0.58, 0.58); }
    for (let i = 0; i < 4; i++) text(`SW${i}`, SW_X(i), FRONT + 0.8, 0.15);
    text("ON", SW_X(1.5), FRONT - 0.82, 0.13);
    for (let i = 0; i < 2; i++) { text(`BTN${i}`, BTN_X(i), FRONT + 0.78, 0.15); box(BTN_X(i), FRONT, 1.12, 1.12); }
    text("RGB", -0.6, LED_Z + 0.62, 0.15);
    for (let d = 0; d < 4; d++) text(`hex${d}`, DIGIT_X(d), DISPLAY_Z + 1.12, 0.13);
    text("BITFLOW", 1.15, 2.1, 0.42); text("LAB BOARD", 1.15, 2.47, 0.2); text("REV D", 1.15, 2.75, 0.12);
    text("USB", -5.05, -1.36, 0.12); text("27 MHz", -1.5, -2.02, 0.1); text("PWR", -5.55, -0.42, 0.1);
    for (let i = 0; i < 5; i++) { pad(-0.9 + i * 0.28, 3.2, 0.16); text(["TCK", "TMS", "TDI", "TDO", "GND"][i], -0.9 + i * 0.28, 3.01, 0.07); }
  });
  p.chip = chip(CHIP_X, CHIP_Z, 1.95, 22, ["BITFLOW", "LAB FPGA"]);
  passives([[-4.75, -1.9], [-4.75, -1.65], [-2.05, -1.9, true], [-1.85, 0.45, true], [-4.85, -0.1, true], [-4.85, 0.25, true, true], [-3.9, 0.62, false], [-3.45, 0.62, false], [-3.0, 0.62, false], [-0.35, -2.75], [-0.35, -2.5],
    ...Array.from({ length: 6 }, (_, i) => [LED_X(i) + 0.42, LED_Z - 0.02, true, true] as [number, number, boolean, boolean]), [0.05, 0.15, true, true], [-1.15, 0.6, true, true], [-1.15, 0.25, true, true]]);
  const steel = metal("#d3d7db", 0.22);
  const q = partsOf(kit, 0.1, (x) => x, (z) => z);
  q.usbC(-5.72, -1.9); q.crystal(-1.5, -2.35, 5, 3.4); q.so(-5.35, 0.1, 6, 4, 4, ["3.3 V", "BUCK"]); q.coil(-4.55, 0.2, 5, 3); q.so(-1.55, 1.95, 5.4, 4, 4, ["SPI", "FLASH"], 1); q.qfn(-4.95, -2.35, 5, ["USB", "JTAG"], 8); q.tact(-2.35, -2.62, 3.4, "#d8322a", 0.8);
  q.crumbs([...times(6, (i): Crumb => [-4.45 + i * 0.13, -2.05, i % 2 ? "c" : "r", true, 1.1]), ...times(7, (i): Crumb => [CHIP_X + 1.38, CHIP_Z - 0.75 + i * 0.25, "c", false, 1.1]), ...times(5, (i): Crumb => [-5.0 + i * 0.17, 0.72, i % 2 ? "r" : "c", true, 1.2]), ...times(4, (i): Crumb => [-1.85 + i * 0.16, 1.5, "c", true, 1.1]), ...times(8, (i): Crumb => [DIGIT_X(i >> 1) + (i % 2 ? 0.5 : 0.34), -0.82, "r", true, 1.2])]);
  const power = kit.smdLed("#39ff9c", -5.55, TOP, -0.62, 0.16, 0.1); power(0.16);
  q.can(-4.6, 1.3, 2.5, 5); q.can(-5.3, 1.3, 2.5, 5);

  for (const [x, z] of corners) {                                                                    // feet, and the screws that hold them
    add(new THREE.CylinderGeometry(0.2, 0.2, 0.22, 6), metal("#d9b65c", 0.3), x, TOP - 0.27, z);
    add(new THREE.CylinderGeometry(0.24, 0.26, 0.07, 28), steel, x, TOP + 0.035, z); add(new THREE.BoxGeometry(0.3, 0.012, 0.05), std("#222"), x, TOP + 0.07, z).rotation.y = x + z;
  }

  // The header: a black strip of sockets with gold inside
  const first = socketAt(0), end = socketAt(SOCKETS - 1), strip = end[0] - first[0] + 0.34;
  add(rounded(strip, 0.5, 0.34, 0.02), plastic("#121315", 0.5), (first[0] + end[0]) / 2, TOP + 0.25, first[1]);
  many(new THREE.BoxGeometry(0.17, 0.012, 0.17), metal("#caa552", 0.35), Array.from({ length: SOCKETS }, (_, i) => [socketAt(i)[0], SOCKET_Y, first[1]]));
  many(new THREE.BoxGeometry(0.1, 0.014, 0.1), std("#030303", { roughness: 1 }), Array.from({ length: SOCKETS }, (_, i) => [socketAt(i)[0], SOCKET_Y + 0.002, first[1]]));

  p.leds = colours.split(",").map((colour, i) => {
    const col = new THREE.Color(colour), set = lamp(col.clone().multiplyScalar(0.13), LED_X(i), LED_Z, 0.19);
    return (b: number) => set(col.r * b, col.g * b, col.b * b);
  });
  p.rgb = lamp("#cfd3d2", -0.6, LED_Z, 0.28);

  // The display: bright segments behind smoked glass
  add(rounded(4.95, 0.4, 1.85, 0.06), plastic("#0c0d0e", 0.35), 2.9, TOP + 0.2, DISPLAY_Z);
  const segH = new THREE.BoxGeometry(0.4, 0.02, 0.095), segV = new THREE.BoxGeometry(0.095, 0.02, 0.4), dot = new THREE.CylinderGeometry(0.055, 0.055, 0.02, 14), lean = 0.12, y = TOP + 0.405;
  const pool = kit.fake(kit.spill("#ff3b2f", 2.9, TOP + 0.01, DISPLAY_Z + 0.55, 1)); pool.scale.set(6.4, 2.6, 1);
  const lit = Array(4).fill(0);
  p.digits = Array.from({ length: 4 }, (_, d) => {
    const on = Array(8).fill(0);
    const light = (k: number) => {
      const m = kit.shines(std("#1a0c0c", { emissive: new THREE.Color("#ff2a1c"), emissiveIntensity: 0, roughness: 0.4, toneMapped: false }));
      return [m, (b: number) => { m.emissiveIntensity = b * 1.05; on[k] = b; lit[d] = on.reduce((s, v) => s + v, 0); pool.material.opacity = Math.min(0.42, lit.reduce((s, v) => s + v, 0) / 50); }] as const;
    };
    const segs = SEGS.map(([x, z, h], k) => { const [m, set] = light(k), s = add(h ? segH : segV, m, DIGIT_X(d) + x - z * lean, y, DISPLAY_Z + z); if (!h) s.rotation.y = -lean; s.castShadow = false; return set; });
    const [dpm, dp] = light(7);
    add(dot, dpm, DIGIT_X(d) + 0.4, y, DISPLAY_Z + 0.55).castShadow = false;
    return [...segs, dp];
  });
  flatOnTop(4.86, 1.76, new THREE.MeshPhysicalMaterial({ color: "#1a0d0d", roughness: 0.3, transparent: true, opacity: 0.22, clearcoat: 1, clearcoatRoughness: 0.35 }), 2.9, y + 0.02, DISPLAY_Z);

  p.buttons = Array.from({ length: 2 }, (_, i) => {
    const base = add(rounded(0.96, 0.24, 0.96, 0.04), plastic("#16181b", 0.5), BTN_X(i), TOP + 0.12, FRONT);
    const plate = add(rounded(0.9, 0.04, 0.9, 0.02), metal("#c4c8cd", 0.3), BTN_X(i), TOP + 0.25, FRONT);
    many(new THREE.SphereGeometry(0.05, 12, 8), metal("#8f9499", 0.4), [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [BTN_X(i) + a * 0.34, TOP + 0.26, FRONT + b * 0.34]));
    const cap = add(new THREE.CylinderGeometry(0.27, 0.29, 0.26, 36), plastic(i === 0 ? "#e9ebec" : "#f0b429", 0.35), BTN_X(i), TOP + 0.38, FRONT);
    base.userData = plate.userData = cap.userData = { kind: "btn", i };
    p.pickable.push(base, plate, cap);
    return (down: boolean) => { cap.position.y = TOP + (down ? 0.3 : 0.38); };
  });
  p.switches = Array.from({ length: 4 }, (_, i) => {
    const body = add(rounded(0.56, 0.28, 1.06, 0.04), plastic("#1c3fae", 0.45), SW_X(i), TOP + 0.14, FRONT);
    const slot = add(rounded(0.3, 0.02, 0.78, 0.01), std("#08090c", { roughness: 0.9 }), SW_X(i), TOP + 0.282, FRONT);
    const knob = add(rounded(0.26, 0.24, 0.34, 0.05), plastic("#f1f2f2", 0.35), SW_X(i), TOP + 0.39, FRONT + 0.2);
    body.userData = slot.userData = knob.userData = { kind: "sw", i };
    p.pickable.push(body, slot, knob);
    return (on: boolean) => { knob.position.z = FRONT + (on ? -0.2 : 0.2); };
  });
  return p;
}

// ── Boards built in code to their makers' drawings: positions in mm from the back left corner ─────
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
const times = <T,>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i));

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
export const buildTang = (kit: Kit, variant: "9k" | "20k") => (variant === "9k" ? buildTang9k(kit) : buildTang20k(kit));

/**
 * Digilent's Basys 3 (132 × 76 mm), laid out after the walk-around in its reference manual.
 * led[i] is LD i and sw[i] is SW i, counting from the right; btn[0] is BTNC, btn[1] is BTNU; hex0 is the rightmost digit.
 */
export function buildBasys3(kit: Kit): Parts {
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

  // The 4-digit display: pale segments that glow red, in a white box with a dark face
  const cx = 35.2, cy = 48.4, k = 7.6 * mm, h = 7.1, face = q.at(cx, cy); q.box(face, q.white, 0, 0, 0, 37, h - 0.4, 12.4, 0.25); q.box(face, kit.plastic("#141517", 0.34), 0, h - 0.55, 0, 36.8, 0.5, 12.2, 0.1);
  const y = TOP + (h + 0.02) * mm, segH = new THREE.BoxGeometry(0.43 * k, 0.1 * mm, 0.1 * k), segV = new THREE.BoxGeometry(0.1 * k, 0.1 * mm, 0.43 * k), dot = new THREE.CylinderGeometry(0.065 * k, 0.065 * k, 0.1 * mm, 16), lean = 0.12;
  const pool = kit.fake(kit.spill("#ff3b2f", X(cx), TOP + 0.01, Z(cy + 7), 1)); pool.scale.set(4.6, 2, 1); const lit = Array(4).fill(0);
  p.digits = times(4, (d) => {
    const at = X(cx + 13 - d * 8.65), on = Array(8).fill(0), light = (n: number) => { const m = kit.shines(kit.std("#3b3836", { emissive: new THREE.Color("#ff2a1c"), emissiveIntensity: 0, roughness: 0.45, toneMapped: false })); return [m, (b: number) => { m.color.set(b > 0.05 ? "#5a0d08" : "#3b3836"); m.emissiveIntensity = b * 1.15; on[n] = b; lit[d] = on.reduce((s, v) => s + v, 0); pool.material.opacity = Math.min(0.3, lit.reduce((s, v) => s + v, 0) / 70); }] as const; };
    const segs = SEGS.map(([x, z, flat], n) => { const [m, set] = light(n), s = kit.add(flat ? segH : segV, m, at + (x - z * lean) * k, y, Z(cy) + z * k); if (!flat) s.rotation.y = -lean; s.castShadow = false; return set; }), [m, set] = light(7);
    kit.add(dot, m, at + 0.42 * k, y, Z(cy) + 0.52 * k).castShadow = false; return [...segs, set];
  });

  p.leds = times(16, (i) => led(GREEN, ledX(i), 57.6, true));
  p.switches = times(16, (i) => { const s = q.slide(swX(i), 67.6, 5.8, 13.4); s.body.traverse((o) => { o.userData = { kind: "sw", i }; }); p.pickable.push(...s.body.children); return s.set; });
  const buttons = [[97.8, 44.4], [97.8, 36.9], [88.4, 44.4], [107.2, 44.4], [97.8, 51.9]].map(([x, y]) => ({ x, y, part: q.tact(x, y, 6) }));
  p.buttons = buttons.slice(0, 2).map(({ x, y, part }, i) => press(part, x, y, i)); q.tact(116.8, 5.6, 6, "#d8322a");   // left, right and down aren't wired in the lab; the red one reloads the chip
  return p;
}

// ── A board exported from KiCad (public/models) ──────────────────────
export async function loadModel(kit: Kit, id: string, def: (typeof VIEWS)[number]): Promise<Parts> {
  const { scene, std, add, glow, smdLed, hitBox, lamps, shines } = kit;
  const [{ GLTFLoader }, { MeshoptDecoder }, parts] = await Promise.all([
    import("three/examples/jsm/loaders/GLTFLoader.js"),
    import("three/examples/jsm/libs/meshopt_decoder.module.js"),
    fetch(`/models/${id}.json`).then((r) => r.json() as Promise<ModelParts>),
  ]);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(`/models/${id}.glb`);
  const model = gltf.scene; dress(model, def.look ?? { mask: "#04211d" }, (m) => { const at = (gltf.parser.associations.get(m) ?? gltf.parser.associations.get(m.parent!)) as { meshes?: number } | undefined; return at?.meshes === undefined ? m.name : (gltf.parser.json.meshes[at.meshes].name ?? ""); });
  // Centre it and scale it to WIDTH; part positions (metres, board frame) get the same transform.
  // A board drawn upright (longer front to back, like the TinyFPGA BX) is turned to lie across.
  const box = new THREE.Box3().setFromObject(model);
  const w = box.max.x - box.min.x, d = box.max.z - box.min.z, turn = d > w * 1.15;
  const s = WIDTH / Math.max(w, d), cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
  model.scale.setScalar(s);
  model.position.set(-cx * s, -box.min.y * s, -cz * s);
  const holder = new THREE.Group();
  holder.add(model);
  if (turn) holder.rotation.y = Math.PI / 2;   // (x, z) → (z, -x)
  scene.add(holder);
  const pos = ([x, z]: [number, number]): [number, number] => {
    const dx = (x - cx) * s, dz = (z - cz) * s;
    return turn ? [dz, -dx] : [dx, dz];
  };
  const board = (0.0016 - box.min.y) * s;   // top of the 1.6 mm board (the model was lifted by -min.y: parts hang below it)
  const mm = s / 1000;
  const p = noParts();
  p.leds = parts.leds.map((xz, i) => { const [x, z] = pos(xz); return smdLed(def.ledColors?.[i] ?? GREEN, x, board, z, 2 * mm, 1.25 * mm); });
  if (parts.rgb) {
    const [x, z] = pos(parts.rgb);
    const halo = glow("#ffffff", x, board + 2 * mm, z, 14 * mm);
    const lens = shines(std("#8f8b80", { emissive: new THREE.Color(0, 0, 0), emissiveIntensity: 3, roughness: 0.3 })), light = { at: new THREE.Vector3(x, board + 1.6 * mm, z), colour: new THREE.Color(1, 1, 1), level: 0, size: 2.2 * mm * mm }; lamps.push(light); halo.userData.halo = true;
    add(new THREE.BoxGeometry(1.1 * mm, 0.6 * mm, 1.1 * mm), lens, x, board + 0.35 * mm, z);
    p.rgb = (r, g, b) => { light.level = Math.max(r, g, b); if (light.level) light.colour.setRGB(r / light.level, g / light.level, b / light.level); lens.emissive.setRGB(r, g, b); halo.material.color.setRGB(r, g, b); halo.material.opacity = Math.max(r, g, b) * 0.9; };
  }
  p.buttons = parts.buttons.map((xz, i) => {
    const [x, z] = pos(xz);
    p.pickable.push(hitBox(x, board + 3 * mm, z, 7 * mm, 6 * mm, 7 * mm, { kind: "btn", i }));
    const ring = glow("#ffffff", x, board + 6 * mm, z, 10 * mm);
    return (down: boolean) => { ring.material.opacity = down ? 0.55 : 0; };
  });
  p.switches = parts.switches.map((xz, i) => {
    const [x, z] = pos(xz);
    p.pickable.push(hitBox(x, board + 2 * mm, z, 2.4 * mm, 4 * mm, 9 * mm, { kind: "sw", i }));
    const lit = glow("#4da3ff", x, board + 3 * mm, z, 5 * mm);
    return (on: boolean) => { lit.material.opacity = on ? 0.8 : 0; };
  });
  if (def.ledsAsRgb && p.rgb) {   // led[0..2] are the RGB LED's red, green, blue
    const rgb = p.rgb, ch = [0, 0, 0];
    p.leds = [0, 1, 2].map((k) => (b: number) => { ch[k] = b; rgb(ch[0], ch[1], ch[2]); });
  }
  return p;
}
