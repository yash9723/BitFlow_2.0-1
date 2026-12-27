/**
 * lib/fab/solid.ts — the whole piece in three dimensions, at every step. The piece is cut into strips wherever some shape has an edge, the recipe is run on each strip
 * (lib/fab/grow.ts), and what comes out is joined into blocks that know the step they appear at and the step they're gone at. So the solid, cut open anywhere, is the slice that
 * lib/fab/recipe.ts makes there, at every step: scripts/fab.check.ts compares them. Pure; the page has it done in lib/fab/solid.worker.ts.
 */
import { Wafer, sized, type Matter, type Slab, type Span } from "./grow";
import { masksAlong, type Piece } from "./piece";
import { METALS, RECIPE } from "./recipe";

/** What the blocks are made of. "hole" isn't a material: it's a hole somebody has just etched into the glass. */
export const KINDS = ["si", "pwell", "nwell", "ntip", "ptip", "n+", "p+", "pad", "stop", "field", "gate", "poly", "spacer", "glass", "tin", "tungsten", "metal", "seal", "resist", "hole"] as const satisfies readonly (Matter | "hole")[];
export type Kind = (typeof KINDS)[number];
/** Numbers a block takes: x0 y0 z0 x1 y1 z1 (µm), its kind, the first step it's there after, and the first it's gone after. */
export const STRIDE = 9;
const NEVER = 99, SPACER = 0.03, HOLES = new Set(["liconetch", ...METALS.map((m) => `viaetch${m.n}`)]);

/** A strip of the piece. Spacers also grow at the ends of a gate, which a single slice can't know: so they're told where. */
class Strip extends Wafer {
  flank(m: Matter, of: Matter) {
    const near = this.under("spacer"), high = Math.max(...this.cols.map((p) => { const l = p[p.length - 1]; return l.m === of ? l.hi : -Infinity; }), this.wall);
    this.cols.forEach((p, i) => { const l = p[p.length - 1]; if (near[i] && l.m !== of && high > l.hi) p.push({ m, lo: l.hi, hi: high }); });
  }
  wall = -Infinity;
}

const joined = (l: Span[]) => sized(l.sort((a, b) => a[0] - b[0]), 0);
/** Blocks for the whole piece. */
export function solidOf(p: Piece): Float32Array {
  const edges = new Set<number>([0, p.h]); for (const [k, shapes] of Object.entries(p.layers)) for (const s of shapes) for (let i = 1; i < s.length; i += 2) for (const d of k === "66/20" ? [-SPACER, 0, SPACER] : [0]) { const y = Math.round(s[i] + d * 1000) / 1000; if (y > 0 && y < p.h) edges.add(y); }
  const ys = [...edges].sort((a, b) => a - b), masks = ys.slice(1).map((y, i) => masksAlong(p, "h", (ys[i] + y) / 2 - 0.0005));
  masks.forEach((m, i) => { const near: Span[] = []; for (let k = i; k >= 0 && ys[i] - ys[k + 1] < SPACER - 1e-6; k--) near.push(...(masks[k]["66/20"] ?? [])); for (let k = i + 1; k < masks.length && ys[k] - ys[i + 1] < SPACER - 1e-6; k++) near.push(...(masks[k]["66/20"] ?? [])); if (near.length) m.spacer = sized(joined(near), SPACER).map(([a, b]): Span => [Math.max(0, a), Math.min(p.w, b)]); });
  const out: number[] = []; let open = new Map<string, number[]>();
  masks.forEach((m, row) => {
    // identical strips give identical blocks: only what ends here is written down
    const done = new Map<string, number[]>(), alive = new Map<string, number>(), w = new Strip(0, p.w, m); w.wall = 0.5062;
    const end = (key: string, born: number, died: number) => { if (died <= born) return; const id = `${key} ${born} ${died}`, old = open.get(id); if (old) { old[4] = ys[row + 1]; done.set(id, old); open.delete(id); } else { const [kind, lo, hi, x0, x1] = key.split(" ").map(Number); done.set(id, [x0, ys[row], lo, x1, ys[row + 1], hi, kind, born, died]); } };
    const look = (n: number, hole: boolean) => {
      const now = new Set<string>(), runs: { s: Slab; from: number }[] = []; const top = hole ? Math.max(...w.cols.map((c) => c[c.length - 1].hi)) : 0;
      let before: { s: Slab; from: number }[] = runs;
      for (let i = 0; i <= w.cols.length; i++) {
        const pile = i < w.cols.length ? w.cols[i] : [], next: { s: Slab; from: number }[] = [], l = pile[pile.length - 1], all = hole && l && l.hi < top - 1e-6 ? [...pile, { m: "hole" as Matter, lo: l.hi, hi: top }] : pile;
        for (const s of all) { const k = before.findIndex((b) => b.s.m === s.m && Math.abs(b.s.lo - s.lo) < 1e-7 && Math.abs(b.s.hi - s.hi) < 1e-7); next.push(k >= 0 ? before.splice(k, 1)[0] : { s: { ...s }, from: w.x[i] }); }
        for (const b of before) now.add(`${KINDS.indexOf(b.s.m as Kind)} ${b.s.lo.toFixed(4)} ${b.s.hi.toFixed(4)} ${b.from} ${w.x[i]}`); before = next;
      }
      for (const [k, born] of alive) if (!now.has(k)) { end(k, born, n); alive.delete(k); } for (const k of now) if (!alive.has(k)) alive.set(k, n);
    };
    look(0, false); RECIPE.forEach((s, i) => { s.run(w); look(i + 1, HOLES.has(s.id)); }); for (const [k, born] of alive) end(k, born, NEVER);
    for (const b of open.values()) out.push(...b); open = done;
  });
  for (const b of open.values()) out.push(...b); return new Float32Array(out);
}

/** The solid cut open along a line, after step `n`: [from, to, lo, hi, kind], in order. What the page shows on the cut, and what the check compares. */
export function cutSolid(b: Float32Array, axis: "h" | "v", at: number, n: number): number[][] {
  const [u, v] = axis === "h" ? [0, 1] : [1, 0], out: number[][] = [];
  for (let i = 0; i < b.length; i += STRIDE) if (b[i + 7] <= n && b[i + 8] > n && b[i + v] <= at && b[i + v + 3] > at) out.push([b[i + u], b[i + u + 3], b[i + 2], b[i + 5], b[i + 6]]);
  return out.sort((p, q) => p[0] - q[0] || p[2] - q[2]);
}

/** Small enough to send: whole nanometres, one column after another. */
export function packed(b: Float32Array): Uint8Array {
  const n = b.length / STRIDE, big = new Int16Array(n * 6), small = new Uint8Array(n * 3); for (let i = 0; i < n; i++) { for (let k = 0; k < 6; k++) big[k * n + i] = Math.round(b[i * STRIDE + k] * 1000); for (let k = 0; k < 3; k++) small[k * n + i] = b[i * STRIDE + 6 + k]; }
  const out = new Uint8Array(big.byteLength + small.byteLength); out.set(new Uint8Array(big.buffer)); out.set(small, big.byteLength); return out;
}
export function unpacked(u: ArrayBuffer): Float32Array {
  const n = u.byteLength / 15, big = new Int16Array(u, 0, n * 6), small = new Uint8Array(u, n * 12), out = new Float32Array(n * STRIDE); for (let i = 0; i < n; i++) { for (let k = 0; k < 6; k++) out[i * STRIDE + k] = big[k * n + i] / 1000; for (let k = 0; k < 3; k++) out[i * STRIDE + 6 + k] = small[k * n + i]; } return out;
}
