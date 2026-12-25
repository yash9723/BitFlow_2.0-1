/**
 * lib/live/grid.ts — what the live chip's placer and router agree on. The chip is the real SkyWater grid: sites 0.46 µm wide, rows of 2.72 µm,
 * eight horizontal tracks to a row. A point is (site, track); every second row is upside down, as on a real chip, so neighbours share a power rail.
 */
import table from "./pins.json";

export const SITE = 0.46, TRACK = 0.34, PER_ROW = 8;
export interface CellShape { /** For each pin, the points a wire can reach it at: site × 8 + track. */ p: Record<string, number[]>; /** Points the cell's own metal takes. */ x?: number[]; /** Points only this pin's wire may use. */ o?: Record<string, number[]> }
export const SHAPES = table as Record<string, CellShape>;

/** A chip to lay out: each cell's shape, its width in sites and the net on each of its pins; and where the ports are. */
export interface Job {
  /** The whole chip, in sites and tracks, and the part of it the rows fill. */
  w: number; h: number; core: { x: number; y: number; sites: number; rows: number };
  cells: { shape: string; w: number; pins: [name: string, net: number][] }[];
  ports: { net: number; x: number; y: number }[];
  nets: number;
}
/** Where each cell is: its first site within the core, and its row. */
export interface Places { x: Int32Array; row: Int32Array }

/** A point of a cell on the chip. */
export function pointOf(job: Job, x: number, row: number, at: number): number {
  const s = at >> 3, t = at & 7;
  return (job.core.y + row * PER_ROW + (row & 1 ? 7 - t : t)) * job.w + job.core.x + x + s;
}

/** The same dice every time: a design always gives the same chip. */
export function dice(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
