/**
 * lib/rank/motion.ts — how a ranking's rows travel (components/rank/RankBoard.tsx). Pure; no DOM.
 *
 *   planMoves(prev, now, you, lead)  one Move per row: the slot it starts in, its own slot, and when it goes
 *   slotTop(i, gapsAfter)            where slot i sits, in px (rows are ROW tall; a zone line adds GAP after its row)
 *   snapshot / parseSnapshot         the order last seen, kept in this browser as short codes, never names
 *
 * The page is always in the server's order. A move is only an offset that ends at zero, so whatever is
 * interrupted, skipped or never played, what's on screen is the real ranking. Self-check: scripts/rank.check.ts.
 */
export const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";      // things arriving
export const EASE_MOVE = "cubic-bezier(0.77, 0, 0.175, 1)";    // one row travelling across the board
export const ROW = 56;
export const GAP = 32;
export const SWAP_MS = 260;            // a row giving way, or the board switching between two rankings
export const MAX_LEAD_MS = 1100;       // your own row, however far it climbs
export const HOLD_MS = 450;            // the order you last saw is held this long before anything moves

export interface Move { key: string; from: number; to: number; delay: number; duration: number; lead: boolean; entering: boolean }

/** A cubic-bezier timing function: progress in time (0..1) to progress in distance. */
export function bezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const at = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0, hi = 1;
    for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (at(x1, x2, mid) < x) lo = mid; else hi = mid; }
    return at(y1, y2, (lo + hi) / 2);
  };
}
export const travel = bezier(0.77, 0, 0.175, 1);        // EASE_MOVE, for numbers that keep step with a travelling row

/** How long your row takes to cross `places`: longer for more, but never slow. */
export const leadMs = (places: number) => Math.min(MAX_LEAD_MS, 380 + 90 * Math.abs(places));

/** The moment (ms) a row travelling from slot `a` to slot `b` in `ms` reaches slot `at`. */
export function passTime(a: number, b: number, at: number, ms: number): number {
  if (a === b) return 0;
  const want = Math.max(0, Math.min(1, (at - a) / (b - a)));
  let lo = 0, hi = 1;
  for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (travel(mid) < want) lo = mid; else hi = mid; }
  return ((lo + hi) / 2) * ms;
}

/**
 * Every row's journey from the order last shown (`prev`) to the order now. With `lead`, your own row travels the whole
 * way and each row it passes gives way as it goes by; without it everyone moves at once (switching boards).
 * Rows that weren't there before fade in where they belong. Rows that left aren't drawn.
 */
export function planMoves(prev: readonly string[], now: readonly string[], you: string | null, lead: boolean): Move[] {
  const here = new Set(now);
  const start = new Map(prev.filter((k, i) => here.has(k) && prev.indexOf(k) === i).map((k, i) => [k, i]));
  const mine = you !== null && start.has(you) ? { from: start.get(you)!, to: now.indexOf(you) } : null;
  const ms = mine ? leadMs(mine.to - mine.from) : 0;
  return now.map((key, to) => {
    const from = start.get(key);
    if (from === undefined) return { key, from: to, to, delay: 0, duration: SWAP_MS, lead: false, entering: true };
    if (lead && mine && mine.from !== mine.to) {
      if (key === you) return { key, from, to, delay: 0, duration: ms, lead: true, entering: false };
      const passed = (from < mine.from) !== (to < mine.to);
      const delay = passed ? Math.max(0, passTime(mine.from, mine.to, from, ms) - SWAP_MS / 2) : 0;
      return { key, from, to, delay: Math.round(delay), duration: SWAP_MS, lead: false, entering: false };
    }
    return { key, from, to, delay: 0, duration: SWAP_MS, lead: false, entering: false };
  });
}

export const slotTop = (i: number, gapsAfter: readonly number[]) => i * ROW + GAP * gapsAfter.filter((n) => n <= i).length;

// ── The order last seen ───────────────────────────────────────────────────────
/** `epoch` is what the ranking counts (a week's Monday; "" for all time): two of them can't be compared. */
export interface Snapshot { epoch: string; order: string[]; values: Record<string, number>; you: string | null; rank: number }
export interface Ranked { key: string; rank: number; value: number; you?: boolean }

/** A short code for a row, so what is kept in the browser holds no names (FNV-1a, 32 bits). */
export function rowCode(key: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
}

export const snapshot = (rows: readonly Ranked[], epoch: string): Snapshot => {
  const me = rows.find((r) => r.you);
  return {
    epoch, order: rows.map((r) => rowCode(r.key)), values: Object.fromEntries(rows.map((r) => [rowCode(r.key), r.value])),
    you: me ? rowCode(me.key) : null, rank: me?.rank ?? 0,
  };
};

/** What localStorage held, or null when there's nothing usable for this `epoch`. */
export function parseSnapshot(text: string | null, epoch: string): Snapshot | null {
  try {
    const s = JSON.parse(text ?? "null") as Partial<Snapshot> | null;
    if (!s || s.epoch !== epoch || !Array.isArray(s.order) || !s.order.every((k) => typeof k === "string") || s.order.length > 200) return null;
    const values = s.values && typeof s.values === "object" ? Object.fromEntries(Object.entries(s.values).filter(([, v]) => Number.isFinite(v))) : {};
    const you = typeof s.you === "string" && Number.isInteger(s.rank) ? s.you : null;
    return { epoch, order: s.order, values, you, rank: you ? s.rank! : 0 };
  } catch { return null; }
}

/** "You moved up 3 places since your last visit, from 7th to 4th.", or null when there is nothing to say. */
export function movedSentence(prev: Snapshot | null, now: Snapshot, ordinal: (n: number) => string): string | null {
  if (!prev?.you || prev.you !== now.you || prev.rank === now.rank) return null;
  const n = Math.abs(prev.rank - now.rank);
  return `You moved ${now.rank < prev.rank ? "up" : "down"} ${n === 1 ? "1 place" : `${n} places`} since your last visit, from ${ordinal(prev.rank)} to ${ordinal(now.rank)}.`;
}
