/**
 * lib/wave/puzzles.ts — Wave of the Day's puzzles and the judging. SERVER ONLY: puzzles.json holds every answer, so nothing here
 * may be imported by a client component (scripts/check-bundle-leaks.ts looks for it). One puzzle a UTC day, Monday easy to Sunday
 * hard, in a list that is only ever added to: scripts/wave-day.check.ts locks what's in it. After the last one it starts again.
 */
import { CYCLES, read, wave, type Kind, type Puzzle } from "@/lib/wave/game";
import list from "./puzzles.json";

type Row = [kind: Kind, answer: string, par: number, width: number, y: string, inputs: [string, number, string][]];
export const PUZZLES = list as unknown as Row[];
/** How many cycles of y are given. */
export const GIVEN = 4;
/** The day of puzzle 1, a Monday. */
export const FIRST = "2026-12-21";
const DAY = 86_400_000, nibbles = (s: string) => [...s].map((c) => parseInt(c, 16));

export const dayOf = (n: number) => new Date(Date.parse(FIRST) + (n - 1) * DAY).toISOString().slice(0, 10);
export const today = (now = Date.now()) => Math.floor((now - Date.parse(FIRST)) / DAY) + 1;
/** Puzzles can be played from their own day on. */
export const isOut = (n: unknown, now = Date.now()): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= today(now);
const row = (n: number) => PUZZLES[(n - 1) % PUZZLES.length];

/** What a player gets. */
export function puzzle(n: number): Puzzle {
  const [kind, , par, width, y, inputs] = row(n);
  return { n, day: dayOf(n), kind, width, par, shown: nibbles(y).slice(0, GIVEN), inputs: inputs.map(([name, w, v]) => ({ name, width: w, wave: nibbles(v) })) };
}
/** The answer, once its day is over. */
export const answer = (n: number, now = Date.now()): string | null => (n >= 1 && n < today(now) ? row(n)[1] : null);

export type Verdict = { ok: false; error: string } | { ok: true; right: number; gates: number; y: number[] };
/** Run a line until its first wrong cycle. `y` is the true wave as far as the run got, that cycle included, and no further. */
export function judge(n: number, line: string): Verdict {
  const p = puzzle(n), r = read(line, p);
  if (!r.ok) return r;
  const want = nibbles(row(n)[4]), got = wave(r.expr, p), miss = got.findIndex((v, t) => v !== want[t]), right = miss < 0 ? CYCLES : miss;
  return { ok: true, right, gates: r.gates, y: want.slice(0, Math.max(GIVEN, right + 1)) };
}
