/**
 * lib/leagues.ts — weekly leagues, the pure rules (client-safe; the database side is lib/leagues-server.ts).
 * A week runs Monday 00:00 UTC to the next (lib/xp.ts weekStart). Learners who earn XP are grouped into cohorts of up
 * to COHORT by tier; when the week ends the top of each cohort moves up a tier and the bottom moves down. Zones
 * shrink with the cohort, so a small cohort never moves everyone. Self-check: scripts/leagues.check.ts.
 */
export const TIERS = ["Copper", "Silicon", "Germanium", "Gallium", "Indium", "Hafnium", "Tantalum", "Tungsten", "Platinum", "Graphene"] as const;
export const TOP = TIERS.length - 1;
export const COHORT = 30;
const UP = 7, DOWN = 5;   // in a full cohort of 30

export const tierName = (t: number) => TIERS[Math.max(0, Math.min(TOP, t))];

/** How many move up and down in a cohort of `size` at `tier`: scaled to the size, at least one stays when 3+. */
export function zones(size: number, tier: number): { up: number; down: number } {
  const up = tier >= TOP || size < 2 ? 0 : Math.min(UP, Math.max(1, Math.floor((size * UP) / COHORT)));
  const down = tier <= 0 || size < 4 ? 0 : Math.min(DOWN, Math.max(1, Math.floor((size * DOWN) / COHORT)));
  return { up, down: Math.min(down, Math.max(0, size - up - 1)) };
}

export type Result = "up" | "down" | "stay";
export interface Entry { userId: string; xp: number; joined: number }

/** Rank a cohort: most XP first, ties to whoever joined first. Nobody moves up on 0 XP. */
export function settle<T extends Entry>(rows: T[], tier: number): (T & { rank: number; result: Result })[] {
  const sorted = [...rows].sort((a, b) => b.xp - a.xp || a.joined - b.joined || a.userId.localeCompare(b.userId));
  const { up, down } = zones(sorted.length, tier);
  return sorted.map((r, i) => ({
    ...r, rank: i + 1,
    result: i < up && r.xp > 0 ? "up" : i >= sorted.length - down ? "down" : "stay",
  }));
}

export const nextTier = (tier: number, result: Result) =>
  Math.max(0, Math.min(TOP, tier + (result === "up" ? 1 : result === "down" ? -1 : 0)));

/** "1st", "2nd", "23rd". */
export function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return `${n}${s}`;
}
