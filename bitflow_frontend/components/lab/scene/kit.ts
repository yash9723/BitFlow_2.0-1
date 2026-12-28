/**
 * components/lab/scene/kit.ts — what the Board Lab's boards and parts are made of (three.js): materials, circuit boards with
 * their copper and printing, lamps that light the board under them. A kit builds into one group, so a part moves as a whole.
 * Units: the lab board is 12 across; y is up, z towards the viewer. A board's top face is at y = TOP.
 */
import * as THREE from "three";
import type { Lamp } from "@/lib/3d/photo";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export const LED_X = (i: number) => 5.3 - i * 0.9;            // LED 0 on the right
export const DIGIT_X = (d: number) => 4.65 - d * 1.15;         // digit 0 on the right
export const SW_X = (i: number) => -1.9 - i * 1.0;             // switch 0 on the right of the group
export const BTN_X = (i: number) => 4.9 - i * 1.5;
export const FRONT = 2.45, LED_Z = 0.55, DISPLAY_Z = -1.95, CHIP_X = -3.4, CHIP_Z = -0.9, TOP = 0.08;
export const GREEN = "#2bff88", TANG_LED = "#ffb030";
/** Every board is drawn 12 units across. */
export const WIDTH = 12;
const FONT = "ui-monospace, SFMono-Regular, Consolas, monospace";

/** Segments a–g in a digit's top-view coordinates: [x, z, horizontal]. */
export const SEGS: [number, number, boolean][] = [
  [0, -0.5, true], [0.27, -0.25, false], [0.27, 0.25, false], [0, 0.5, true], [-0.27, 0.25, false], [-0.27, -0.25, false], [0, 0, true],
];

export function canvasTexture(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void, srgb = true) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  paint(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
export const glowTexture = () => canvasTexture(64, 64, (g) => {
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.25, "rgba(255,255,255,.45)"); r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
});

/** Text and outlines on a board's top face; `at` maps board units (x, z) to the canvas. */
export function silk(w: number, d: number, paint: (text: (s: string, x: number, z: number, size?: number) => void, at: (x: number, z: number) => [number, number], g: CanvasRenderingContext2D) => void) {
  const W = 1600, H = Math.round((1600 * d) / w);
  return canvasTexture(W, H, (g) => {
    const at = (x: number, z: number): [number, number] => [((x + w / 2) / w) * W, ((z + d / 2) / d) * H];
    g.fillStyle = "rgba(225,240,230,.85)"; g.strokeStyle = "rgba(225,240,230,.5)"; g.lineWidth = 3;
    g.textAlign = "center"; g.textBaseline = "middle";
    paint((s, x, z, size = 24) => { g.font = `600 ${size}px ${FONT}`; g.fillText(s, ...at(x, z)); }, at, g);
  });
}
export const chipLabel = (lines: [string, string]) => canvasTexture(256, 256, (g) => {
  g.fillStyle = "#15181b"; g.fillRect(0, 0, 256, 256);
  g.fillStyle = "rgba(200,210,205,.75)"; g.textAlign = "center";
  g.font = `700 38px ${FONT}`; g.fillText(lines[0], 128, 118);
  g.font = `500 24px ${FONT}`; g.fillText(lines[1], 128, 158);
  g.beginPath(); g.arc(40, 40, 12, 0, Math.PI * 2); g.fill();
});

/** What the engine's views drive on a board. */
export interface Parts {
  leds: ((b: number) => void)[];
  rgb: ((r: number, g: number, b: number) => void) | null;
  digits: ((b: number) => void)[][];
  buttons: ((down: boolean) => void)[];
  switches: ((on: boolean) => void)[];
  /** The chip, when its lid comes off. */
  chip?: { x: number; z: number; size: number; lift(t: number, die?: HTMLCanvasElement): void };
  pickable: THREE.Object3D[];
  /** How far a board from a design file reaches from its middle, to the sides and to the front: its parts at an angle look bigger than they are. */
  half?: [number, number];
}
export const times = <T,>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i));
export const noParts = (): Parts => ({ leds: [], rgb: null, digits: [], buttons: [], switches: [], pickable: [] });

/** Draws a board's face, in board units: its colour, and where it is bare metal. */
export interface Ink {
  /** Printing; `turn` is in quarter turns to the left. */
  text(s: string, x: number, z: number, size?: number, turn?: number): void;
  /** Printed the other way round: the letters are the board showing through a white block. */
  plate(s: string, x: number, z: number, size: number, w: number): void;
  line(points: [number, number][], width?: number): void;
  /** Copper under the solder mask. */
  trace(points: [number, number][], width?: number): void;
  /** Bare gold-plated copper. */
  pad(x: number, z: number, w: number, d?: number): void;
  via(x: number, z: number, r?: number): void;
  box(x: number, z: number, w: number, d: number): void;
}

export type Kit = ReturnType<typeof makeKit>;
export function makeKit(scene: THREE.Object3D, glowTex: THREE.Texture) {
  /** What throws light, for lib/3d/photo.ts; places are the group's own. */
  const lamps: Lamp[] = [];
  const shines = <M extends THREE.Material>(m: M) => { m.userData.shines = true; return m; }, fake = <O extends THREE.Object3D>(o: O) => { o.userData.halo = true; return o; };
  const std = (color: THREE.ColorRepresentation, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...extra });
  /** Moulded plastic with a slight shine. */
  const plastic = (color: THREE.ColorRepresentation, roughness = 0.42) => new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat: 0.3, clearcoatRoughness: 0.4 });
  const metal = (color: THREE.ColorRepresentation, roughness = 0.25) => std(color, { metalness: 1, roughness });
  const shade = <T extends THREE.Mesh>(m: T) => { const mat = m.material as THREE.Material; m.castShadow = m.receiveShadow = !mat.transparent; return m; };
  const add = <M extends THREE.Material>(geo: THREE.BufferGeometry, mat: M, x: number, y: number, z: number) => {
    const m = shade(new THREE.Mesh(geo, mat)); m.position.set(x, y, z); scene.add(m); return m;
  };
  const rounded = (w: number, h: number, d: number, r = 0.05) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, h / 2, w / 2, d / 2));
  /** One shape in many places, drawn at once. */
  const many = (geo: THREE.BufferGeometry, mat: THREE.Material, at: [number, number, number][]) => {
    const m = shade(new THREE.InstancedMesh(geo, mat, at.length)), m4 = new THREE.Matrix4();
    at.forEach(([x, y, z], i) => m.setMatrixAt(i, m4.makeTranslation(x, y, z)));
    m.computeBoundingSphere();
    scene.add(m); return m;
  };
  const flatOnTop = <M extends THREE.Material>(w: number, d: number, mat: M, x: number, y: number, z: number) => {
    const m = add(new THREE.PlaneGeometry(w, d), mat, x, y, z); m.rotation.x = -Math.PI / 2; m.castShadow = false; return m;
  };
  const glow = (color: THREE.ColorRepresentation, x: number, y: number, z: number, size: number) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
    s.position.set(x, y, z); s.scale.set(size, size, 1); scene.add(s); return s;
  };
  /** The pool of light a lamp throws on the board under it. */
  const spill = (color: THREE.ColorRepresentation, x: number, y: number, z: number, size: number) =>
    flatOnTop(size, size, new THREE.MeshBasicMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }), x, y, z);
  /** A small SMD LED: a lens that lights and a halo; returns its brightness setter. */
  const smdLed = (color: string, x: number, y: number, z: number, w: number, d: number, body?: THREE.ColorRepresentation) => {
    const col = new THREE.Color(color);
    const off = body ? new THREE.Color(body) : col.clone().lerp(new THREE.Color("#d9d3c0"), 0.55).multiplyScalar(0.6), mat = shines(std(off, { emissive: col, emissiveIntensity: 0, roughness: 0.3 })), light: Lamp = { at: new THREE.Vector3(x, y + w * 0.9, z), colour: col, level: 0, size: Math.min(w * d, 0.0075) }; lamps.push(light);
    add(new THREE.BoxGeometry(w, w * 0.45, d), mat, x, y + w * 0.22, z);
    const halo = fake(glow(col, x, y + w, z, w * 7)), pool = fake(spill(col, x, y + 0.006, z, w * 9));
    return (b: number) => { light.level = b; mat.emissiveIntensity = b * 1.1; mat.color.copy(off).multiplyScalar(1 - 0.75 * b); halo.material.opacity = b * 0.6; pool.material.opacity = b * 0.5; };
  };
  /** A round LED standing on the board, `r` across; returns a setter for its colour's red, green and blue (0–1). */
  const lamp = (body: THREE.ColorRepresentation, x: number, z: number, r: number) => {
    const mat = new THREE.MeshPhysicalMaterial({ color: body, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.06, emissive: new THREE.Color(0, 0, 0), emissiveIntensity: 0.85, toneMapped: false }); shines(mat);
    const y = TOP, dome = r * 0.75;
    add(new THREE.CylinderGeometry(r * 1.14, r * 1.14, 0.07, 32), mat, x, y + 0.1, z);
    add(new THREE.CylinderGeometry(r, r, dome, 32), mat, x, y + 0.13 + dome / 2, z);
    add(new THREE.SphereGeometry(r, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat, x, y + 0.13 + dome, z);
    const halo = fake(glow("#ffffff", x, y + 0.13 + dome, z, r * 7)), pool = fake(spill("#ffffff", x, y + 0.008, z, r * 11)), light: Lamp = { at: new THREE.Vector3(x, y + 0.2 + dome, z), colour: new THREE.Color(1, 1, 1), level: 0, size: r * r * 0.5 }; lamps.push(light);
    return (red: number, green: number, blue: number) => {
      mat.emissive.setRGB(red, green, blue); halo.material.color.setRGB(red, green, blue); pool.material.color.setRGB(red, green, blue);
      const b = Math.max(red, green, blue); light.level = b; if (b) light.colour.setRGB(red / b, green / b, blue / b); halo.material.opacity = b * 0.7; pool.material.opacity = b * 0.55;
    };
  };
  /** An invisible hit box over a part, so it can be clicked on a model whose meshes are merged. */
  const hitBox = (x: number, y: number, z: number, w: number, h: number, d: number, data: object) => {
    const m = add(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), x, y, z);
    m.userData = data;
    return m;
  };
  /** A chip with gull-wing legs, `n` a side (two sides when `dual`), lettered like a real one. */
  const chip = (x: number, z: number, size: number, n: number, label: [string, string]) => {
    const legs = metal("#c9ccd1", 0.3), pitch = (size * 0.86) / (n - 1), leg = size * 0.09;
    const o = Array.from({ length: n }, (_, k) => (k - (n - 1) / 2) * pitch), out = size / 2 + leg * 0.75;
    many(new THREE.BoxGeometry(pitch * 0.45, 0.04, leg * 1.6), legs, o.flatMap((k) => [[x + k, TOP + 0.03, z - out], [x + k, TOP + 0.03, z + out]] as [number, number, number][]));
    many(new THREE.BoxGeometry(leg * 1.6, 0.04, pitch * 0.45), legs, o.flatMap((k) => [[x - out, TOP + 0.03, z + k], [x + out, TOP + 0.03, z + k]] as [number, number, number][]));
    // The package is a base and a lid; under the lid the die sits on its gold paddle, tied to the legs by bond wires.
    const lid = new THREE.Group(); lid.position.set(x, TOP + 0.15, z); scene.add(lid);
    const body = shade(new THREE.Mesh(rounded(size, 0.22, size, 0.04), plastic("#141619", 0.5))), name = new THREE.Mesh(new THREE.PlaneGeometry(size * 0.94, size * 0.94), new THREE.MeshStandardMaterial({ map: chipLabel(label), roughness: 0.55 }));
    name.rotation.x = -Math.PI / 2; name.position.y = 0.112; name.receiveShadow = true; lid.add(body, name);
    let inside: THREE.Group | null = null;
    /** t: 0 shut, 1 lifted off and set aside. `die`: a picture of what's in there, needed the first time it opens. */
    return { x, z, size, lift(t: number, die?: HTMLCanvasElement) {
      if (die) {
        inside?.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); const mat = m.material as THREE.MeshStandardMaterial | undefined; mat?.map?.dispose(); mat?.dispose(); }); inside?.removeFromParent();
        inside = new THREE.Group(); inside.position.set(x, TOP + 0.05, z); scene.add(inside);
        const ratio = die.width / die.height, h = size * 0.56, w = h * ratio, map = new THREE.CanvasTexture(die); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
        const part = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number, flat = false) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; if (flat) m.rotation.x = -Math.PI / 2; m.receiveShadow = true; inside!.add(m); return m; };
        part(rounded(size * 0.98, 0.05, size * 0.98, 0.03), plastic("#101215", 0.6), 0); part(rounded(size * 0.72, 0.02, size * 0.72, 0.01), metal("#d9b65c", 0.35), 0.03);
        part(rounded(w * 1.06, 0.05, h * 1.05, 0.01), new THREE.MeshPhysicalMaterial({ color: "#39424a", metalness: 0.7, roughness: 0.2, iridescence: 1, iridescenceIOR: 1.6 }), 0.06);
        part(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, toneMapped: false }), 0.087, true);
        const gold = metal("#f0cf7a", 0.25), per = 11;
        for (let side = 0; side < 4; side++) for (let k = 0; k < per; k++) {
          const u = (k / (per - 1) - 0.5) * 0.9, a = side % 2 ? [side === 1 ? w / 2 : -w / 2, u * h] : [u * w, side ? h / 2 : -h / 2], e = side % 2 ? [side === 1 ? size * 0.46 : -size * 0.46, u * size * 0.86] : [u * size * 0.86, side ? size * 0.46 : -size * 0.46];
          part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(a[0], 0.09, a[1]), new THREE.Vector3(a[0] * 0.7 + e[0] * 0.3, 0.2, a[1] * 0.7 + e[1] * 0.3), new THREE.Vector3(e[0], 0.04, e[1])]), 14, 0.008, 5), gold, 0);
        }
      }
      if (inside) inside.visible = t > 0;
      lid.position.set(x - size * 0.95 * t, TOP + 0.15 + Math.sin(Math.min(1, t) * Math.PI * 0.62) * 1.35, z - size * 0.35 * t); lid.rotation.set(0, 0.5 * t, 0.55 * t);
    } };
  };
  /** A printed circuit board centred on the group, with drilled holes, copper and printing. */
  const pcb = (w: number, d: number, mask: string, holes: [x: number, z: number, drill?: number, ring?: number][], draw: (ink: Ink) => void, { round = 0.22, thick = 0.16, copper = "rgba(150,255,205,.13)", gap = "", font = FONT, across = 2048, ink = "232,240,236", nose = [0, 0] } = {}) => {
    const most = globalThis.matchMedia?.("(pointer: coarse)").matches ? Math.min(across, 2048) : across, S = Math.min(most / w, most / 10.8), W = Math.round(w * S), H = Math.round(d * S);
    const colour = document.createElement("canvas"), surface = document.createElement("canvas");
    colour.width = surface.width = W; colour.height = surface.height = H;
    const c = colour.getContext("2d")!, s = surface.getContext("2d")!;     // surface: green is roughness, blue is metalness
    const px = (x: number) => (x + w / 2) * S, pz = (z: number) => (z + d / 2) * S;
    c.fillStyle = mask; c.fillRect(0, 0, W, H); s.fillStyle = "rgb(0,120,0)"; s.fillRect(0, 0, W, H);
    for (const g of [c, s]) { g.textAlign = "center"; g.textBaseline = "middle"; g.lineCap = g.lineJoin = "round"; }
    const gold = (path: (g: CanvasRenderingContext2D) => void) => { c.fillStyle = "#e3bd62"; s.fillStyle = "rgb(0,75,255)"; for (const g of [c, s]) { g.beginPath(); path(g); g.fill(); } };
    draw({
      text(t, x, z, size = 0.15, turn = 0) { c.save(); c.translate(px(x), pz(z)); c.rotate((-turn * Math.PI) / 2); c.fillStyle = `rgba(${ink},.9)`; c.font = `600 ${size * S}px ${font}`; c.fillText(t, 0, 0); c.restore(); },
      plate(t, x, z, size, pw) { c.fillStyle = `rgba(${ink},.94)`; c.beginPath(); c.roundRect(px(x - pw / 2), pz(z - size * 0.62), pw * S, size * 1.24 * S, size * 0.16 * S); c.fill(); c.fillStyle = mask; c.font = `800 ${size * S}px ${font}`; c.fillText(t, px(x), pz(z) + size * 0.04 * S, pw * S * 0.94); },
      line(points, width = 0.02) { c.strokeStyle = `rgba(${ink},.8)`; c.lineWidth = width * S; c.beginPath(); points.forEach(([x, z], i) => (i ? c.lineTo(px(x), pz(z)) : c.moveTo(px(x), pz(z)))); c.stroke(); },
      trace(points, width = 0.035) {
        const line = (g: CanvasRenderingContext2D) => { g.beginPath(); points.forEach(([x, z], i) => (i ? g.lineTo(px(x), pz(z)) : g.moveTo(px(x), pz(z)))); g.lineWidth = width * S; g.stroke(); };
        if (gap) { const own = width; width += 0.045; c.strokeStyle = gap; line(c); width = own; }
        c.strokeStyle = copper; line(c); s.strokeStyle = "rgb(0,88,0)"; line(s);
      },
      pad(x, z, pw, pd = pw) { gold((g) => g.rect(px(x - pw / 2), pz(z - pd / 2), pw * S, pd * S)); },
      via(x, z, r = 0.045) { gold((g) => g.arc(px(x), pz(z), r * S, 0, 7)); c.fillStyle = "#050706"; c.beginPath(); c.arc(px(x), pz(z), r * S * 0.45, 0, 7); c.fill(); },
      box(x, z, bw, bd) { c.strokeStyle = `rgba(${ink},.55)`; c.lineWidth = 0.018 * S; c.strokeRect(px(x - bw / 2), pz(z - bd / 2), bw * S, bd * S); },
    });
    for (const [x, z, , ring = 0.27] of holes) gold((g) => g.arc(px(x), pz(z), ring * S, 0, 7));
    const texture = (canvas: HTMLCanvasElement, srgb: boolean) => {
      const t = new THREE.CanvasTexture(canvas);
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(1 / w, 1 / d); t.offset.set(0.5, 0.5);                    // an extruded shape's texture coordinates are its own x and y
      return t;
    };
    const r = round, shape = new THREE.Shape(), a = w / 2, b = d / 2;
    const [nx, nz] = nose;                                                      // corners cut off on the left, as on a USB stick
    shape.moveTo(-a + (nx || r), -b); shape.lineTo(a - r, -b); shape.absarc(a - r, -b + r, r, -Math.PI / 2, 0, false); shape.lineTo(a, b - r); shape.absarc(a - r, b - r, r, 0, Math.PI / 2, false);
    if (nx) { shape.lineTo(-a + nx, b); shape.lineTo(-a, b - nz); shape.lineTo(-a, -b + nz); shape.closePath(); }
    else { shape.lineTo(-a + r, b); shape.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI, false); shape.lineTo(-a, -b + r); shape.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5, false); }
    for (const [x, z, drill = 0.17] of holes) { const h = new THREE.Path(); h.absarc(x, -z, drill, 0, Math.PI * 2, true); shape.holes.push(h); }
    const surfaceMap = texture(surface, false);
    const face = new THREE.MeshPhysicalMaterial({ map: texture(colour, true), roughnessMap: surfaceMap, metalnessMap: surfaceMap, roughness: 1, metalness: 1, clearcoat: 0.25, clearcoatRoughness: 0.3 });
    const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 10 });
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(geo, [face, std("#857d63", { roughness: 0.85 })]);
    m.position.y = TOP - thick; m.castShadow = m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  /** Little brown and black surface-mount parts, each on its pads: [x, z, turned, black]. */
  const passives = (at: [number, number, boolean?, boolean?][]) => {
    const end = metal("#d5d8dc", 0.35);
    for (const [x, z, turned, black] of at) {
      const l = 0.2, w = 0.1;
      add(new THREE.BoxGeometry(turned ? w : l, 0.07, turned ? l : w), std(black ? "#17181a" : "#a58a62", { roughness: 0.6 }), x, TOP + 0.045, z);
      many(new THREE.BoxGeometry(turned ? w + 0.01 : 0.05, 0.075, turned ? 0.05 : w + 0.01), end, turned ? [[x, TOP + 0.045, z - l / 2], [x, TOP + 0.045, z + l / 2]] : [[x - l / 2, TOP + 0.045, z], [x + l / 2, TOP + 0.045, z]]);
    }
  };
  return { scene, lamps, shines, fake, std, plastic, metal, add, rounded, many, flatOnTop, glow, spill, smdLed, lamp, hitBox, chip, pcb, passives };
}
