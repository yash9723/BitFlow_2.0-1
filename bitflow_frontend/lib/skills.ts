/**
 * lib/skills.ts — verified skills: what a learner can show they can do, from evidence BitFlow graded itself.
 *
 * Evidence is only ever a problem the server graded (UserProgress.solved, set by an accepted SUBMIT) or a
 * passed verified assessment (a timed MockInterview with a skill, lib/interview-server.ts). Nothing
 * self-reported or checked only in the browser counts.
 *
 * A skill or level is offered only when the problem bank can support it: the bank grows and shrinks, and a
 * level nobody can reach (or an assessment that would keep repeating the same two problems) shouldn't exist.
 * Pure; self-check: scripts/skills.check.ts.
 */
import { tierOf, TOPICS, type InterviewProblem, type Tier } from "@/lib/interview";

export type SkillProblem = InterviewProblem;

export interface Skill { id: string; name: string; blurb: string; match: (p: SkillProblem) => boolean }

const topic = (id: string) => TOPICS.find((t) => t.id === id)!.match;
const tagged = (p: SkillProblem, re: RegExp) => p.tags.some((t) => re.test(t));

export const SKILLS: Skill[] = [
  { id: "combinational", name: "Combinational logic", blurb: "Gates, multiplexers, decoders, encoders, parity and comparison.",
    match: (p) => /^combinational$/i.test(p.category) || tagged(p, /^(gates|mux|demux|decoder|encoder|parity|k-map|comparator)$/i) },
  { id: "sequential", name: "Sequential logic", blurb: "Flip-flops, registers, counters and shift registers.",
    match: (p) => /^sequential$/i.test(p.category) || tagged(p, /^(flip-flop|dff|counter|shift-register|register|latch)$/i) },
  // Not the interview topic's matcher: it counts any "one-hot" tag, which also marks encoders and ring counters.
  { id: "fsm", name: "State machines", blurb: "Moore and Mealy machines, sequence detectors, encodings and control logic.",
    match: (p) => /^(state_machine|fsm)$/i.test(p.category) || tagged(p, /^(fsm|moore|mealy|moore-fsm|mealy-fsm|state-machine)$/i) },
  { id: "arithmetic", name: "Arithmetic", blurb: "Adders, comparators, shifters, BCD and multipliers.",
    match: (p) => topic("arithmetic")(p) || tagged(p, /^(bcd|carry|two's-complement)$/i) },
  { id: "memory", name: "Memories", blurb: "FIFOs, SRAM and BRAM behaviour, ROMs and register files.",
    match: (p) => topic("memory")(p) || tagged(p, /^(bram|rom|dual-port)$/i) },
  { id: "protocols", name: "Protocols and interfaces", blurb: "Valid/ready, UART, SPI, I2C, PS/2 and arbitration.",
    match: (p) => topic("protocols")(p) || tagged(p, /^(ps\/2|arbiter|flow-control)$/i) },
  { id: "timing", name: "Timing and CDC", blurb: "Clock-domain crossings, synchronisers, pipelining and Fmax.",
    match: topic("timing") },
  { id: "riscv", name: "RISC-V CPU design", blurb: "Building an RV32I processor, module by module.",
    match: (p) => /^riscv$/i.test(p.category) || tagged(p, /^risc-v$/i) },
  { id: "verification", name: "Verification", blurb: "Testbenches that catch real bugs.",
    match: (p) => p.problemType === "testbench" },
];

export const skillById = (id: string) => SKILLS.find((s) => s.id === id);

export const LEVELS = ["Foundation", "Practitioner", "Advanced"] as const;
export type Level = (typeof LEVELS)[number];
export const isLevel = (s: string): s is Level => (LEVELS as readonly string[]).includes(s);

/** What a practice level takes: solves in the skill, how many at Medium or harder, and at Hard (some without hints). */
export const NEED: Record<Level, { solves: number; medium: number; hard: number; hardNoHints: number }> = {
  Foundation:   { solves: 3,  medium: 0, hard: 0, hardNoHints: 0 },
  Practitioner: { solves: 6,  medium: 2, hard: 0, hardNoHints: 0 },
  Advanced:     { solves: 10, medium: 5, hard: 3, hardNoHints: 2 },
};

/**
 * A verified assessment: two problems at least this hard, in MOCK_MINUTES, both solved to pass. A minimum, not an
 * exact tier: skills are lopsided (combinational is nearly all Easy, with a few Hard), so the paper takes the
 * exact tier when it can and the next harder one when it can't.
 */
export const ASSESSMENT_MIN: Record<Level, Tier> = { Foundation: "Easy", Practitioner: "Medium", Advanced: "Hard" };
export const ASSESSMENT_PROBLEMS = 2;
/** Spare problems beyond one attempt's, so a retake isn't the same paper. */
const SPARE = 2;
const RANK: Record<Tier, number> = { Easy: 0, Medium: 1, Hard: 2 };
const atLeast = (p: SkillProblem, min: Tier) => { const t = tierOf(p.difficulty); return !!t && RANK[t] >= RANK[min]; };
/** Between two attempts at the same skill and level. */
export const RETAKE_HOURS = 24;

/** Counts toward a skill: any graded problem in it. */
export const inSkill = (s: Skill, p: SkillProblem) => tierOf(p.difficulty) !== null && s.match(p);

/**
 * Can be set in an assessment: a Learning Path problem that fits a timed attempt. Arena problems open in their own
 * solver (components/ArenaSolverClient.tsx), which doesn't record the editor timeline yet; capstones are too long;
 * find-the-bug problems stay locked behind their original.
 */
export const assessable = (s: Skill, p: SkillProblem) =>
  inSkill(s, p) && p.learningLevel !== "Arena" && !p.unlockAfter && !p.tags.includes("capstone");

export interface Solve { slug: string; title: string; difficulty: string; solvedAt: string; hints: number }
export interface PassedAssessment { skill: string; level: Level; id: string; at: string }

export interface SkillStatus {
  id: string; name: string; blurb: string;
  pool: number;              // graded problems in the skill
  offered: Level[];          // practice levels the bank can support
  level: Level | null;       // reached by practice
  next: { level: Level; missing: string } | null;
  assessed: Level | null;    // highest passed assessment
  assessments: Level[];      // levels with an assessment the bank can support
  evidence: Solve[];         // the solves that count, newest first
}

type Graded = { tier: Tier | null; hints: number };

function counts(solves: Graded[]) {
  const hard = solves.filter((s) => s.tier === "Hard");
  return {
    solves: solves.length,
    medium: solves.filter((s) => s.tier === "Medium" || s.tier === "Hard").length,
    hard: hard.length,
    hardNoHints: hard.filter((s) => s.hints === 0).length,
  };
}

const reaches = (need: (typeof NEED)[Level], solves: Graded[]) => {
  const c = counts(solves);
  return c.solves >= need.solves && c.medium >= need.medium && c.hard >= need.hard && c.hardNoHints >= need.hardNoHints;
};

function missingFor(need: (typeof NEED)[Level], solves: Graded[]): string {
  const c = counts(solves);
  const parts: string[] = [];
  if (c.solves < need.solves) parts.push(`${need.solves - c.solves} more solved`);
  if (c.medium < need.medium) parts.push(`${need.medium - c.medium} more at Medium or harder`);
  if (c.hard < need.hard) parts.push(`${need.hard - c.hard} more at Hard`);
  if (c.hardNoHints < need.hardNoHints) parts.push(`${need.hardNoHints - c.hardNoHints} Hard without hints`);
  return parts.join(", ");
}

/** The practice levels a pool can support: enough problems overall, at Medium or harder, and at Hard. */
export function offeredLevels(pool: SkillProblem[]): Level[] {
  const all = pool.map((p) => ({ tier: tierOf(p.difficulty), hints: 0 }));
  return LEVELS.filter((l) => reaches(NEED[l], all));
}

/** The assessment levels a pool can support: enough problems at the level's minimum, with spares for retakes. */
export const assessmentLevels = (pool: SkillProblem[]): Level[] =>
  LEVELS.filter((l) => pool.filter((p) => atLeast(p, ASSESSMENT_MIN[l])).length >= ASSESSMENT_PROBLEMS + SPARE);

export function computeSkills(bank: SkillProblem[], solved: Solve[], passed: PassedAssessment[]): SkillStatus[] {
  const bySlug = new Map(bank.map((p) => [p.slug, p]));
  return SKILLS.map((s) => {
    const pool = bank.filter((p) => inSkill(s, p));
    const offered = offeredLevels(pool);
    const evidence = solved.filter((v) => { const p = bySlug.get(v.slug); return !!p && inSkill(s, p); })
      .sort((a, b) => b.solvedAt.localeCompare(a.solvedAt));
    const graded = evidence.map((v) => ({ tier: tierOf(v.difficulty), hints: v.hints }));
    const level = [...offered].reverse().find((l) => reaches(NEED[l], graded)) ?? null;
    const nextLevel = offered.find((l) => LEVELS.indexOf(l) > (level ? LEVELS.indexOf(level) : -1));
    const assessed = [...LEVELS].reverse().find((l) => passed.some((a) => a.skill === s.id && a.level === l)) ?? null;
    return {
      id: s.id, name: s.name, blurb: s.blurb, pool: pool.length, offered, level,
      next: nextLevel ? { level: nextLevel, missing: missingFor(NEED[nextLevel], graded) } : null,
      assessed, assessments: assessmentLevels(pool.filter((p) => assessable(s, p))), evidence,
    };
  });
}

/**
 * The problems for one attempt: different problems at the level's minimum tier or harder. Each pick prefers, in
 * order: unsolved by this learner, then the lowest qualifying tier (so a Foundation paper isn't all Hard).
 * `repeats` names any that had to be a problem they solved before (the report says so).
 */
export function pickAssessment(bank: SkillProblem[], skill: Skill, level: Level, solved: Set<string>,
                               random: () => number = Math.random): { slugs: string[]; repeats: string[] } | null {
  const pool = bank.filter((p) => assessable(skill, p) && atLeast(p, ASSESSMENT_MIN[level]));
  const slugs: string[] = [];
  for (let i = 0; i < ASSESSMENT_PROBLEMS; i++) {
    const left = pool.filter((p) => !slugs.includes(p.slug));
    const fresh = left.filter((p) => !solved.has(p.slug));
    const from = fresh.length ? fresh : left;
    if (!from.length) return null;
    const lowest = Math.min(...from.map((p) => RANK[tierOf(p.difficulty)!]));
    const choice = from.filter((p) => RANK[tierOf(p.difficulty)!] === lowest);
    slugs.push(choice[Math.floor(random() * choice.length)].slug);
  }
  return { slugs, repeats: slugs.filter((s) => solved.has(s)) };
}

/** An attempt passes when every problem was solved inside its window. */
export const assessmentPassed = (results: { solved: boolean }[]) => results.length > 0 && results.every((r) => r.solved);
