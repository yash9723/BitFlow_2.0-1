/**
 * lib/bench/server.ts — BitFlow Bench on the server. Nobody's AI key ever comes here: people run a model themselves
 * (`bitflow bench run`, cli/bitflow.mjs) and this grades what it wrote.
 *   begin(userId, model)        make a run, or carry on with it: the tasks still to answer, as prompts
 *   answer(userId, id, task, a) grade one answer; the first one counts. Says only how many are answered, never what passed
 *   board(viewerId)             finished runs, best first
 * The tasks are in tasks.enc.json, readable only with BENCH_KEY. Without it the public samples stand in (version 0).
 */
import { createDecipheriv } from "node:crypto";
import { buggy, extract, interval, lockstep, prompt, twin, type BenchTask } from "@/lib/bench/bench";
import { SAMPLES } from "@/lib/bench/samples";
import file from "@/lib/bench/tasks.enc.json";
import { designPolicyViolation, gradeTestbench, sentinelPassed, simulate, testbenchPolicyViolation } from "@/lib/grading";
import { PRIVACY_SELECT, publicName } from "@/lib/privacy";
import { prisma } from "@/lib/prisma";
import { publicRead } from "@/lib/public-cache";

export const MAX_ANSWER = 60_000;
const MODEL = /^[A-Za-z0-9][A-Za-z0-9 ._:/+-]{1,59}$/;
type Loaded = { version: number; tasks: BenchTask[] };
let loaded: Loaded | null = null;
export function bench(): Loaded {
  if (loaded) return loaded;
  const key = process.env.BENCH_KEY?.trim();
  if (!key) return (loaded = { version: 0, tasks: SAMPLES.flatMap((t) => (t.group === "write" ? [t, twin(t)] : [t])) });
  const d = createDecipheriv("aes-256-gcm", Buffer.from(key, "base64url"), Buffer.from(file.iv, "base64"));
  d.setAuthTag(Buffer.from(file.tag, "base64"));
  return (loaded = { version: file.version, tasks: JSON.parse(Buffer.concat([d.update(Buffer.from(file.data, "base64")), d.final()]).toString("utf8")) });
}

/** Does this reply do the job? Throws only when the simulator can't be reached. */
export async function grade(t: BenchTask, reply: string): Promise<boolean> {
  const code = extract(reply.slice(0, MAX_ANSWER));
  if (!/\bmodule\b/.test(code)) return false;
  if (t.group === "test") return !testbenchPolicyViolation(code) && (await gradeTestbench({ starterCode: t.ref, mutants: JSON.stringify(t.mutants) }, code)).accepted;
  const tb = lockstep(t);
  if (designPolicyViolation(code, [tb]) || (t.group === "debug" && code === buggy(t))) return false;
  const r = await simulate(code, tb);
  return sentinelPassed(r.success, r.stdout ?? "");
}

export type Part = "write" | "twin" | "test" | "debug";
const partOf = (t: BenchTask): Part => (t.id.endsWith("-twin") ? "twin" : t.group);
const PARTS: Part[] = ["write", "twin", "test", "debug"];
export const totals = () => Object.fromEntries(PARTS.map((p) => [p, bench().tasks.filter((t) => partOf(t) === p).length])) as Record<Part, number>;
type Answers = Record<string, { a: string; ok: boolean }>;
type Row = { id: string; write: number | null; twin: number | null; test: number | null; debug: number | null; finishedAt: Date | null };
const scores = (r: Row) => (r.finishedAt ? { write: r.write!, twin: r.twin!, test: r.test!, debug: r.debug! } : null);

export async function begin(userId: string, model: string) {
  const name = model.trim().replace(/\s+/g, " "), { version, tasks } = bench();
  if (!MODEL.test(name)) return { error: "A model's name is 2 to 60 letters, digits, spaces and . _ : / + -" };
  const run = await prisma.benchRun.upsert({ where: { userId_version_model: { userId, version, model: name } }, create: { userId, version, model: name, answers: "{}" }, update: {} });
  if (run.removedAt) return { error: "This run was removed by BitFlow." };
  const done = JSON.parse(run.answers) as Answers;
  return { id: run.id, model: name, version, total: tasks.length, scores: scores(run), of: totals(), left: tasks.filter((t) => !done[t.id]).map((t) => ({ id: t.id, prompt: prompt(t) })) };
}

export async function answer(userId: string, id: string, taskId: string, reply: string) {
  const { version, tasks } = bench(), t = tasks.find((x) => x.id === taskId), mine = { id, userId, version, removedAt: null };
  const before = t && (await prisma.benchRun.findFirst({ where: mine, select: { answers: true } }));
  if (!before) return { error: "There's no such run or task." };
  // Answered already? Then nothing is simulated again.
  const ok = !(JSON.parse(before.answers) as Answers)[taskId] && (await grade(t, reply)), kept = extract(reply.slice(0, MAX_ANSWER)).slice(0, 20_000);
  for (let tries = 0; tries < 5; tries++) {
    const run = await prisma.benchRun.findFirstOrThrow({ where: mine }), all = JSON.parse(run.answers) as Answers;
    if (!all[taskId]) all[taskId] = { a: kept, ok };
    const n = Object.keys(all).length, done = n === tasks.length, got = (p: Part) => tasks.filter((x) => partOf(x) === p && all[x.id]?.ok).length;
    const sum = done ? { write: got("write"), twin: got("twin"), test: got("test"), debug: got("debug"), finishedAt: run.finishedAt ?? new Date() } : {};
    // Written only if no other answer came in between.
    const { count } = await prisma.benchRun.updateMany({ where: { ...mine, answers: run.answers }, data: { answers: JSON.stringify(all), ...sum } });
    if (count) return { answered: n, total: tasks.length, scores: done ? scores({ ...run, ...sum } as Row) : null, of: totals() };
  }
  throw new Error("this run is being changed from somewhere else");
}

/** For a visitor (no viewer) this comes from the cache, lib/public-cache.ts. */
export const board = (viewerId: string | null) =>
  viewerId ? boardFor(viewerId) : publicRead("people", ["bench", String(bench().version)], () => boardFor(viewerId));
async function boardFor(viewerId: string | null) {
  const { version } = bench(), of = totals(), n = of.write + of.test + of.debug;
  // ponytail: 200 finished runs a version; past that, store the total and let the database order by it.
  const runs = await prisma.benchRun.findMany({
    where: { version, finishedAt: { not: null }, removedAt: null, user: { bannedAt: null } }, take: 200,
    select: { id: true, model: true, write: true, twin: true, test: true, debug: true, finishedAt: true, user: { select: { id: true, username: true, role: true, ...PRIVACY_SELECT } } },
  });
  const rows = runs.map((r) => {
    const right = r.write! + r.test! + r.debug!, house = r.user.role === "ADMIN";
    return { id: r.id, model: r.model, house, by: house ? "BitFlow" : publicName(r.user, viewerId), at: r.finishedAt!.toISOString(), right, percent: Math.round((100 * right) / n), range: interval(right, n).map(Math.round), ...scores(r)! };
  }).sort((a, b) => b.right - a.right || b.twin - a.twin || a.at.localeCompare(b.at));
  return { version, of, n, rows };
}
export type Board = Awaited<ReturnType<typeof board>>;
