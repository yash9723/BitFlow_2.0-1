/**
 * lib/arena/index.ts — HDL Arena registry
 *
 * Completely independent of lib/problems/index.ts.
 * No learning path, no modules, no XP unlock gates.
 * Problems are looked up by slug only.
 */

import type { ArenaProblem } from "./types";
import { FSM_PROBLEMS } from "./fsm";
// Parked while the problem set is revised (2026-11): verification, formal, timing, practice, combinational,
// sequential and protocol sets. Their files stay; prisma/seed.ts archives their rows.

// ─────────────────────────────────────────────────────────────────────────────
// Flat registry — all arena problems across all categories
// ─────────────────────────────────────────────────────────────────────────────

export const ALL_ARENA_PROBLEMS: ArenaProblem[] = [
  ...FSM_PROBLEMS,
];

/** O(1) slug lookup */
const BY_SLUG = new Map<string, ArenaProblem>(
  ALL_ARENA_PROBLEMS.map((p) => [p.slug, p]),
);


export function getArenaProblemBySlug(slug: string): ArenaProblem | undefined {
  return BY_SLUG.get(slug);
}

// ─────────────────────────────────────────────────────────────────────────────
// Filtered views — used by the Arena hub page
// ─────────────────────────────────────────────────────────────────────────────

