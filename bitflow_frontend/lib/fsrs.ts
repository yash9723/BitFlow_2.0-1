/**
 * lib/fsrs.ts — FSRS-5 spaced-repetition scheduler (the open algorithm behind Anki's modern scheduler), with the
 * published default weights. Pure: used by app/api/review (stored CardReview rows) and the Academy flashcard deck
 * (localStorage for signed-out learners). Self-check: scripts/fsrs.check.ts.
 *
 * Grade: 1 Again, 2 Hard, 3 Good, 4 Easy. Target retention 0.9, so the next interval equals the new stability.
 */

export type Grade = 1 | 2 | 3 | 4;

export interface CardState {
  stability: number;   // days until recall probability falls to 90%
  difficulty: number;  // 1 (easy) … 10 (hard)
  reps: number;
  lapses: number;
  lastReview: Date;
  due: Date;
}

const W = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621];
const DECAY = -0.5;
const FACTOR = 19 / 81;            // makes retrievability 0.9 exactly when elapsed = stability
const RETENTION = 0.9;
const MAX_DAYS = 365 * 3;
const DAY = 86_400_000;

const clampD = (d: number) => Math.min(10, Math.max(1, d));
const initDifficulty = (g: Grade) => clampD(W[4] - Math.exp(W[5] * (g - 1)) + 1);

/** Probability of recall after `days` with stability `s`. */
export const retrievability = (days: number, s: number) => Math.pow(1 + FACTOR * days / s, DECAY);

/** Whole days until recall drops to the target retention (at least 1). */
export const intervalDays = (s: number) =>
  Math.min(MAX_DAYS, Math.max(1, Math.round((s / FACTOR) * (Math.pow(RETENTION, 1 / DECAY) - 1))));

/** The state after reviewing `prev` (null = never seen) with `grade` at `now`. */
export function review(prev: CardState | null, grade: Grade, now: Date = new Date()): CardState {
  let s: number, d: number;
  if (!prev) {
    s = W[grade - 1];
    d = initDifficulty(grade);
  } else {
    const elapsed = Math.max(0, (now.getTime() - prev.lastReview.getTime()) / DAY);
    const dPrime = prev.difficulty - W[6] * (grade - 3);
    const damped = prev.difficulty + (dPrime - prev.difficulty) * (10 - prev.difficulty) / 9;
    d = clampD(W[7] * initDifficulty(4) + (1 - W[7]) * damped);   // mean reversion towards "Easy"'s start
    if (elapsed < 1) {
      s = prev.stability * Math.exp(W[17] * (grade - 3 + W[18]));   // same-day review
    } else {
      const r = retrievability(elapsed, prev.stability);
      if (grade === 1) {
        s = Math.min(prev.stability,
          W[11] * Math.pow(prev.difficulty, -W[12]) * (Math.pow(prev.stability + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r)));
      } else {
        const hard = grade === 2 ? W[15] : 1, easy = grade === 4 ? W[16] : 1;
        s = prev.stability * (1 + Math.exp(W[8]) * (11 - prev.difficulty) * Math.pow(prev.stability, -W[9])
          * (Math.exp(W[10] * (1 - r)) - 1) * hard * easy);
      }
    }
  }
  s = Math.max(0.1, s);
  // "Again" comes back in 10 minutes, everything else in whole days.
  const due = grade === 1 ? new Date(now.getTime() + 10 * 60_000) : new Date(now.getTime() + intervalDays(s) * DAY);
  return {
    stability: s, difficulty: d,
    reps: (prev?.reps ?? 0) + 1,
    lapses: (prev?.lapses ?? 0) + (grade === 1 && prev ? 1 : 0),
    lastReview: now, due,
  };
}

/** What each button would schedule, for labels like "Good · 3 d". */
export function preview(prev: CardState | null, now: Date = new Date()): Record<Grade, string> {
  const out = {} as Record<Grade, string>;
  for (const g of [1, 2, 3, 4] as Grade[]) {
    const ms = review(prev, g, now).due.getTime() - now.getTime();
    out[g] = ms < DAY ? `${Math.round(ms / 60_000)} min` : ms < 30 * DAY ? `${Math.round(ms / DAY)} d` : `${(ms / (30 * DAY)).toFixed(1)} mo`;
  }
  return out;
}

export const isGrade = (g: unknown): g is Grade => g === 1 || g === 2 || g === 3 || g === 4;
