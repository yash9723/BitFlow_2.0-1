/**
 * lib/3d/boardlook.ts — what a board from KiCad is made of. The export knows shapes and colours, but calls everything rough metal. Its parts wear the few colours of KiCad's library, so each colour
 * says what it is: black plastic, tinned legs, gold pins, white and brown ceramic. The board itself gets its maker's lacquer, which lets the copper under it shimmer through.
 */
import * as THREE from "three";

export interface Look { /** The lacquer. */ mask: string; /** The printing. */ print?: string; /** Bare copper: gold unless it's tinned. */ tinned?: boolean; /** How much the lacquer hides: 0.86 unless given. */ clear?: number;
  /** Parts whose plastic isn't black, or that come without a colour: the part's name, its colour, and how metallic and rough it is. */ paint?: [part: RegExp, colour: string, metal?: number, rough?: number][] }
/** KiCad's colours, as red, green and blue from 0 to 1, and what they really are: colour, metal, roughness. */
const PARTS: [rgb: [number, number, number], colour: string | null, metal: number, rough: number][] = [
  [[0.148, 0.145, 0.145], "#131518", 0, 0.44], [[0.082, 0.086, 0.094], "#0e1012", 0, 0.3], [[0.25, 0.262, 0.281], "#26292d", 0, 0.46], [[0.824, 0.82, 0.781], "#c9ccd0", 1, 0.3], [[0.859, 0.738, 0.496], "#eab65c", 1, 0.25], [[0.895, 0.891, 0.813], "#ece7da", 0, 0.42],
  [[0.379, 0.27, 0.215], "#7a5238", 0, 0.42], [[0.691, 0.664, 0.598], "#b9ab90", 0, 0.5], [[0.7038, 0.27048, 0.0828], "#c97a46", 1, 0.32], [[0.672, 0.686, 0.757], "#c6cad2", 1, 0.34], [[0.507, 0.507, 0.507], "#9da1a6", 1, 0.36],
];
/** `nameOf`: what KiCad called a mesh, which is lost on the way into three.js. */
export function dress(model: THREE.Object3D, look: Look, nameOf: (m: THREE.Object3D) => string) {
  const made = new Map<string, THREE.Material>(), srgb = new THREE.Color();
  model.traverse((o) => {
    const x = o as THREE.Mesh; if (!x.isMesh) return; const name = nameOf(x), was = x.material as THREE.MeshStandardMaterial, part = /_soldermask$/i.test(name) ? "mask" : /_silkscreen$/i.test(name) ? "print" : /_PCB$/.test(name) ? "core" : /_(copper|pad|via|track)s?$/i.test(name) ? "copper" : "part"; x.castShadow = x.receiveShadow = true;
    if (part === "print") { x.castShadow = false; x.renderOrder = 2; } if (part === "mask") x.renderOrder = 1;
    const paint = look.paint?.find(([re]) => re.test(name)), key = `${was.uuid}${paint?.[0] ?? ""}`; let m = made.get(key) as THREE.MeshStandardMaterial | undefined; if (!m) {
      m = was.clone(); made.set(key, m); if (part === "mask") { m.color.set(look.mask); m.metalness = 0; m.roughness = 0.32; m.transparent = true; m.opacity = look.clear ?? 0.86; m.depthWrite = true; } else if (part === "print") { m.color.set(look.print ?? "#e6ecee"); m.metalness = 0; m.roughness = 0.7; m.transparent = true; m.opacity = 0.97; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; } else if (part === "copper") { m.color.set(look.tinned ? "#d2cdbd" : "#eab65c"); m.metalness = 1; m.roughness = look.tinned ? 0.36 : 0.27; } else if (part === "core") { m.color.set("#5d5a3a"); m.metalness = 0; m.roughness = 0.75; }
      else { srgb.copy(was.color).convertLinearToSRGB(); let best = 9, k = -1; PARTS.forEach(([c], i) => { const d = Math.hypot(c[0] - srgb.r, c[1] - srgb.g, c[2] - srgb.b); if (d < best) { best = d; k = i; } }); if (best < 0.09) { const [, colour, metal, rough] = PARTS[k]; if (colour) m.color.set(colour); m.metalness = metal; m.roughness = rough; } else { m.metalness = 0; m.roughness = 0.4; } if (paint && (paint[2] ? m.color.r + m.color.g + m.color.b > 0.2 : m.metalness === 0)) { m.color.set(paint[1]); m.metalness = paint[2] ?? 0; m.roughness = paint[3] ?? 0.42; } }
    } x.material = m;
  });
}
