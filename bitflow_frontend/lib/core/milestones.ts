/**
 * lib/core/milestones.ts — the two class milestones that come after the CPU itself: racing it, and making it better.
 * (The CPU's six steps are ordinary problems, so a class assigns those as they are.) Both are read from the Core League's
 * entries, which the server measured: nothing a browser sends can tick them. Pure; self-check: scripts/kit.check.ts.
 */
import { RACE_PROGRAMS } from "@/lib/core/race-programs";
import { score, type Measured } from "@/lib/core/season";

export type MilestoneId = "race" | "improve";
/** How much faster or smaller than your own first entry counts as better. Rewriting the same logic moves the clock by about 5%. */
export const BETTER = 0.1;
export const MILESTONES: { slug: MilestoneId; title: string }[] = [
  { slug: "race", title: "Enter a working CPU in the Core League" },
  { slug: "improve", title: `Make it ${BETTER * 100}% faster or ${BETTER * 100}% smaller than your first entry` },
];

export interface EntryFacts extends Measured { rules: number; createdAt: Date }

/** When a learner reached each milestone, from their entries oldest first. Only entries measured under the same rules are compared. */
export function reached(entries: readonly EntryFacts[]): Partial<Record<MilestoneId, Date>> {
  const first = new Map<number, ReturnType<typeof score>>();
  const out: Partial<Record<MilestoneId, Date>> = entries.length ? { race: entries[0].createdAt } : {};
  for (const e of entries) {
    const now = score(e, RACE_PROGRAMS), was = first.get(e.rules);
    if (!was) first.set(e.rules, now);
    else if (now.time <= was.time * (1 - BETTER) || now.area <= was.area * (1 - BETTER)) { out.improve = e.createdAt; break; }
  }
  return out;
}
