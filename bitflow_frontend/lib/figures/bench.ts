/**
 * lib/figures/bench.ts — what every Academy figure from batch 2 on shares: the drawing shorthands bound to one
 * projection, and the base plate on feet with its corner screws, ruler strip and label plate. (The two CMOS rigs
 * predate it and keep their own copies.)
 */
import * as k from "@/components/iso/iso-kit";

export type Style = Parameters<typeof k.solidSvg>[1];
export type LStyle = Parameters<typeof k.lineSvg>[1];
export type DStyle = Parameters<typeof k.dotsSvg>[1];
export interface Layer { id: string; svg: string; live: boolean }

export function bench(P: k.Projection) {
  const at = (p: [number, number, number]) => k.iso(p, P);
  const S = (paths: k.SolidPaths, style: Style = {}) => k.solidSvg(paths, style);
  const L = (d: string, style: LStyle = {}) => k.lineSvg(d, style);
  const D = (points: k.Flat[], style: DStyle = {}) => k.dotsSvg(points, style);
  const circle = (cx: number, cy: number, r: number, n: number, z: number, from = 0) =>
    Array.from({ length: n }, (_, i) => { const a = from + (i / n) * Math.PI * 2; return at([cx + Math.cos(a) * r, cy + Math.sin(a) * r, z]); });
  const byDepth = (pts: [number, number][]) => [...pts].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));

  /** The base plate on four feet, with screws, a ruler strip along the front and a small label plate. */
  function plate(PLATE: k.Plan, { h = 12, foot = 5, strip = 120, ruler = true }: { h?: number; foot?: number; strip?: number; ruler?: boolean } = {}) {
    const out = [`<path class="iso-halo" d="${k.haloOf(PLATE, -h - foot, h, P)}"/>`];
    for (const [x, y] of byDepth(k.corners(PLATE, 20))) {
      out.push(S(k.cylinder(x, y, 7, -h - foot, 1.6, P, 28), { tone: "lo" }));
      out.push(S(k.cylinder(x, y, 5.4, -h - foot + 1.6, foot - 1.6, P, 28), { tone: "mid" }));
    }
    out.push(S(k.slabOf(PLATE, -h, h, P, 8, 1.6), { tone: "mid" }));
    out.push(L(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { tone: "lo" }));
    const screws = k.corners(PLATE, 10);
    out.push(L(screws.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(""), { tone: "lo" }));
    out.push(D(screws.map(([x, y]) => at([x, y, 0])), { size: 0.5 }));
    if (ruler) {
      const rule = { x: PLATE.x + 14, y: PLATE.y + PLATE.d - 13, w: strip, d: 7, r: 1 };
      out.push(S(k.slabOf(rule, 0, 0.6, P, 3), { tone: "lo", crease: "none" }));
      const t = k.topTicks(rule.x + 4, rule.x + rule.w - 4, 4, 5, rule.y + 0.8, 0.6, [2, 3.6], P);
      out.push(L(t.minor, { tone: "lo" }), L(t.major, { tone: "mid" }));
      out.push(D([at([rule.x + 2, rule.y + 3.5, 0.6]), at([rule.x + rule.w - 2, rule.y + 3.5, 0.6])], { size: 0.45 }));
    }
    const label = { x: PLATE.x + PLATE.w - 40, y: PLATE.y + PLATE.d - 28, w: 30, d: 18, r: 1.5 };
    out.push(S(k.slabOf(label, 0, 0.8, P, 4), { tone: "lo", crease: "none" }));
    out.push(L(k.planOutline(k.insetPlan(label, 1.6), 0.8, P, 4), { tone: "faint" }));
    for (const [len, dy] of [[22, 5.5], [16, 9], [19, 12.5]]) out.push(L(k.lineOnTop([label.x + 5, label.y + dy], [label.x + 5 + len, label.y + dy], 0.8, P), { tone: "lo", free: true }));
    out.push(D([at([label.x + 2.6, label.y + 2.6, 0.8]), at([label.x + label.w - 2.6, label.y + label.d - 2.6, 0.8])], { size: 0.45 }));
    return out.join("");
  }

  /** A flanged cylinder standing on z0: a lip at each end, seam arcs on the body, screws round the top. */
  function drum(x: number, y: number, r: number, z0: number, z1: number, { seams = [] as number[], tone = "hi" as k.Tone } = {}) {
    return [
      S(k.cylinder(x, y, r + 3, z0, 3, P, 56, 0.6), { tone: "mid" }),
      S(k.cylinder(x, y, r, z0 + 3, z1 - z0 - 6, P, 64), { tone, crease: "lo", inner: seams.length ? L(seams.map((z) => k.sideArc(x, y, r, z, P, 40)).join(""), { tone: "faint" }) : "" }),
      S(k.cylinder(x, y, r + 3, z1 - 3, 3, P, 56, 0.6), { tone: "mid" }),
      D(circle(x, y, r + 1.5, 10, z1), { size: 0.45 }),
    ].join("");
  }

  /** A sight glass standing on z0..z1; `fill` (0..1) is how full it reads. */
  function glass(x: number, y: number, r: number, z0: number, z1: number, fill: number) {
    const h = (z1 - z0) * Math.min(1, Math.max(0, fill));
    return S(k.cylinder(x, y, r, z0, z1 - z0, P, 24), { tone: "faint", crease: "none" }) +
      (h > 0.3 ? S(k.cylinder(x, y, r - 0.8, z0, h, P, 20), { tone: "hi", crease: "none", lit: true }) : "");
  }
  const collar = (x: number, y: number, r: number, z: number) => S(k.cylinder(x, y, r + 1.4, z, 3, P, 24), { tone: "mid" }) + L(k.ring(x, y, r + 0.4, z + 3, P, 16), { tone: "lo" });

  return { at, S, L, D, circle, byDepth, plate, drum, glass, collar };
}
