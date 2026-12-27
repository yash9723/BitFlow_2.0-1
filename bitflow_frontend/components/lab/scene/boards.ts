/**
 * components/lab/scene/boards.ts — the Board Lab's boards: the all-parts lab board and the Tang Nano 9K / 20K and Basys 3,
 * built in code to their real layout, and boards exported from their own KiCad files (public/models). Each returns the
 * lights, buttons and switches Board3D drives.
 */
import * as THREE from "three";
import { dress } from "@/lib/3d/boardlook";
import type { ModelParts, VIEWS } from "@/lib/lab/boards3d";
import { BTN_X, CHIP_X, CHIP_Z, DIGIT_X, DISPLAY_Z, FRONT, GREEN, LED_X, LED_Z, SEGS, SW_X, TANG_LED, TOP, WIDTH, chipLabel, noParts, silk, type Kit, type Parts } from "./kit";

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
  add(rounded(0.72, 0.2, 0.46, 0.08), steel, -1.5, TOP + 0.11, -2.35);                              // the oscillator
  add(rounded(0.95, 0.34, 0.86, 0.15), steel, -5.6, TOP + 0.18, -1.9);                              // USB-C
  add(rounded(0.1, 0.16, 0.6, 0.07), std("#070808", { roughness: 0.9 }), -6.05, TOP + 0.18, -1.9);
  add(rounded(0.62, 0.2, 0.5), plastic("#15171a"), -5.35, TOP + 0.12, 0.1);                         // the regulator
  many(new THREE.BoxGeometry(0.12, 0.04, 0.14), steel, [[-5.57, TOP + 0.03, 0.4], [-5.35, TOP + 0.03, 0.4], [-5.13, TOP + 0.03, 0.4]]);
  const power = kit.smdLed("#39ff9c", -5.55, TOP, -0.62, 0.16, 0.1); power(0.55);
  for (const [x, z] of [[-4.55, 1.2], [-5.35, 1.35]]) {                                              // two electrolytics
    add(new THREE.CylinderGeometry(0.24, 0.24, 0.5, 28), steel, x, TOP + 0.29, z);
    add(new THREE.BoxGeometry(0.52, 0.07, 0.52), std("#15171a"), x, TOP + 0.035, z);
    add(new THREE.CylinderGeometry(0.236, 0.236, 0.02, 28, 1, false, 0, Math.PI * 0.7), std("#1b2430"), x, TOP + 0.535, z);
  }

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

// ── Tang Nano 9K (58.5 × 22.5 mm) and 20K (54 × 22.5 mm), built to their layout ─────
export function buildTang(kit: Kit, variant: "9k" | "20k"): Parts {
  const { scene, std, add, flatOnTop, glow, smdLed, hitBox } = kit;
  const p = noParts();
  const L = variant === "9k" ? 58.5 : 54, mid = L / 2;
  const mm = WIDTH / L, D = 22.5 * mm, T = 1.6 * mm;
  const X = (x: number) => (x - mid) * mm, Z = (y: number) => (y - 11.25) * mm, top = T / 2;
  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number) => add(new THREE.BoxGeometry(w * mm, h * mm, d * mm), mat, X(x), top + (h * mm) / 2, Z(y));
  add(new THREE.BoxGeometry(WIDTH, T, D), std("#16181d", { roughness: 0.6 }), 0, 0, 0);
  const chipX = variant === "9k" ? 36 : 31;
  const leds = Array.from({ length: 6 }, (_, i) => (variant === "9k" ? 23.5 : 19) + i * 2);
  const btnX = variant === "9k" ? 8.6 : 44;
  flatOnTop(WIDTH, D, new THREE.MeshBasicMaterial({ transparent: true, map: silk(WIDTH, D, (text) => {
    text(variant === "9k" ? "TANG NANO 9K" : "TANG NANO 20K", X(variant === "9k" ? 14 : 12), Z(19.6), 34);
    leds.forEach((x, i) => text(String(i), X(x), Z(17.2), 22));
    text("S1", X(btnX), Z(6.4), 22); text("S2", X(btnX), Z(16.2), 22);
    text(variant === "9k" ? "GW1NR-9" : "GW2AR-18", X(chipX), Z(17.4), 20);
  }) }), 0, top + 0.002, 0);

  // Pin header pads along both long edges (the board ships without headers fitted).
  const gold = std("#d4b25a", { metalness: 0.9, roughness: 0.25 });
  const n = Math.floor((L - 3) / 2.4);
  const pad = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.85 * mm, 0.85 * mm, 0.08 * mm, 16), gold, n * 2);
  const hole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.45 * mm, 0.45 * mm, 0.1 * mm, 12), std("#050505"), n * 2);
  const m4 = new THREE.Matrix4();
  for (let k = 0; k < n; k++) for (const [row, y] of [[0, 1.27], [1, 21.23]] as const) {
    m4.makeTranslation(X(1.5 + k * 2.4), top, Z(y)); pad.setMatrixAt(row * n + k, m4);
    m4.makeTranslation(X(1.5 + k * 2.4), top + 0.06 * mm, Z(y)); hole.setMatrixAt(row * n + k, m4);
  }
  scene.add(pad, hole);

  const steel = std("#c9cdd2", { metalness: 0.95, roughness: 0.22 });
  box(8.9, 3.2, 7.3, steel, 3.4, 11.25);                                  // USB-C
  box(11.5, 5.6, 15, steel, L - 5.9, 11.25);                              // HDMI
  add(new THREE.BoxGeometry(8 * mm, 4 * mm, 9.5 * mm), std("#050505"), X(L - 2.5), top + 2.9 * mm, Z(11.25));
  box(10, 0.9, 10, std("#17191c", { roughness: 0.4 }), chipX, 11.25);    // the FPGA (QFN88)
  flatOnTop(9.6 * mm, 9.6 * mm, new THREE.MeshStandardMaterial({ map: chipLabel(["GOWIN", variant === "9k" ? "GW1NR-9C" : "GW2AR-18C"]), roughness: 0.45 }), X(chipX), top + 0.92 * mm, Z(11.25));
  box(5, 0.8, 5, std("#1b1d20"), variant === "9k" ? 17 : 13, 11.25);     // USB-JTAG bridge
  box(3.2, 1, 2.5, steel, chipX - 9, 6);                                  // 27 MHz oscillator
  box(5, 1.2, 4, std("#1b1d20"), chipX - 9.5, 14.8);                      // flash
  if (variant === "9k") {
    box(12, 2, 3.6, std("#efe6cf", { roughness: 0.7 }), 43.5, 3.6);       // LCD connector
    box(12, 0.6, 1.2, std("#1a1a1a"), 43.5, 2.2);
  } else {
    box(5, 1.5, 5, std("#f4f4f0", { roughness: 0.4 }), 39.5, 5.5);         // WS2812 RGB LED
  }
  for (const [x, y] of [[13, 4], [21.5, 17.5], [30.5, 4.2], [42, 17.5]]) box(1.6, 0.6, 0.8, std("#9a7a55"), x * (L / 58.5), y);   // a few passives

  p.leds = leds.map((x) => smdLed(TANG_LED, X(x), top, Z(18.8), 1.6 * mm, 0.9 * mm));
  p.buttons = [3.6, 18.9].map((y, i) => {
    box(4.2, 1.6, 3.2, std("#d8d8d8", { metalness: 0.6, roughness: 0.35 }), btnX, y);
    const cap = add(new THREE.BoxGeometry(1.6 * mm, 0.9 * mm, 1.2 * mm), std("#1a1a1a"), X(btnX), top + 2 * mm, Z(y));
    const hit = hitBox(X(btnX), top + 1.2 * mm, Z(y), 5.5 * mm, 3 * mm, 4.5 * mm, { kind: "btn", i });
    p.pickable.push(hit, cap);
    cap.userData = { kind: "btn", i };
    return (down: boolean) => { cap.position.y = top + (down ? 1.75 : 2) * mm; };
  });
  return p;
}

// ── Digilent Basys 3 (132 × 101 mm), built to its layout ────────────────
// led[i] → LD i and sw[i] → SW i, counting from the right; btn[0] → BTNC, btn[1] → BTNU;
// hex0 is the rightmost digit.
export function buildBasys3(kit: Kit): Parts {
  const { scene, std, add, flatOnTop, glow, smdLed, hitBox } = kit;
  const p = noParts();
  const L = 132, DD = 101, mm = WIDTH / L, T = 1.6 * mm;
  const X = (x: number) => (x - L / 2) * mm, Z = (y: number) => (y - DD / 2) * mm, top = T / 2;
  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number) => add(new THREE.BoxGeometry(w * mm, h * mm, d * mm), mat, X(x), top + (h * mm) / 2, Z(y));
  add(new THREE.BoxGeometry(WIDTH, T, DD * mm), std("#1d2b22", { roughness: 0.6 }), 0, 0, 0);
  const colX = (i: number) => 112 - i * 6;
  flatOnTop(WIDTH, DD * mm, new THREE.MeshBasicMaterial({ transparent: true, map: silk(WIDTH, DD * mm, (text) => {
    text("BASYS 3", X(26), Z(8), 44);
    text("DIGILENT", X(26), Z(15), 26);
    for (let i = 0; i < 16; i++) { text(`LD${i}`, X(colX(i)), Z(83.5), 15); text(`SW${i}`, X(colX(i)), Z(99), 15); }
    text("BTNC", X(118), Z(55.5), 16); text("BTNU", X(118), Z(45.5), 16);
    text("BTNL", X(108), Z(55.5), 16); text("BTNR", X(128), Z(55.5), 16); text("BTND", X(118), Z(65.5), 16);
    text("VGA", X(108), Z(14), 18); text("JA", X(126), Z(11), 18); text("JB", X(126), Z(25), 18); text("JC", X(7), Z(33), 18); text("JXADC", X(9), Z(53), 16);
  }) }), 0, top + 0.002, 0);

  const steel = std("#c9cdd2", { metalness: 0.95, roughness: 0.22 });
  box(27, 3, 21, std("#17191c", { roughness: 0.4 }), 66, 40);                          // Artix-7 (BGA)
  flatOnTop(25 * mm, 19 * mm, new THREE.MeshStandardMaterial({ map: chipLabel(["XILINX", "ARTIX-7"]), roughness: 0.45 }), X(66), top + 3.02 * mm, Z(40));
  box(31, 12, 12, std("#2a4a8a", { roughness: 0.4 }), 98, 6);                          // VGA connector
  box(8, 3, 6, steel, 50, 3.5);                                                        // micro-USB (UART / JTAG)
  box(14, 7, 10, steel, 24, 30);                                                       // USB host (type A)
  for (const y of [18, 32]) box(6, 8, 13, std("#1a1a1a"), 129, y);                    // Pmod JA, JB
  for (const y of [40, 60]) box(6, 8, 13, std("#1a1a1a"), 3, y);                       // Pmod JC, JXADC
  box(5, 4, 10, std("#e8e8e8"), 8, 8);                                                 // power switch

  // 4-digit 7-segment display
  box(40, 6, 19, std("#101112", { roughness: 0.4 }), 34, 72);
  const k = 12 * mm;   // SEGS is in units of a 12 mm digit
  const segH = new THREE.BoxGeometry(0.42 * k, 0.3 * mm, 0.09 * k), segV = new THREE.BoxGeometry(0.09 * k, 0.3 * mm, 0.42 * k), dot = new THREE.CylinderGeometry(0.055 * k, 0.055 * k, 0.3 * mm, 12);
  p.digits = Array.from({ length: 4 }, (_, d) => {
    const cx = X(49 - d * 10), cz = Z(72), y = top + 6.15 * mm;
    const lit = () => { const m = kit.shines(std("#2a1414", { emissive: new THREE.Color("#ff3b2f"), emissiveIntensity: 0 })); return [m, (b: number) => { m.emissiveIntensity = b * 2.6; }] as const; };
    const segs = SEGS.map(([x, z, h]) => { const [m, set] = lit(); add(h ? segH : segV, m, cx + x * k, y, cz + z * k); return set; });
    const [dpm, dp] = lit();
    add(dot, dpm, cx + 0.42 * k, y, cz + 0.55 * k);
    return [...segs, dp];
  });

  p.leds = Array.from({ length: 16 }, (_, i) => smdLed(GREEN, X(colX(i)), top, Z(87), 2 * mm, 1.2 * mm));
  p.switches = Array.from({ length: 16 }, (_, i) => {
    const body = box(3.5, 4, 8, std("#1a1a1a"), colX(i), 93);
    const knob = add(new THREE.BoxGeometry(2 * mm, 2.5 * mm, 2.6 * mm), std("#f2f2f2"), X(colX(i)), top + 5 * mm, Z(94.5));
    body.userData = knob.userData = { kind: "sw", i };
    p.pickable.push(body, knob);
    return (on: boolean) => { knob.position.z = Z(on ? 91.5 : 94.5); };
  });
  const button = (x: number, y: number, i: number | null) => {
    box(6, 3.5, 6, std("#2b2f33"), x, y);
    const cap = add(new THREE.CylinderGeometry(1.8 * mm, 1.8 * mm, 1.5 * mm, 20), std("#1a1a1a"), X(x), top + 4.2 * mm, Z(y));
    if (i === null) return () => {};
    const hit = hitBox(X(x), top + 2.5 * mm, Z(y), 7 * mm, 6 * mm, 7 * mm, { kind: "btn", i });
    p.pickable.push(hit, cap);
    cap.userData = { kind: "btn", i };
    return (down: boolean) => { cap.position.y = top + (down ? 3.6 : 4.2) * mm; };
  };
  p.buttons = [button(118, 60, 0), button(118, 50, 1)];
  button(108, 60, null); button(128, 60, null); button(118, 70, null);   // BTNL, BTNR, BTND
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
