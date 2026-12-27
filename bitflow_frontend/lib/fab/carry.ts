/**
 * lib/fab/carry.ts — taking a chip along to /fab. From /live: its cells and what they're wired to, for this tab; the fab lays it out again. From a finished layout: three pieces
 * of it, kept in this browser until the next chip, because the layout itself is gone once its page is closed.
 */
import { loadGds } from "@/lib/gds/load";
import type { Shown } from "@/lib/live/worker";
import { TALL, WIDE, cutOut, goodSpot, type Piece } from "./piece";
import type { Design } from "./run";

export const FROM_LIVE = "fab:design";
export function designOf(c: Shown): Design {
  const clocked = c.io && Object.values(c.io).some((p) => p.bits[0] === c.tile.ports.clk[0]);
  return { name: c.name, cells: c.tile.cells.map(([kind, drive, , , ...nets]) => [kind, drive, ...nets]), ports: c.io, nets: c.tile.nets - 2, clock: clocked ? c.tile.ports.clk[0] : null };
}

const PIECES = "fab:pieces";
/** Cuts three good places out of a finished layout and keeps them. */
export async function keepPieces(url: string, name: string): Promise<void> {
  const { gds: g } = await loadGds(url), [x, y] = goodSpot(g), b = g.cells[g.top].box, at = (u: number, v: number): [number, number] => [b[0] + 8 + u * Math.max(0, b[2] - b[0] - WIDE - 16), b[1] + 8 + v * Math.max(0, b[3] - b[1] - TALL - 16)];
  localStorage.setItem(PIECES, JSON.stringify([[x, y], at(0.25, 0.7), at(0.75, 0.3)].map(([u, v]) => cutOut(g, name, u, v))));
}
export function keptPieces(): Piece[] {
  try { const l = JSON.parse(localStorage.getItem(PIECES) ?? "[]"); return Array.isArray(l) ? l.filter((p) => p && typeof p.w === "number" && p.w > 0 && p.w < 100 && p.h > 0 && p.h < 100 && p.layers && Object.keys(p.layers).length) : []; } catch { return []; }
}
