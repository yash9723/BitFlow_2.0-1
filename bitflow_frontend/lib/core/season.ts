/**
 * lib/core/season.ts — the Core League's calendar and scores. Pure (server and browser). A season is eight weeks from a
 * Monday 00:00 UTC. Every CPU is timed on all eight programs when it enters, and one more of them counts each week, so
 * the board moves every Monday without anyone entering again. Self-check: scripts/race.check.ts.
 */
import { RACE_PROGRAMS } from "@/lib/core/race-programs";
import type { RaceProgram } from "@/lib/core/race";

export const WEEKS = RACE_PROGRAMS.length;
const FIRST = Date.UTC(2026, 11, 21), WEEK = 7 * 86_400_000;
/** Raise this when the programs, the clock measurement or its tools change: older entries can't be compared then. */
export const RULES = 1;

export interface Season { id: number; week: number; startsAt: string; endsAt: string; nextAt: string | null }

export function seasonAt(now = Date.now()): Season {
  const weeks = Math.max(0, Math.floor((now - FIRST) / WEEK)), id = Math.floor(weeks / WEEKS) + 1, start = FIRST + (id - 1) * WEEKS * WEEK, week = (weeks % WEEKS) + 1;
  return { id, week, startsAt: new Date(start).toISOString(), endsAt: new Date(start + WEEKS * WEEK).toISOString(), nextAt: week < WEEKS ? new Date(start + week * WEEK).toISOString() : null };
}

/** A season's programs in the order they start to count: each season begins somewhere else in the list. */
export const programsOf = (season: number): RaceProgram[] => RACE_PROGRAMS.map((_, i) => RACE_PROGRAMS[(i + (season - 1) * 3) % WEEKS]);

/** How many of a season's programs count at `now`: all of them once it's over. */
export const counting = (season: number, now = Date.now()) => { const s = seasonAt(now); return season < s.id ? WEEKS : season > s.id ? 0 : s.week; };

export interface Measured { cycles: Record<string, number>; mhz: number; areaUm2: number }
export type BoardId = "time" | "area" | "balance";
export const BOARDS: { id: BoardId; name: string; unit: string; about: string }[] = [
  { id: "time", name: "Fastest", unit: "µs", about: "Time to run every program so far: clock cycles times the clock period." },
  { id: "area", name: "Smallest", unit: "µm²", about: "Silicon area on SkyWater's 130 nm process, without the memories." },
  { id: "balance", name: "Best balance", unit: "µs·mm²", about: "Time multiplied by area. Being twice as fast is worth being twice as big." },
];

export interface Score { time: number; area: number; balance: number; total: number }
/** Lower is better on every board. Cycles over MHz is microseconds. */
export function score(m: Measured, programs: readonly { id: string }[]): Score {
  const total = programs.reduce((n, p) => n + (m.cycles[p.id] ?? Infinity), 0), time = total / m.mhz;
  return { total, time, area: m.areaUm2, balance: (time * m.areaUm2) / 1e6 };
}

/** BitFlow's own CPUs, measured the same way: something to beat from the first day. They hold no places. */
export interface House extends Measured { id: string; name: string; about: string }
export const HOUSE: House[] = [
  { id: "house-single", name: "BitFlow single-cycle", about: "One instruction every cycle, and one long path to fit in it.", mhz: 68.5, areaUm2: 59420.74,
    cycles: { sum: 6684, sort: 3282, matrix: 8640, crc: 6809, sieve: 8805, list: 5578, fib: 7156, life: 9984 } },
  { id: "house-multi", name: "BitFlow multi-cycle", about: "Five short steps for every instruction.", mhz: 126.6, areaUm2: 64340.46,
    cycles: { sum: 33419, sort: 16409, matrix: 43199, crc: 34044, sieve: 44024, list: 27889, fib: 35779, life: 49919 } },
  { id: "house-pipeline", name: "BitFlow pipeline", about: "Five stages at once, with forwarding. Loads and taken branches cost extra.", mhz: 124.3, areaUm2: 71198.28,
    cycles: { sum: 12619, sort: 5081, matrix: 12215, crc: 10316, sieve: 14331, list: 7625, fib: 11679, life: 10837 } },
];
