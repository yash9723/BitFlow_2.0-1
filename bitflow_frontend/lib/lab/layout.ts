/** lib/lab/layout.ts — where parts stand on the bench, in the 3D scene's units (the lab board is 12 across, z towards the viewer). Pure. */
import { PARTS, type PartKind } from "./parts";

export type ModuleKind = "screen" | "speaker" | "buzzer" | "servo" | "sr" | "keypad" | "knob" | "matrix" | "robot";
/** A part that stands beside the board, rather than on it. */
export const isModule = (kind: PartKind): kind is ModuleKind => !PARTS[kind].onBoard;
/** How much room each takes: across and front to back. */
export const SIZE: Record<ModuleKind, [number, number]> = {
  screen: [5.4, 2], speaker: [2.4, 2.4], buzzer: [1.7, 1.7], servo: [2.5, 1.9], sr: [4, 1.7], keypad: [2.7, 3.1], knob: [1.9, 1.9], matrix: [2.6, 2.9], robot: [8.1, 6.2],
};
/** A part on the bench and where its middle is. */
export interface Placed { id: string; kind: PartKind; x: number; z: number }

/** How far from the board's middle a part may be put, and half the board's size. */
export const REACH = 11, BOARD_HALF = { x: 6, z: 3.6 };
const GAP = 0.45, AIR = 0.15;

/** Is there room for this part here: on the bench, clear of the board and the other parts? */
export function fits(kind: ModuleKind, x: number, z: number, others: Placed[]): boolean {
  const [w, d] = SIZE[kind], clear = (ox: number, oz: number, ow: number, od: number) => Math.abs(x - ox) >= (w + ow) / 2 + AIR || Math.abs(z - oz) >= (d + od) / 2 + AIR;
  return Math.abs(x) <= REACH && Math.abs(z) <= REACH && clear(0, 0, BOARD_HALF.x * 2, BOARD_HALF.z * 2 + 1) && others.every((o) => !isModule(o.kind) || clear(o.x, o.z, ...SIZE[o.kind]));
}
/** The free place nearest to a wish (behind the board when there's none), or null when the bench is full. */
export function findSpot(kind: ModuleKind, others: Placed[], near: { x: number; z: number } = { x: 0, z: -BOARD_HALF.z - 2 }): { x: number; z: number } | null {
  let best: { x: number; z: number } | null = null, least = Infinity;
  for (let x = -REACH; x <= REACH; x += 0.25) for (let z = -REACH; z <= REACH; z += 0.25) {
    const far = Math.hypot(x - near.x, z - near.z);
    if (far < least && fits(kind, x, z, others)) { least = far; best = { x, z }; }
  }
  return best;
}
/** Where a lesson's parts go: in rows behind the board. */
export function arrange(parts: { id: string; kind: PartKind }[]): Placed[] {
  const rows: { id: string; kind: ModuleKind }[][] = [[]];
  let used = 0;
  for (const p of parts) {
    if (!isModule(p.kind)) continue;
    const w = SIZE[p.kind][0] + GAP;
    if (used && used + w > 17) { rows.push([]); used = 0; }
    used += w; rows[rows.length - 1].push({ id: p.id, kind: p.kind });
  }
  let back = -BOARD_HALF.z - 0.9;
  return rows.flatMap((row) => {
    let x = -row.reduce((s, p) => s + SIZE[p.kind][0] + GAP, -GAP) / 2;
    const out = row.map((p) => { const [w, d] = SIZE[p.kind], at = { ...p, x: x + w / 2, z: back - d / 2 }; x += w + GAP; return at; });
    back -= Math.max(0, ...row.map((p) => SIZE[p.kind][1])) + 0.6;
    return out;
  });
}
