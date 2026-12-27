/**
 * components/lab/scene/modules.ts — the parts that go beside the board, each on its own small circuit board: screen, speaker,
 * buzzer, servo, shift register, keypad, knob, LED matrix and the robot on its mat. A module is built around the middle of its
 * group, with its pins along the front edge; show() takes what the engine's part reports (lib/lab/parts) and says whether
 * something moved, so the shadows need drawing again.
 */
import * as THREE from "three";
import { SIZE, type ModuleKind } from "@/lib/lab/layout";
import { PARTS } from "@/lib/lab/parts";
import { KEY_FACES } from "@/lib/lab/peripherals";
import { BOXES, MAT, START, TRACK, type RobotView } from "@/lib/lab/parts/robot";
import type { ScreenView } from "@/lib/lab/parts/screen";
import { TOP, canvasTexture, type Kit } from "./kit";

export interface Module {
  /** Where each pin sticks up, from the module's middle. */
  pins: Record<string, THREE.Vector3>;
  show(view: unknown): boolean;
  pickable: THREE.Object3D[];
}

const MASK = "#101418", PIN_H = 0.46;
/** Pins in a black strip along the front edge, named on the board. Returns where to clip on. */
function header(kit: Kit, kind: ModuleKind, z: number, x0 = 0): Record<string, THREE.Vector3> {
  const names = PARTS[kind].pins.map((p) => p.name), gap = 0.42, at = (i: number) => x0 + (i - (names.length - 1) / 2) * gap;
  kit.add(kit.rounded(names.length * gap, 0.16, 0.24, 0.02), kit.plastic("#121315", 0.5), x0, TOP + 0.08, z);
  kit.many(new THREE.BoxGeometry(0.075, PIN_H, 0.075), kit.metal("#d9b65c", 0.25), names.map((_, i) => [at(i), TOP + PIN_H / 2, z]));
  return Object.fromEntries(names.map((n, i) => [n, new THREE.Vector3(at(i), TOP + PIN_H, z)]));
}
const pinNames = (kind: ModuleKind, z: number, x0 = 0) => (ink: { text(s: string, x: number, z: number, size?: number): void; pad(x: number, z: number, w: number): void }) =>
  PARTS[kind].pins.forEach((p, i, all) => { const x = x0 + (i - (all.length - 1) / 2) * 0.42; ink.pad(x, z, 0.24); ink.text(p.name, x, z - 0.24, 0.1); });
const holes = (w: number, d: number): [number, number][] => [[-w / 2 + 0.28, -d / 2 + 0.28], [w / 2 - 0.28, -d / 2 + 0.28]];

export const MODULES: Record<ModuleKind, (kit: Kit) => Module> = {
  screen(kit) {
    const [w] = SIZE.screen, W = 5.1, H = W * 0.75, z = 0.72;
    kit.add(kit.rounded(2.6, 0.12, 1.5, 0.05), kit.plastic("#1b1e22", 0.5), 0, TOP - 0.02, -0.15);
    kit.add(kit.rounded(0.5, 1.1, 0.16, 0.05), kit.plastic("#1b1e22", 0.5), 0, 0.6, -0.42);
    kit.pcb(1.9, 0.7, MASK, [], pinNames("screen", 0.12)).position.z = z - 0.12;
    const pins = header(kit, "screen", z);
    const head = new THREE.Group(); head.position.set(0, 0.42 + H / 2, -0.25); head.rotation.x = -0.2; kit.scene.add(head);
    const put = <M extends THREE.Material>(geo: THREE.BufferGeometry, mat: M, x: number, y: number, dz: number) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, dz); m.castShadow = m.receiveShadow = !mat.transparent; head.add(m); return m; };
    put(kit.rounded(w, H + 0.42, 0.26, 0.1), kit.plastic("#16181b", 0.38), 0, -0.04, -0.14);
    put(new THREE.PlaneGeometry(0.9, 0.11), new THREE.MeshBasicMaterial({ transparent: true, map: canvasTexture(256, 32, (g) => { g.fillStyle = "#8b9490"; g.font = "600 24px sans-serif"; g.textAlign = "center"; g.fillText("BITFLOW", 128, 24); }) }), 0, -H / 2 - 0.13, -0.005);
    const power = new THREE.MeshBasicMaterial({ color: "#1d2b24" }); put(new THREE.CircleGeometry(0.03, 16), power, w / 2 - 0.3, -H / 2 - 0.13, -0.004);
    let data = new Uint8Array(4), tex = new THREE.DataTexture(data, 1, 1), size = "", noted: string | null | undefined;
    const face = new THREE.MeshBasicMaterial({ color: "#0a0d0c", toneMapped: false });
    put(new THREE.PlaneGeometry(W, H), face, 0, 0, 0);
    const back = kit.glow("#ffffff", 0, 0.1, 1.1, 1); back.scale.set(6.4, 2.6, 1);       // what the picture throws on the desk
    const message = (note: string) => canvasTexture(640, 480, (g) => {
      g.fillStyle = "#0a0f16"; g.fillRect(0, 0, 640, 480);
      g.fillStyle = "#5aa9ff"; g.textAlign = "center"; g.font = "700 34px ui-monospace, monospace"; g.fillText("NO SIGNAL", 320, 180);
      g.fillStyle = "#c4d4e6"; g.font = "500 22px ui-monospace, monospace";
      const lines = [""]; for (const word of note.split(" ")) { if ((lines[lines.length - 1] + word).length > 40) lines.push(""); lines[lines.length - 1] += `${word} `; }
      lines.forEach((l, i) => g.fillText(l.trim(), 320, 240 + i * 32));
    });
    const wear = (map: THREE.Texture | null) => { if (face.map && face.map !== tex) face.map.dispose(); face.map = map; face.color.set(map ? "#ffffff" : "#0a0d0c"); face.needsUpdate = true; };
    return {
      pins, pickable: [],
      show(view) {
        const v = view as ScreenView;
        if (v.pixels) {
          if (size !== `${v.w}x${v.h}`) {
            size = `${v.w}x${v.h}`; tex.dispose(); data = new Uint8Array(v.w * v.h * 4).fill(255);
            tex = new THREE.DataTexture(data, v.w, v.h); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearFilter;
          }
          let sum = 0;
          for (let y = 0, i = 0; y < v.h; y++) for (let x = 0, o = (v.h - 1 - y) * v.w * 4; x < v.w; x++, o += 4) { const p = v.pixels[i++]; data[o] = (p >> 4) * 85; data[o + 1] = ((p >> 2) & 3) * 85; data[o + 2] = (p & 3) * 85; sum += p ? 1 : 0; }
          tex.needsUpdate = true;
          if (face.map !== tex) { wear(tex); power.color.set("#2bff88"); noted = null; }
          back.material.opacity = 0.05 + 0.16 * (sum / v.pixels.length);
        } else if (v.note && v.note !== noted) { noted = v.note; wear(message(v.note)); power.color.set("#ffb030"); back.material.opacity = 0.05; }
        return false;
      },
    };
  },

  speaker(kit) {
    const [w, d] = SIZE.speaker, z = d / 2 - 0.3;
    kit.pcb(w, d, MASK, holes(w, d), pinNames("speaker", z));
    const rim = kit.metal("#b9bec4", 0.32), cz = -0.22;
    kit.add(new THREE.CylinderGeometry(0.86, 0.92, 0.22, 48), kit.plastic("#17191c", 0.5), 0, TOP + 0.11, cz);
    const ring = kit.add(new THREE.TorusGeometry(0.84, 0.06, 16, 64), rim, 0, TOP + 0.24, cz); ring.rotation.x = Math.PI / 2;
    const cone = new THREE.Group(); cone.position.set(0, TOP + 0.22, cz); kit.scene.add(cone);
    const shape = [[0.2, 0], [0.3, 0.02], [0.62, 0.16], [0.68, 0.2], [0.74, 0.21], [0.8, 0.17]].map(([x, y]) => new THREE.Vector2(x, y - 0.16));
    const paper = new THREE.Mesh(new THREE.LatheGeometry(shape, 56), new THREE.MeshStandardMaterial({ color: "#24272b", roughness: 0.85, side: THREE.DoubleSide }));
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.24, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2.4), kit.metal("#8f969d", 0.28)); cap.position.y = -0.19;
    paper.receiveShadow = paper.castShadow = cap.castShadow = true; cone.add(paper, cap);
    let phase = 0;
    return {
      pins: header(kit, "speaker", z), pickable: [],
      show(view) {
        const s = (view as { samples: Float32Array }).samples; if (!s?.length) return false;
        let lo = 1, hi = 0; for (const v of s) { if (v < lo) lo = v; if (v > hi) hi = v; }
        phase = 1 - phase; cone.position.y = TOP + 0.22 + (hi - lo) * (phase ? 0.035 : -0.02);
        return false;
      },
    };
  },

  buzzer(kit) {
    const [w, d] = SIZE.buzzer, z = d / 2 - 0.28;
    kit.pcb(w, d, MASK, [], pinNames("buzzer", z));
    const body = kit.add(new THREE.CylinderGeometry(0.5, 0.5, 0.52, 40), kit.plastic("#0f1012", 0.4), 0, TOP + 0.27, -0.24);
    kit.add(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 20), kit.std("#000", { roughness: 1 }), 0, TOP + 0.535, -0.24);
    const ring = kit.glow("#ffd23c", 0, 0.95, -0.24, 1.7); let phase = 0;
    return { pins: header(kit, "buzzer", z), pickable: [], show(view) { const on = (view as number) > 20; ring.material.opacity = on ? 0.35 : 0; body.position.y = TOP + 0.27 + (on ? ((phase = 1 - phase) ? 0.012 : 0) : 0); return false; } };
  },

  servo(kit) {
    const [w, d] = SIZE.servo, z = d / 2 - 0.28, x = 0.32, cz = -0.28;
    kit.pcb(w, d, MASK, holes(w, d), pinNames("servo", z));
    const blue = kit.plastic("#1b52d8", 0.3), white = kit.plastic("#f3f4f4", 0.35);
    kit.add(kit.rounded(1.3, 0.72, 0.62, 0.05), blue, 0, TOP + 0.36, cz); kit.add(kit.rounded(1.8, 0.09, 0.62, 0.03), blue, 0, TOP + 0.52, cz);
    kit.add(new THREE.CylinderGeometry(0.29, 0.29, 0.14, 36), blue, x, TOP + 0.79, cz); kit.add(new THREE.CylinderGeometry(0.11, 0.11, 0.18, 24), white, x, TOP + 0.9, cz);
    const arm = new THREE.Group(); arm.position.set(x, TOP + 1.0, cz); kit.scene.add(arm);
    const blade = new THREE.Mesh(kit.rounded(1.25, 0.08, 0.2, 0.04), white); blade.position.x = 0.45; blade.castShadow = true;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.1, 28), white), screw = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.12, 16), kit.metal("#8e949a")); hub.castShadow = true;
    arm.add(blade, hub, screw);
    let shown = NaN;
    return { pins: header(kit, "servo", z), pickable: [], show(view) { const a = view as number | null; if (a === null || a === undefined || a === shown) return false; shown = a; arm.rotation.y = THREE.MathUtils.degToRad(90 - a); return true; } };
  },

  sr(kit) {
    const [w, d] = SIZE.sr, z = d / 2 - 0.28;
    kit.pcb(w, d, MASK, holes(w, d), (ink) => { pinNames("sr", z, -1)(ink); ink.text("74HC595", 0.95, 0.28, 0.13); for (let i = 0; i < 8; i++) ink.text(`Q${7 - i}`, -1.47 + i * 0.42, -0.28, 0.1); });
    kit.many(new THREE.BoxGeometry(0.07, 0.05, 0.62), kit.metal("#c9ccd1", 0.3), Array.from({ length: 8 }, (_, i) => [0.34 + i * 0.175, TOP + 0.05, 0.05]));
    kit.add(kit.rounded(1.45, 0.2, 0.42, 0.03), kit.plastic("#141619", 0.5), 0.95, TOP + 0.13, 0.05);
    // Q7 on the left, Q0 on the right, like the bits of the number they show.
    const leds = Array.from({ length: 8 }, (_, i) => kit.smdLed("#ff4b3c", -1.47 + (7 - i) * 0.42, TOP, -0.52, 0.22, 0.14));
    return { pins: header(kit, "sr", z, -1), pickable: [], show(view) { leds.forEach((set, i) => set(((view as number) >> i) & 1)); return false; } };
  },

  keypad(kit) {
    const [w, d] = SIZE.keypad, z = d / 2 - 0.28;
    kit.pcb(w, d, MASK, [], pinNames("keypad", z));
    kit.add(kit.rounded(2.4, 0.14, 2.4, 0.06), kit.plastic("#202329", 0.5), 0, TOP + 0.07, -0.28);
    const pickable: THREE.Object3D[] = [];
    const keys = KEY_FACES.map((f, k) => {
      const x = ((k & 3) - 1.5) * 0.55, kz = -0.28 + ((k >> 2) - 1.5) * 0.55, key = new THREE.Group(); key.position.set(x, TOP + 0.2, kz); kit.scene.add(key);
      const cap = new THREE.Mesh(kit.rounded(0.44, 0.14, 0.44, 0.05), kit.plastic((k & 3) === 3 ? "#c8402f" : "#e9ebec", 0.4)); cap.castShadow = cap.receiveShadow = true;
      const label = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ transparent: true, map: canvasTexture(64, 64, (g) => { g.fillStyle = (k & 3) === 3 ? "#fff" : "#1b1e22"; g.font = "700 42px ui-monospace, monospace"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(f, 32, 34); }) }));
      label.rotation.x = -Math.PI / 2; label.position.y = 0.074;
      cap.userData = label.userData = { kind: "key", i: k };
      key.add(cap, label); pickable.push(cap, label);
      return key;
    });
    let held = "";
    return { pins: header(kit, "keypad", z), pickable, show(view) { const v = view as boolean[], now = v.map(Number).join(""); if (now === held) return false; held = now; keys.forEach((k, i) => { k.position.y = TOP + (v[i] ? 0.15 : 0.2); }); return true; } };
  },

  knob(kit) {
    const [w, d] = SIZE.knob, z = d / 2 - 0.28, cz = -0.2, R = 0.62, angle = (v: number) => THREE.MathUtils.degToRad(135 - (v / 255) * 270);
    kit.pcb(w, d, MASK, [], (ink) => { pinNames("knob", z)(ink); for (let i = 0; i <= 10; i++) { const a = angle(i * 25.5); ink.trace([[-Math.sin(a) * R, cz - Math.cos(a) * R], [-Math.sin(a) * (R + 0.09), cz - Math.cos(a) * (R + 0.09)]], 0.03); ink.via(-Math.sin(a) * (R + 0.1), cz - Math.cos(a) * (R + 0.1), 0.025); } });
    kit.add(kit.rounded(0.9, 0.18, 0.9, 0.04), kit.plastic("#15171a"), 0, TOP + 0.09, cz);
    const dial = new THREE.Group(); dial.position.set(0, TOP + 0.4, cz); kit.scene.add(dial);
    const grip = new THREE.Shape(); for (let i = 0; i <= 72; i++) { const a = (i / 72) * Math.PI * 2, r = 0.46 + (i % 3 ? 0 : 0.03); grip[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); }
    const geo = new THREE.ExtrudeGeometry(grip, { depth: 0.42, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }); geo.rotateX(-Math.PI / 2); geo.translate(0, -0.21, 0);
    const body = new THREE.Mesh(geo, kit.plastic("#24282d", 0.4)), top = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.02, 48), kit.metal("#c3c8cd", 0.3)), mark = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.3), kit.std("#ff5a3c", { emissive: new THREE.Color("#ff5a3c"), emissiveIntensity: 0.4 }));
    top.position.y = 0.25; mark.position.set(0, 0.265, -0.22); body.castShadow = true; dial.add(body, top, mark);
    for (const m of [body, top, mark]) m.userData = { kind: "knob" };
    let shown = -1;
    return { pins: header(kit, "knob", z), pickable: [body, top, mark], show(view) { const v = view as number; if (v === shown) return false; shown = v; dial.rotation.y = angle(v); return true; } };
  },

  matrix(kit) {
    const [w, d] = SIZE.matrix, z = d / 2 - 0.28, S = 2.3, P = S / 8, cz = -0.26, y = TOP + 0.42;
    kit.pcb(w, d, MASK, [], pinNames("matrix", z));
    kit.add(kit.rounded(S + 0.06, 0.4, S + 0.06, 0.03), kit.plastic("#0d0e10", 0.4), 0, TOP + 0.2, cz);
    const dots = kit.many(new THREE.CylinderGeometry(P * 0.38, P * 0.38, 0.02, 24), new THREE.MeshBasicMaterial({ toneMapped: false }), Array.from({ length: 64 }, (_, i) => [((i & 7) - 3.5) * P, y, cz + ((i >> 3) - 3.5) * P]));
    dots.castShadow = false;
    const off = new THREE.Color("#2a1512"), on = new THREE.Color("#ff4a2e"), c = new THREE.Color();
    const light = new Uint8Array(64 * 4), tex = new THREE.DataTexture(light, 8, 8); tex.magFilter = tex.minFilter = THREE.LinearFilter;
    kit.flatOnTop(S, S, new THREE.MeshBasicMaterial({ map: tex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.5 }), 0, y + 0.03, cz);
    const paint = (v: number[]) => { v.forEach((b, i) => { const s = Math.sqrt(b); dots.setColorAt(i, c.copy(off).lerp(on, s)); const o = ((7 - (i >> 3)) * 8 + (i & 7)) * 4; light[o] = s * 255; light[o + 1] = s * 60; light[o + 2] = s * 30; light[o + 3] = 255; }); dots.instanceColor!.needsUpdate = true; tex.needsUpdate = true; };
    paint(Array(64).fill(0));
    return { pins: header(kit, "matrix", z), pickable: [], show(view) { paint(view as number[]); return false; } };
  },

  robot(kit) {
    const U = 0.0062, w = MAT.w * U, d = MAT.h * U, X = (x: number) => x * U - w / 2, Z = (y: number) => y * U - d / 2, cz = -0.42, mat = new THREE.Group(); mat.position.z = cz; kit.scene.add(mat);
    const bd = SIZE.robot[1];
    kit.pcb(2.5, 0.7, MASK, [], pinNames("robot", 0.12)).position.z = bd / 2 - 0.4;
    const pins = header(kit, "robot", bd / 2 - 0.28);
    const mesh = <M extends THREE.Material | THREE.Material[]>(to: THREE.Object3D, geo: THREE.BufferGeometry, m: M, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    const paper = mesh(mat, new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ roughness: 0.75, map: canvasTexture(1500, 1000, (g) => {
      const s = 1500 / MAT.w; g.fillStyle = "#e8e6dd"; g.fillRect(0, 0, 1500, 1000);
      g.strokeStyle = "rgba(40,60,80,.12)"; g.lineWidth = 1; for (let x = 0; x <= MAT.w; x += 50) { g.beginPath(); g.moveTo(x * s, 0); g.lineTo(x * s, 1000); g.stroke(); } for (let y = 0; y <= MAT.h; y += 50) { g.beginPath(); g.moveTo(0, y * s); g.lineTo(1500, y * s); g.stroke(); }
      g.strokeStyle = "#17181a"; g.lineWidth = MAT.line * s; g.lineJoin = "round"; g.beginPath(); TRACK.forEach(([x, y], i) => (i ? g.lineTo(x * s, y * s) : g.moveTo(x * s, y * s))); g.closePath(); g.stroke();
      g.save(); g.translate(START.x * s, START.y * s); g.rotate(START.a); g.fillStyle = "#e23d2e"; g.fillRect(-4, -34, 8, 68); g.restore();
      g.fillStyle = "rgba(30,40,50,.55)"; g.font = "600 22px ui-monospace, monospace"; g.fillText("BITFLOW LINE COURSE   1200 × 800 mm", 26, 974);
    }) }), 0, 0.012, 0); paper.rotation.x = -Math.PI / 2; paper.castShadow = false;
    const wall = kit.plastic("#c9ced3", 0.5);
    for (const [ww, wd, x, z] of [[w + 0.16, 0.08, 0, -d / 2 - 0.04], [w + 0.16, 0.08, 0, d / 2 + 0.04], [0.08, d, -w / 2 - 0.04, 0], [0.08, d, w / 2 + 0.04, 0]]) mesh(mat, kit.rounded(ww, 0.24, wd, 0.02), wall, x, 0.12, z);
    for (const b of BOXES) mesh(mat, kit.rounded(b.w * U, 0.5, b.h * U, 0.03), kit.std("#b78b52", { roughness: 0.9 }), X(b.x + b.w / 2), 0.25, Z(b.y + b.h / 2));
    const bot = new THREE.Group(); mat.add(bot);
    const deck = mesh(bot, new THREE.CylinderGeometry(0.44, 0.44, 0.05, 48), kit.plastic("#123a2a", 0.4), 0, 0.2, 0);
    const upper = mesh(bot, new THREE.CylinderGeometry(0.4, 0.4, 0.05, 48), kit.plastic("#101418", 0.4), 0, 0.46, 0);
    for (const [x, z] of [[-0.22, 0.26], [-0.22, -0.26], [0.22, 0.26], [0.22, -0.26]]) mesh(bot, new THREE.CylinderGeometry(0.025, 0.025, 0.24, 10), kit.metal("#d9b65c"), x, 0.33, z);
    mesh(bot, kit.rounded(0.34, 0.05, 0.34, 0.01), kit.plastic("#0b0c0d"), -0.08, 0.51, 0); mesh(bot, kit.rounded(0.46, 0.16, 0.3, 0.04), kit.plastic("#d98b1f", 0.35), -0.08, 0.32, 0);
    const wheels = [-1, 1].map((side) => { const g = new THREE.Group(); g.position.set(0, 0.17, side * 0.4); bot.add(g); const tyre = mesh(g, new THREE.CylinderGeometry(0.17, 0.17, 0.1, 32), kit.std("#141414", { roughness: 0.9 })), rim = mesh(g, new THREE.CylinderGeometry(0.1, 0.1, 0.11, 6), kit.plastic("#f0b429")); tyre.rotation.x = rim.rotation.x = Math.PI / 2; return g; });
    mesh(bot, new THREE.SphereGeometry(0.06, 16, 12), kit.metal("#ccd0d4"), -0.33, 0.06, 0);
    const eyes = kit.metal("#d5d9dd", 0.3), board = mesh(bot, kit.rounded(0.05, 0.24, 0.54, 0.01), kit.plastic("#1c4fb8"), 0.36, 0.62, 0);
    for (const z of [-0.14, 0.14]) { const e = mesh(bot, new THREE.CylinderGeometry(0.1, 0.1, 0.12, 28), eyes, 0.43, 0.62, z), f = mesh(bot, new THREE.CylinderGeometry(0.075, 0.075, 0.125, 24), kit.std("#33383d", { roughness: 0.8 }), 0.433, 0.62, z); e.rotation.z = f.rotation.z = Math.PI / 2; }
    const sensors = [-1, 0, 1].map((k) => { const m = kit.shines(kit.std("#3a1010", { emissive: new THREE.Color("#ff3b2f"), emissiveIntensity: 0 })); mesh(bot, new THREE.BoxGeometry(0.05, 0.03, 0.05), m, 0.4, 0.24, k * 0.12); return m; });
    const parts = [deck, upper, board]; for (const m of parts) m.userData = { kind: "robot" };
    let was = "";
    const show = (view: unknown) => {
      const v = view as RobotView, now = `${v.x.toFixed(1)},${v.y.toFixed(1)},${v.a.toFixed(3)},${v.line}`;
      wheels[0].rotation.z -= v.left * 0.5; wheels[1].rotation.z -= v.right * 0.5;
      if (now === was) return false;
      was = now; bot.position.set(X(v.x), 0.012, Z(v.y)); bot.rotation.y = -v.a;
      sensors.forEach((m, k) => { m.emissiveIntensity = (v.line >> (2 - k)) & 1 ? 2.4 : 0; });
      return true;
    };
    show({ ...START, line: 0, mm: 0, left: 0, right: 0, bumped: false });
    return { pins, show, pickable: parts };
  },
};
/** The robot's mat: from a point on the bench (from the module's middle) to millimetres. */
export const onMat = (x: number, z: number) => ({ x: (x + (MAT.w * 0.0062) / 2) / 0.0062, y: (z + 0.42 + (MAT.h * 0.0062) / 2) / 0.0062 });
