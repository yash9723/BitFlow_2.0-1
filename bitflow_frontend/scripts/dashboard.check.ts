/**
 * scripts/dashboard.check.ts — self-check for lib/dashboard.ts (npx tsx scripts/dashboard.check.ts).
 */
import assert from "node:assert/strict";
import { WORKSPACES, WORKSPACE_GROUPS, resumeTargets, streakLine, upNext, workspaceProgress, workspaceStatus, type DailyInfo, type ResumeState, type WorkspaceData } from "../lib/dashboard";

const daily = (o: Partial<DailyInfo> = {}): DailyInfo => ({ title: "Gray counter", href: "/problems/gray", level: "Intermediate", bonusXp: 20, claimedToday: false, streak: 5, freezes: 1, ...o });
const r = (o: Partial<ResumeState> = {}): ResumeState => ({
  academy: { done: 3, total: 23, lastTitle: "Flip-flops", lastSlug: "flip-flops" }, lab: { solved: 2, total: 17 }, sandboxModule: "pipe_adder", ...o,
});

// Up next: loading, then the daily until it's solved, then what to resume, in order.
assert.equal(upNext(undefined, r()).kind, "loading");
assert.equal(upNext(daily(), r()).kind, "daily");
const after = (rs: ResumeState) => { const u = upNext(daily({ claimedToday: true }), rs); assert.equal(u.kind, "resume"); return u.kind === "resume" ? u.target.id : null; };
assert.equal(after(r()), "academy");
assert.equal(after(r({ academy: { done: 23, total: 23, lastTitle: "X", lastSlug: "x" } })), "sandbox");
assert.equal(after(r({ academy: { done: 0, total: 23, lastTitle: null, lastSlug: null }, sandboxModule: null })), "lab");
assert.equal(after(r({ academy: { done: 0, total: 23, lastTitle: null, lastSlug: null }, sandboxModule: null, lab: { solved: 0, total: 17 } })), "arena");
assert.equal(after(r({ academy: { done: 0, total: 23, lastTitle: null, lastSlug: null }, sandboxModule: null, lab: null })), "arena");
assert.equal(upNext(null, r()).kind, "resume");   // no challenge today: straight to resuming

// Resume tiles: the three places, with honest progress.
const tiles = resumeTargets(r());
assert.deepEqual(tiles.map((t) => t.id), ["academy", "lab", "sandbox"]);
assert.equal(tiles[0].href, "/academy/flip-flops");
assert.equal(tiles[0].pct, 13);
assert.equal(tiles[1].detail, "Board Lab · 2/17 lessons");
assert.equal(tiles[2].title, "Back to pipe_adder");
assert.equal(resumeTargets(r({ academy: { done: 0, total: 0, lastTitle: null, lastSlug: null }, lab: null, sandboxModule: null }))[0].pct, 0);

// Streak stakes.
assert.equal(streakLine(daily()), "Solve today to keep your 5-day streak");
assert.equal(streakLine(daily({ streak: 0 })), "Solve it today to start a streak");
assert.equal(streakLine(daily({ claimedToday: true })), "5-day streak, safe for today");

// Workspaces: every group fills exactly one row of four columns (Sandbox counts two).
for (const g of WORKSPACE_GROUPS) {
  const cols = WORKSPACES.filter((w) => w.group === g.id).reduce((n, w) => n + (w.featured ? 2 : 1), 0);
  assert.equal(cols, 4, `${g.id} fills ${cols} columns`);
}
assert.equal(new Set(WORKSPACES.map((w) => w.href)).size, WORKSPACES.length);
const data: WorkspaceData = { academy: { done: 7, total: 23 }, lab: { solved: 3, total: 17 }, sandboxModule: "pipe_adder", solved: { done: 45, total: 133 }, skills: { levelled: 2, credentials: 1 } };
const ws = (id: string) => WORKSPACES.find((w) => w.id === id)!;
assert.deepEqual(workspaceStatus(ws("academy"), data), { text: "7/23 topics done", live: true });
assert.deepEqual(workspaceStatus(ws("sandbox"), data), { text: "Back to pipe_adder", live: true });
assert.deepEqual(workspaceStatus(ws("arena"), data), { text: "45 of 133 solved", live: true });
assert.deepEqual(workspaceStatus(ws("skills"), data), { text: "2 skills · 1 credential", live: true });
assert.deepEqual(workspaceStatus(ws("skills"), { ...data, skills: { levelled: 0, credentials: 0 } }), { text: ws("skills").about, live: false });
assert.deepEqual(workspaceStatus(ws("storm"), data), { text: ws("storm").about, live: false });
const empty: WorkspaceData = { academy: { done: 0, total: 23 }, lab: null, sandboxModule: null, solved: null, skills: null };
for (const w of WORKSPACES) assert.equal(workspaceStatus(w, empty).live, false, `${w.id} isn't live with no data`);
assert.equal(workspaceProgress(ws("arena"), data), 45 / 133);
assert.equal(workspaceProgress(ws("storm"), data), null);
assert.equal(workspaceProgress(ws("lab"), empty), null);

console.log("dashboard.check: ok");

// First steps: done from existing data; shown only to new accounts with something left.
import { firstSteps, showFirstSteps } from "../lib/dashboard";
const fresh = firstSteps({ daily: daily(), sandboxModule: null, academyDone: 0, solved: 0 });
if (fresh.map((s) => s.done).some(Boolean) || fresh[0].href !== "/problems/gray" || !showFirstSteps(fresh, 0)) throw new Error("fresh account: all four to do, daily links to the challenge");
const all = firstSteps({ daily: daily({ claimedToday: true }), sandboxModule: "m", academyDone: 1, solved: 1 });
if (!all.every((s) => s.done) || showFirstSteps(all, 1)) throw new Error("all done: hidden");
if (showFirstSteps(fresh, 3)) throw new Error("three solves: an experienced account never sees it");
if (firstSteps({ daily: null, sandboxModule: null, academyDone: 0, solved: 0 })[0].href !== "/learn") throw new Error("no daily: link to the learning path");
console.log("dashboard.check (first steps): ok");
