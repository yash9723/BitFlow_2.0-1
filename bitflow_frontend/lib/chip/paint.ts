/** lib/chip/paint.ts — a tile's colours where it's drawn flat: the landing page (components/home/LiveTile.tsx) and share pictures. */
export const FLOOR = "#07100b", LOGIC = "#1b4c2d", REGISTER = "#22496f", CLOCK = "#a07319", GLOW = "92,255,148", ROW_UM = 2.72;
/** A cell's colour when nothing in it changes. */
export const paintOf = (kind: string, clock: boolean) => (clock ? CLOCK : /^e?df|^s(e?)df/.test(kind) ? REGISTER : LOGIC);
