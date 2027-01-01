/**
 * components/iso/xz.ts — a prism lying on its side: a convex outline in the x–z plane, extruded along y. The kit's
 * prisms only stand on the floor; this draws parts that turn about a horizontal axis (a rocker, a lever) in the same
 * style, returning the kit's SolidPaths so solidSvg paints it. Faces are culled and shaded from their true 3D
 * normals: those that face up take the top tone, the rest the kit's four side tones by facing the light.
 * Cheap enough to rebuild every frame for a moving part.
 */
import { cameraOf, iso, pathOf, type Projection, type SolidPaths } from "./iso-kit";

export type XZ = [number, number];
type P3 = [number, number, number];

function hull(points: [number, number][]): [number, number][] {
  const s = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (s.length < 3) return s;
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: [number, number][] = [], hi: [number, number][] = [];
  for (const p of s) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = s.length - 1; i >= 0; i--) { const p = s[i]; while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
  return [...lo.slice(0, -1), ...hi.slice(0, -1)];
}

/** Turn points about a horizontal axis along y through (cx, cz) by `angle` radians (positive lifts +x). */
export const turnXZ = (ring: XZ[], cx: number, cz: number, angle: number): XZ[] =>
  ring.map(([x, z]) => {
    const dx = x - cx, dz = z - cz, c = Math.cos(angle), s = Math.sin(angle);
    return [cx + dx * c - dz * s, cz + dx * s + dz * c];
  });

/** A disc in the x–z plane, centred at (cx, cz), as a ring of n points. */
export const discXZ = (cx: number, cz: number, r: number, n: number): XZ[] =>
  Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * Math.PI * 2), cz + r * Math.sin((i / n) * Math.PI * 2)]);

/** A rounded rectangle in the x–z plane, centred at (cx, cz), w along x and h along z, as a ring. */
export function rectXZ(cx: number, cz: number, w: number, h: number, r = 0, steps = 3): XZ[] {
  const rr = Math.min(r, w / 2, h / 2), out: XZ[] = [];
  const corners: [number, number, number][] = [[cx + w / 2 - rr, cz - h / 2 + rr, -90], [cx + w / 2 - rr, cz + h / 2 - rr, 0], [cx - w / 2 + rr, cz + h / 2 - rr, 90], [cx - w / 2 + rr, cz - h / 2 + rr, 180]];
  for (const [x, z, a0] of corners) {
    const n = rr > 0 ? steps : 0;
    for (let i = 0; i <= n; i++) { const a = ((a0 + (n ? (90 * i) / n : 45)) * Math.PI) / 180; out.push([x + rr * Math.cos(a), z + rr * Math.sin(a)]); }
  }
  return out;
}

/** The prism: ring (convex, in x–z) from y0 to y1. */
export function prismXZ(ring: XZ[], y0: number, y1: number, P: Projection): SolidPaths {
  const { sinA, cosA, sinE, cosE } = cameraOf(P);
  const view: P3 = [cosA * cosE, sinA * cosE, sinE];
  const n = ring.length;
  let area = 0;
  for (let i = 0; i < n; i++) { const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % n]; area += ax * bz - bx * az; }
  const ccw = area > 0;
  const front = ring.map(([x, z]) => iso([x, y1, z], P));
  const back = ring.map(([x, z]) => iso([x, y0, z], P));
  const shades: string[][] = [[], [], [], []], tops: string[] = [];
  const visible = (nv: P3) => nv[0] * view[0] + nv[1] * view[1] + nv[2] * view[2] > 1e-9;
  const put = (nv: P3, d: string) => {
    if (nv[2] > 0.6) { tops.push(d); return; }                 // faces up: the lighter top tone
    const h = Math.hypot(nv[0], nv[1]) || 1;
    const lit = ((nv[0] / h) * -sinA + (nv[1] / h) * cosA + 1) / 2;
    shades[Math.min(3, Math.max(0, Math.floor(lit * 4)))].push(d);
  };
  if (visible([0, 1, 0])) put([0, 1, 0], pathOf(front, true));
  if (visible([0, -1, 0])) put([0, -1, 0], pathOf(back, true));
  const creases: string[] = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, [ax, az] = ring[i], [bx, bz] = ring[j];
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1;
    const nv: P3 = ccw ? [dz / len, 0, -dx / len] : [-dz / len, 0, dx / len];
    if (!visible(nv)) continue;
    put(nv, pathOf([front[i], front[j], back[j], back[i]], true));
    creases.push(pathOf([front[i], front[j]]));
  }
  const outline = pathOf(hull([...front, ...back]), true);
  return { fill: outline, outline, crease: creases.join(""), top: tops.join(""), shades: shades.map((s) => s.join("")) as SolidPaths["shades"] };
}
