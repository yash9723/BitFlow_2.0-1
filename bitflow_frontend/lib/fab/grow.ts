/**
 * lib/fab/grow.ts — a slice of a wafer, and what the machines do to it. The slice is cut into columns wherever some mask has an edge, and a column
 * is a pile of materials. Machines only see what's there: an etch eats what it can from the top until it meets something it can't, resist is
 * what protects a place, and polishing cuts everything at one height. So a wrong recipe gives a wrong chip (scripts/fab.check.ts tries some).
 * Heights are SkyWater's own, in µm, from the bottom of the trenches (metal_stack.svg in the PDK's documentation). Nothing here knows the finished layout.
 */
export type Span = [from: number, to: number];
/** What a mask covers along the slice, by GDS layer ("66/20"). */
export type Masks = Record<string, Span[]>;
export type Matter = "si" | "pwell" | "nwell" | "ntip" | "ptip" | "n+" | "p+" | "pad" | "stop" | "field" | "gate" | "poly" | "spacer" | "glass" | "tin" | "tungsten" | "metal" | "seal" | "resist";
export interface Slab { m: Matter; lo: number; hi: number }
export const SILICON: ReadonlySet<Matter> = new Set<Matter>(["si", "pwell", "nwell", "ntip", "ptip", "n+", "p+"]);
/** The silicon's surface, and the bottom of what's drawn. */
export const SURFACE = 0.3262, FLOOR = -1.2;
const E = 1e-9;

/** Every span made wider on both sides (or narrower), and joined where they meet. */
export function sized(spans: Span[], by: number): Span[] {
  const out: Span[] = []; for (const [a, b] of spans) { const p = a - by, q = b + by, last = out[out.length - 1]; if (q - p <= E) continue; if (last && p <= last[1] + E) last[1] = Math.max(last[1], q); else out.push([p, q]); } return out;
}

export class Wafer {
  /** Column i runs from x[i] to x[i + 1]. */
  readonly x: number[]; cols: Slab[][];
  /** `also`: more places to cut at, for what isn't under a mask's edge. */
  constructor(readonly from: number, readonly to: number, private masks: Masks, also: Span[] = []) {
    const cuts = [from, to]; for (const spans of [...Object.values(masks), also]) for (const s of spans) for (const v of s) if (v > from && v < to) cuts.push(v);
    this.x = cuts.sort((a, b) => a - b).filter((v, i, l) => !i || v - l[i - 1] > 1e-7); this.cols = this.x.slice(1).map(() => [{ m: "si", lo: FLOOR, hi: SURFACE }]);
  }
  /** Which columns a mask's shapes cover. */
  under(...keys: string[]): boolean[] {
    const all = keys.map((k) => this.masks[k] ?? []), at = all.map(() => 0);
    return this.cols.map((_, i) => { const mid = (this.x[i] + this.x[i + 1]) / 2; return all.some((s, k) => { while (at[k] < s.length && s[at[k]][1] <= mid) at[k]++; return at[k] < s.length && s[at[k]][0] <= mid; }); });
  }
  private each(f: (pile: Slab[], i: number) => void) { this.cols.forEach(f); }
  private static top = (p: Slab[]) => p[p.length - 1];
  private static bare = (p: Slab[]) => Wafer.top(p).m !== "resist";

  private level = new Map<Matter, number>();
  /** A film over everything. */
  cover(m: Matter, t: number) { this.level.set(m, Math.max(...this.cols.map((p) => Wafer.top(p).hi)) + t); this.each((p) => { const l = Wafer.top(p); if (l.m === m) l.hi += t; else p.push({ m, lo: l.hi, hi: l.hi + t }); }); }
  /** Oxide that grows out of bare silicon, and eats it as it goes. */
  oxidise(m: Matter, t: number) { this.each((p) => { const l = Wafer.top(p); if (SILICON.has(l.m)) { l.hi -= t; p.push({ m, lo: l.hi, hi: l.hi + t }); } }); }
  /** Resist, light through a mask, and a developer: resist stays where `keep` says. */
  print(keep: boolean[]) { this.each((p, i) => { if (keep[i]) p.push({ m: "resist", lo: Wafer.top(p).hi, hi: Wafer.top(p).hi + 0.6 }); }); }
  strip() { this.each((p) => { if (!Wafer.bare(p)) p.pop(); }); }
  /** Eats these materials from the top down, where there's no resist: until something else is on top, or `deep` is gone. */
  etch(eats: Matter[], deep = Infinity) {
    this.each((p) => { let left = deep; while (p.length && left > E && eats.includes(Wafer.top(p).m)) { const l = Wafer.top(p), d = Math.min(left, l.hi - l.lo); l.hi -= d; left -= d; if (l.hi - l.lo <= E) p.pop(); else break; } });
  }
  /** A film that's then etched straight down until the flat parts are clear: it only stays against the walls of `of`, this wide. */
  flank(m: Matter, of: Matter, wide: number) {
    const wall = this.cols.map((p) => (Wafer.top(p).m === of ? Wafer.top(p) : null));
    this.each((p, i) => {
      if (wall[i]) return; let high = -Infinity;
      for (let k = i - 1; k >= 0 && this.x[i] - this.x[k + 1] < wide - 1e-6; k--) if (wall[k]) { high = wall[k]!.hi; break; }
      for (let k = i + 1; k < this.cols.length && this.x[k] - this.x[i + 1] < wide - 1e-6; k++) if (wall[k]) { high = Math.max(high, wall[k]!.hi); break; }
      if (high > Wafer.top(p).hi) p.push({ m, lo: Wafer.top(p).hi, hi: high });
    });
  }
  /** Cuts everything at one height, or at the top of a film that's there to stop it. The polisher is flat across the whole wafer, so the film counts even where this slice has none left. */
  polish(z: number | Matter) {
    if (typeof z === "string") { const stop = z; z = this.level.get(stop) ?? Infinity; }
    this.each((p) => { while (p.length && Wafer.top(p).lo >= (z as number) - E) p.pop(); if (p.length && Wafer.top(p).hi > (z as number)) Wafer.top(p).hi = z as number; });
  }
  /** Changes silicon into doped silicon down to a depth below the surface. `through`: with enough energy to pass the trenches and films on top; otherwise only bare silicon takes it. */
  implant(m: Matter, deep: number, { through = false, only }: { through?: boolean; only?: boolean[] } = {}) {
    this.each((p, i) => {
      if (!Wafer.bare(p) || (only && !only[i]) || (!through && !SILICON.has(Wafer.top(p).m))) return;
      const z = SURFACE - deep, out: Slab[] = [];
      for (const s of p) { if (!SILICON.has(s.m) || s.hi <= z + E) { out.push(s); continue; } if (s.lo < z - E) out.push({ m: s.m, lo: s.lo, hi: z }); const lo = Math.max(s.lo, z), last = out[out.length - 1]; if (last?.m === m && Math.abs(last.hi - lo) < E) last.hi = s.hi; else out.push({ m, lo, hi: s.hi }); }
      p.splice(0, p.length, ...out);
    });
  }
  /** Where a material is between two heights, all the way: for looking at the result. */
  where(m: Matter | ReadonlySet<Matter>, lo: number, hi: number): Span[] {
    const is = (s: Slab) => (typeof m === "string" ? s.m === m : m.has(s.m)), out: Span[] = [];
    this.cols.forEach((p, i) => { let z = lo; for (const s of p) if (is(s) && s.lo <= z + 1e-6 && s.hi > z) z = s.hi; if (z < hi - 1e-6) return; const last = out[out.length - 1]; if (last && last[1] === this.x[i]) last[1] = this.x[i + 1]; else out.push([this.x[i], this.x[i + 1]]); });
    return out;
  }
  copy(): Slab[][] { return this.cols.map((p) => p.map((s) => ({ ...s }))); }
}
