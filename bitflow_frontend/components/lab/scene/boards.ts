/**
 * components/lab/scene/boards.ts — the Board Lab's own board, with every part a lesson needs, and the boards exported from
 * their own KiCad files (public/models). The ones drawn after their makers' pictures are in real.ts. Each returns the lights,
 * buttons and switches Board3D drives.
 */
import * as THREE from "three";
import { dress } from "@/lib/3d/boardlook";
import type { ModelParts, VIEWS } from "@/lib/lab/boards3d";
import { BTN_X, CHIP_X, CHIP_Z, DIGIT_X, DISPLAY_Z, FRONT, GREEN, LED_X, LED_Z, SEGS, SW_X, TOP, WIDTH, noParts, times, type Kit, type Parts } from "./kit";
import { partsOf, type Crumb } from "./parts";
import { display } from "./real";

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
  const model = gltf.scene, nameOf = (m: THREE.Object3D): string => { const at = (gltf.parser.associations.get(m) ?? gltf.parser.associations.get(m.parent!)) as { meshes?: number } | undefined; return at?.meshes === undefined ? m.name : (gltf.parser.json.meshes[at.meshes].name ?? ""); };
  dress(model, def.look ?? { mask: "#04211d" }, nameOf);
  // Centre it and scale it to WIDTH; part positions (metres, board frame) get the same transform.
  // A board drawn upright (longer front to back, like the TinyFPGA BX) is turned to lie across, unless its view says how it lies.
  // Parts at an angle count as bigger than they are, so nothing reaches further than a socket does (12 mm) beyond the board itself.
  const box = new THREE.Box3().setFromObject(model), own = new THREE.Box3(); model.traverse((o) => { if ((o as THREE.Mesh).isMesh && /_PCB$/.test(nameOf(o))) own.expandByObject(o); });
  if (!own.isEmpty()) box.intersect(own.expandByVector(new THREE.Vector3(0.012, 1, 0.012)));
  const w = box.max.x - box.min.x, d = box.max.z - box.min.z, turn = def.turn ?? (d > w * 1.15 ? 1 : 0);
  const s = WIDTH / Math.max(w, d), cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
  model.scale.setScalar(s);
  // Fomu has all its parts, and its light, on what its file calls the back: turned over about its length, back becomes front.
  const over = def.flip ? -1 : 1; if (def.flip) model.rotation.x = Math.PI;
  model.position.set(-cx * s, (def.flip ? box.max.y : -box.min.y) * s, -cz * s * over);
  const holder = new THREE.Group();
  holder.add(model);
  holder.rotation.y = (turn * Math.PI) / 2;   // 1: (x, z) → (z, -x); -1: (x, z) → (-z, x)
  scene.add(holder);
  const pos = ([x, z]: [number, number]): [number, number] => {
    const dx = (x - cx) * s, dz = (z - cz) * s * over;
    return turn === 1 ? [dz, -dx] : turn === -1 ? [-dz, dx] : [dx, dz];
  };
  const board = (def.flip ? box.max.y : 0.0016 - box.min.y) * s;   // top of the 1.6 mm board (the model was lifted by -min.y: parts hang below it)
  const mm = s / 1000;
  const p = noParts(); p.half = turn ? [(d * s) / 2, (w * s) / 2] : [(w * s) / 2, (d * s) / 2];
  const [ledW, ledD] = def.ledSize ?? [2, 1.25];
  if (!def.adds?.some(([kind]) => kind === "digit")) p.leds = parts.leds.map((xz, i) => { const [x, z] = pos(xz); return smdLed(def.ledColors?.[i] ?? GREEN, x, board, z, ledW * mm, ledD * mm); });
  if (parts.rgb) {
    const [x, z] = pos(parts.rgb);
    const halo = glow("#ffffff", x, board + 2 * mm, z, 14 * mm);
    const lens = shines(std("#8f8b80", { emissive: new THREE.Color(0, 0, 0), emissiveIntensity: 1.5, roughness: 0.3 })), light = { at: new THREE.Vector3(x, board + 1.6 * mm, z), colour: new THREE.Color(1, 1, 1), level: 0, size: Math.min(2.2 * mm * mm, 0.11) }; lamps.push(light); halo.userData.halo = true;
    add(new THREE.BoxGeometry(1.1 * mm, 0.42 * mm, 1.1 * mm), lens, x, board + 0.24 * mm, z);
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
  if (def.adds) {   // what the design file has no shape for, where the design file puts it
    const q = partsOf({ ...kit, scene: holder }, mm, (x) => (x / 1000 - cx) * s, (y) => (y / 1000 - cz) * s * over, board);
    let pressed = 0; const press = (b: { press: (down: boolean) => void }) => { if (pressed < p.buttons.length) p.buttons[pressed++] = b.press; };   // the first ones are the lab's
    for (const [kind, x, y, turn = 0, w = 3.2, d = 2.5, label = ""] of def.adds) {
      if (kind === "button") press(q.tab(x, y, ...(turn ? [3.2, 4.2] : [4.2, 3.2]) as [number, number], "#1b1c1f"));
      else if (kind === "tact") press(q.tact(x, y, w, label, d, turn));
      else if (kind === "mark") q.mark(x, y, w, d, label.split("|"), turn);
      else if (kind === "side") press(q.side(x, y, turn));
      else if (kind === "mezz") { const [h, n] = label.split("|").map(Number); q.mezz(x, y, turn, w, d, h, n); }
      else if (kind === "usbA") q.usbA(x, y, turn).scale.x *= w;
      else if (kind === "rj45") q.rj45(x, y, turn, label);
      else if (kind === "lcd") q.lcd(x, y, w, d);
      else if (kind === "carrier") q.carrier(x, y, w, d, label.split("|"));
      else if (kind === "piano") p.switches = q.piano(x, y, parts.switches.map(([, z]) => z * 1000 - y));
      else if (kind === "digit") {   // eight wires, eight lights: the design's LEDs are the digit's parts, unless it drives a digit of its own
        const at = (v: number) => (v / 1000 - cx) * s, down = (v: number) => (v / 1000 - cz) * s * over, segs = display({ ...kit, add: (g, m, px, py, pz) => { const o = kit.add(g, m, px, py, pz); holder.add(o); return o; } }, q, at, down, { x, y, w, d, h: 6, size: 7.2, at: [x], box: "#e6e4dc", face: "#4b4e52", off: "#c9c6bd" }, board)[0], led = Array(8).fill(0), hex = Array(8).fill(0);
        p.leds = segs.map((set, i) => (b: number) => { led[i] = b; set(Math.max(led[i], hex[i])); }); p.digits = [segs.map((set, i) => (b: number) => { hex[i] = b; set(Math.max(led[i], hex[i])); })];
      }
      else if (kind === "crystal") q.crystal(x, y, w, d); else if (kind === "chip") q.qfn(x, y, w, label.split("|"), w > 6 ? 18 : 2, d); else if (kind === "oscillator") q.crystal(x, y, 7, 5);
      else if (kind === "sdram") q.so(x, y, 22.2, 10.16, 27, ["ISSI", "IS42S16160G", "SDRAM"], turn, 0.8);
      else if (kind === "dip") p.switches = q.dip(x, y, 4); else q[kind](x, y, turn);
    }
  }
  if (def.ledsAsRgb && p.rgb) {   // led[0..2] are the RGB LED's red, green, blue
    const rgb = p.rgb, ch = [0, 0, 0];
    p.leds = [0, 1, 2].map((k) => (b: number) => { ch[k] = b; rgb(ch[0], ch[1], ch[2]); });
  }
  return p;
}
