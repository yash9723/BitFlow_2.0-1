/**
 * lib/dashboard.ts — what the dashboard's Today and Workspaces sections show, worked out from data the page already
 * has (the daily challenge, local Academy progress, the Sandbox draft, /api/profile). Pure; self-check:
 * scripts/dashboard.check.ts.
 */

export interface DailyInfo { title: string; href: string; level: string; bonusXp: number; claimedToday: boolean; streak: number; freezes: number }

export interface ResumeState {
  academy: { done: number; total: number; lastTitle: string | null; lastSlug: string | null };
  lab: { solved: number; total: number } | null;
  sandboxModule: string | null;
}

export type ResumeId = "academy" | "lab" | "sandbox" | "arena";
export interface ResumeTarget { id: ResumeId; title: string; detail: string; href: string; pct: number | null }

const pct = (a: number, b: number) => (b > 0 ? Math.round((100 * a) / b) : 0);

/** The three places to pick up from: the Academy, the Board Lab and the Sandbox, each with where you are in it. */
export function resumeTargets(r: ResumeState): ResumeTarget[] {
  const { academy, lab, sandboxModule } = r;
  return [
    { id: "academy", href: academy.lastSlug ? `/academy/${academy.lastSlug}` : "/academy", pct: pct(academy.done, academy.total),
      title: academy.lastTitle ? `Resume “${academy.lastTitle}”` : "Start the Academy",
      detail: `Digital electronics · ${academy.done}/${academy.total} topics` },
    { id: "lab", href: "/lab", pct: lab?.total ? pct(lab.solved, lab.total) : 0,
      title: lab?.solved ? "Back to the Board Lab" : "Start the Board Lab",
      detail: lab ? `Board Lab · ${lab.solved}/${lab.total} lessons` : "Board Lab · hands-on FPGA lessons" },
    { id: "sandbox", href: "/sandbox", pct: null,
      title: sandboxModule ? `Back to ${sandboxModule}` : "Open the Sandbox",
      detail: sandboxModule ? "Your draft in the Sandbox IDE" : "Write and simulate Verilog in the browser" },
  ];
}

export type UpNext =
  | { kind: "loading" }
  | { kind: "daily"; daily: DailyInfo }
  | { kind: "resume"; target: ResumeTarget; daily: DailyInfo | null };

/**
 * The one thing Today leads with: the daily challenge until it's solved (the streak rides on it), then the work most
 * worth resuming — an Academy topic in progress, the Sandbox draft, a started Board Lab, or else the Arena.
 */
export function upNext(daily: DailyInfo | null | undefined, r: ResumeState): UpNext {
  if (daily === undefined) return { kind: "loading" };
  if (daily && !daily.claimedToday) return { kind: "daily", daily };
  const [academy, lab, sandbox] = resumeTargets(r);
  const target =
    r.academy.lastSlug && r.academy.done < r.academy.total ? academy
    : r.sandboxModule ? sandbox
    : r.lab && r.lab.solved > 0 && r.lab.solved < r.lab.total ? lab
    : { id: "arena" as const, title: "Find your next problem in the Arena", detail: "Graded HDL problems with instant feedback", href: "/arena", pct: null };
  return { kind: "resume", target, daily };
}

/** What's at stake on the daily challenge. */
export function streakLine(d: DailyInfo): string {
  if (d.claimedToday) return d.streak > 0 ? `${d.streak}-day streak, safe for today` : "Done for today";
  return d.streak > 0 ? `Solve today to keep your ${d.streak}-day streak` : "Solve it today to start a streak";
}

// ── Workspaces ────────────────────────────────────────────────────────────────

export type WorkspaceGroup = "learn" | "build" | "prove";
export type WorkspaceId = "path" | "academy" | "lab" | "ask" | "sandbox" | "studio" | "storm" | "arena" | "skills" | "ip" | "checks";
export interface Workspace { id: WorkspaceId; group: WorkspaceGroup; name: string; href: string; featured?: boolean; about: string }

export const WORKSPACE_GROUPS: { id: WorkspaceGroup; name: string; line: string }[] = [
  { id: "learn", name: "Learn", line: "Understand it" },
  { id: "build", name: "Build", line: "Design it" },
  { id: "prove", name: "Prove", line: "Show it works" },
];

/** In group order; each group fills one row of four columns (Sandbox is two wide). */
export const WORKSPACES: Workspace[] = [
  { id: "path", group: "learn", name: "Learning path", href: "/learn", about: "One route through every topic, in order" },
  { id: "academy", group: "learn", name: "Academy", href: "/academy", about: "Number systems to state machines, step by step" },
  { id: "lab", group: "learn", name: "Board Lab", href: "/lab", about: "Hands-on lessons on a 3D FPGA board" },
  { id: "ask", group: "learn", name: "Ask BitStorm", href: "/ask", about: "Answers that cite their sources" },
  { id: "sandbox", group: "build", name: "Sandbox IDE", href: "/sandbox", featured: true, about: "Write, simulate and synthesize Verilog in the browser" },
  { id: "studio", group: "build", name: "Studio", href: "/studio", about: "Circuits, state machines and timing to Verilog" },
  { id: "storm", group: "build", name: "BitStorm", href: "/storm", about: "Sweep a design and find its Pareto front" },
  { id: "arena", group: "prove", name: "Arena", href: "/arena", about: "Graded HDL problems, instant feedback" },
  { id: "skills", group: "prove", name: "Verified skills", href: "/skills", about: "Skill levels and signed credentials" },
  { id: "ip", group: "prove", name: "IP library", href: "/ip", about: "Verified Verilog blocks to import" },
  { id: "checks", group: "prove", name: "Checks & CLI", href: "/tokens", about: "Lint, tests and timing from your repo" },
];

export interface WorkspaceData {
  academy: { done: number; total: number };
  lab: { solved: number; total: number } | null;
  sandboxModule: string | null;
  solved: { done: number; total: number } | null;
  skills: { levelled: number; credentials: number } | null;
}

/** A workspace's status line: where you are in it when there's data (live), else what it's for. */
export function workspaceStatus(w: Workspace, d: WorkspaceData): { text: string; live: boolean } {
  const about = { text: w.about, live: false };
  switch (w.id) {
    case "academy": return d.academy.done ? { text: `${d.academy.done}/${d.academy.total} topics done`, live: true } : about;
    case "lab": return d.lab?.solved ? { text: `${d.lab.solved}/${d.lab.total} lessons done`, live: true } : about;
    case "sandbox": return d.sandboxModule ? { text: `Back to ${d.sandboxModule}`, live: true } : about;
    case "arena": return d.solved?.done ? { text: `${d.solved.done} of ${d.solved.total} solved`, live: true } : about;
    case "skills": {
      const s = d.skills;
      if (!s || (!s.levelled && !s.credentials)) return about;
      const parts = [s.levelled && `${s.levelled} skill${s.levelled === 1 ? "" : "s"}`, s.credentials && `${s.credentials} credential${s.credentials === 1 ? "" : "s"}`].filter(Boolean);
      return { text: parts.join(" · "), live: true };
    }
    default: return about;
  }
}

/** The fraction a card's progress meter shows (Arena solved, Academy topics, Board Lab lessons), or null for none. */
export function workspaceProgress(w: Workspace, d: WorkspaceData): number | null {
  if (w.id === "academy") return d.academy.total ? d.academy.done / d.academy.total : null;
  if (w.id === "lab") return d.lab?.total ? d.lab.solved / d.lab.total : null;
  if (w.id === "arena") return d.solved?.total ? d.solved.done / d.solved.total : null;
  return null;
}

// ── First steps (a new account's checklist in place of the status readout) ────────────────────────────────

export interface FirstStep { id: "daily" | "sandbox" | "academy" | "arena"; label: string; href: string; done: boolean }

/** Four first things to do, each done from data the dashboard already has. */
export function firstSteps(d: { daily: DailyInfo | null | undefined; sandboxModule: string | null; academyDone: number; solved: number }): FirstStep[] {
  return [
    { id: "daily", label: "Solve today's daily challenge", href: d.daily?.href ?? "/learn", done: !!d.daily?.claimedToday },
    { id: "sandbox", label: "Run a design in the Sandbox", href: "/sandbox", done: d.sandboxModule !== null },
    { id: "academy", label: "Finish an Academy topic", href: "/academy", done: d.academyDone > 0 },
    { id: "arena", label: "Solve your first Arena problem", href: "/arena", done: d.solved > 0 },
  ];
}

/** Show the checklist while something is left and the account is still new (under three solves). */
export const showFirstSteps = (steps: FirstStep[], solved: number) => solved < 3 && steps.some((s) => !s.done);
