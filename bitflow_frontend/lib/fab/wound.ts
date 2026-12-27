/**
 * lib/fab/wound.ts — the wires of a live chip as blocks for lib/fab/scene.ts, with what one speck of dust did to them: a hole is really cut out of the metal, and extra metal is
 * really there. The heights are SkyWater's. Pure.
 * Metal above the damaged layer is only a ghost, or it would hide what happened.
 */
import { SURFACE } from "./grow";
import { METALS } from "./recipe";
import type { Picture, Wound } from "./run";
import { kindOf } from "./scene";

const CUTS = 48, PLUG = 0.075;
export const heightOf = (layer: number) => METALS[layer].z + METALS[layer].t / 2;
export function wiresOf(p: Picture, w: Wound | null): Float32Array {
  const out: number[] = [], put = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, kind: number) => { if (x1 - x0 > 1e-4 && y1 - y0 > 1e-4) out.push(x0, y0, z0, x1, y1, z1, kind, 0, 99); };
  const K = { wire: kindOf("wire"), rail: kindOf("rail"), hot: kindOf("hot"), warm: kindOf("warm"), blob: kindOf("blob"), ghost: kindOf("ghost"), via: kindOf("tungsten") }, first = w?.nets.find((n) => n > 1), look = (net: number, m: number) => (w && net > 1 && w.nets.includes(net) ? (net === first ? K.hot : K.warm) : w && m > w.layer ? K.ghost : net < 2 ? K.rail : K.wire);
  p.metal.forEach((l, m) => {
    const { z, t } = METALS[m]; for (let i = 0; i < l.length; i += 5) {
      const [net, x0, y0, x1, y1] = l.slice(i, i + 5), k = look(net, m); if (!w || w.kind !== "missing" || w.layer !== m || Math.hypot(Math.max(x0 - w.x, 0, w.x - x1), Math.max(y0 - w.y, 0, w.y - y1)) >= w.r) { put(x0, y0, z, x1, y1, z + t, k); continue; }
      const a = Math.max(y0, w.y - w.r), b = Math.min(y1, w.y + w.r); put(x0, y0, z, x1, a, z + t, k); put(x0, b, z, x1, y1, z + t, k);
      for (let c = 0; c < CUTS; c++) { const u = a + ((b - a) * c) / CUTS, v = a + ((b - a) * (c + 1)) / CUTS, half = Math.sqrt(Math.max(0, w.r ** 2 - ((u + v) / 2 - w.y) ** 2)); put(x0, u, z, Math.min(x1, w.x - half), v, z + t, k); put(Math.max(x0, w.x + half), u, z, x1, v, z + t, k); }
    }
  });
  for (let i = 0; i < p.vias.length; i += 4) { const [net, m, x, y] = p.vias.slice(i, i + 4), k = look(net, m + 1); put(x - PLUG, y - PLUG, METALS[m].z + METALS[m].t, x + PLUG, y + PLUG, METALS[m + 1].z, k === K.wire || k === K.rail ? K.via : k); }
  if (w?.kind === "extra") { const { z, t } = METALS[w.layer]; for (let n = 0; n < 9; n++) for (let c = 0; c < CUTS; c++) { const r = w.r * Math.sqrt(1 - (n / 9) ** 2) * (n ? 0.98 : 1), u = w.y - r + (2 * r * c) / CUTS, v = u + (2 * r) / CUTS, far = Math.sqrt(Math.max(0, r ** 2 - ((u + v) / 2 - w.y) ** 2)), rough = (q: number) => (n ? 1 - 0.1 * (0.5 + 0.5 * Math.sin(q * 5.1 + c * 0.42 + n * 1.3)) * Math.min(1, n / 3) : 1); put(w.x - far * rough(1), u, z - 0.004, w.x + far * rough(2), v, z + t * (1.02 + (n / 9) * 0.62), K.blob); } }      // a lump, as wide as the speck where it touches the wires
  put(-1, -1, -1.2, p.w + 1, p.h + 1, SURFACE, kindOf("si")); put(-1, -1, SURFACE, p.w + 1, p.h + 1, METALS[3].z + METALS[3].t + 0.35, kindOf("glass")); return new Float32Array(out);
}
