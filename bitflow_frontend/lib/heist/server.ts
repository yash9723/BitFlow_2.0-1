/**
 * lib/heist/server.ts — Silicon Heist on the server: progress, hints, grading and the season board.
 *
 *   overview(viewerId)            challenges with solve counts, first blood and the viewer's progress, plus the board
 *   detail(id, viewerId)          one challenge: public view, unlocked hints, the writeup once solved or the season is over
 *   takeHint(userId, id)          unlock the next hint (costs points off this challenge; not after solving)
 *   submit(userId, id, answer)    grade on the formal backend; the first solve sets points and pays them as XP once
 *
 * Points are the prize minus the hints taken. The board ranks by points, then by who got there first; first blood
 * is read from solve times, never stored. Names follow the public-boards rule: under-18s show as "Student xxxx".
 */
import { prisma } from "@/lib/prisma";
import { publicRead } from "@/lib/public-cache";
import { formalOnBackend } from "@/lib/backend";
import { awardXp } from "@/lib/xp";
import { checkAchievements } from "@/lib/achievements-server";
import { PRIVACY_SELECT, publicName } from "@/lib/privacy";
import { CHALLENGES, SEASONS, challengeById, publicView, starterFor } from "@/lib/heist/challenges";
import { isDivision, judgeDivision } from "@/lib/heist/famous";
import { jobsFor, met, missMessage } from "@/lib/heist/grade";
import type { Challenge } from "@/lib/heist/types";

const RANKED_USER = { role: { not: "ADMIN" }, bannedAt: null };
const hintCost = (ch: Challenge, used: number) => ch.hints.slice(0, used).reduce((s, h) => s + h.cost, 0);
export const seasonOver = (season: number, now = Date.now()) =>
  now >= Date.parse(SEASONS.find((s) => s.id === season)?.endsAt ?? "9999-01-01");

async function solvedRows(ids: string[]) {
  return prisma.heistSolve.findMany({
    where: { challengeId: { in: ids }, solvedAt: { not: null }, user: RANKED_USER },
    orderBy: { solvedAt: "asc" },
    select: { userId: true, challengeId: true, points: true, solvedAt: true, user: { select: { id: true, username: true, ...PRIVACY_SELECT } } },
  });
}

export interface BoardRow { rank: number; name: string; points: number; solved: number; firstBloods: number; you: boolean }

/** For a visitor (no viewer) this comes from the cache, lib/public-cache.ts. */
export const overview = (viewerId: string | null, season: number = SEASONS[SEASONS.length - 1].id) =>
  viewerId ? overviewFor(viewerId, season) : publicRead("people", ["heist", String(season)], () => overviewFor(viewerId, season));
async function overviewFor(viewerId: string | null, season: number = SEASONS[SEASONS.length - 1].id) {
  const list = CHALLENGES.filter((c) => c.season === season);
  const [rows, mine] = await Promise.all([
    solvedRows(list.map((c) => c.id)),
    viewerId ? prisma.heistSolve.findMany({ where: { userId: viewerId } }) : Promise.resolve([]),
  ]);
  const mineBy = new Map(mine.map((m) => [m.challengeId, m]));
  const first = new Map<string, string>();                      // challengeId -> userId of first blood
  for (const r of rows) if (!first.has(r.challengeId)) first.set(r.challengeId, r.userId);

  const byUser = new Map<string, { name: string; points: number; solved: number; firstBloods: number; last: number }>();
  for (const r of rows) {
    const u = byUser.get(r.userId) ?? { name: publicName(r.user, viewerId), points: 0, solved: 0, firstBloods: 0, last: 0 };
    u.points += r.points; u.solved += 1; u.last = Math.max(u.last, r.solvedAt!.getTime());
    if (first.get(r.challengeId) === r.userId) u.firstBloods += 1;
    byUser.set(r.userId, u);
  }
  const board: BoardRow[] = [...byUser.entries()]
    .sort(([, a], [, b]) => b.points - a.points || a.last - b.last)
    .slice(0, 100)
    .map(([id, u], i) => ({ rank: i + 1, name: u.name, points: u.points, solved: u.solved, firstBloods: u.firstBloods, you: id === viewerId }));

  const challenges = list.map((c) => {
    const m = mineBy.get(c.id);
    const { source: _source, brief: _brief, ...card } = publicView(c);
    return {
      ...card,
      solves: rows.filter((r) => r.challengeId === c.id).length,
      firstBlood: first.has(c.id),
      you: m ? { solved: !!m.solvedAt, points: m.points, hintsUsed: m.hintsUsed } : null,
    };
  });
  return { season: SEASONS.find((s) => s.id === season)!, challenges, board };
}

/** How many have solved each challenge. The same for everyone, and all a visitor's page needs. */
const solveCounts = () => publicRead("people", ["heist-solves"], async () => Object.fromEntries((await prisma.heistSolve.groupBy({
  by: ["challengeId"], where: { solvedAt: { not: null }, user: RANKED_USER }, _count: { _all: true },
})).map((g) => [g.challengeId, g._count._all])));

export async function detail(id: string, viewerId: string | null) {
  const ch = challengeById(id);
  if (!ch) return null;
  const [mine, solves] = await Promise.all([
    viewerId ? prisma.heistSolve.findUnique({ where: { userId_challengeId: { userId: viewerId, challengeId: id } } }) : null,
    solveCounts().then((all) => all[id] ?? 0),
  ]);
  const used = mine?.hintsUsed ?? 0;
  const solved = !!mine?.solvedAt;
  return {
    challenge: publicView(ch),
    starter: starterFor(ch),
    hints: ch.hints.slice(0, used).map((h) => h.text),
    you: mine ? { solved, points: mine.points, hintsUsed: used, attempts: mine.attempts } : null,
    worth: ch.points - hintCost(ch, used),
    solves,
    writeup: solved || seasonOver(ch.season) ? ch.writeup : null,
  };
}

export async function takeHint(userId: string, id: string): Promise<{ hints: string[]; worth: number } | { error: string }> {
  const ch = challengeById(id);
  if (!ch) return { error: "No such challenge." };
  const row = await prisma.heistSolve.upsert({
    where: { userId_challengeId: { userId, challengeId: id } },
    create: { userId, challengeId: id },
    update: {},
  });
  if (row.solvedAt) return { error: "You've solved this one already." };
  // Claim the next hint only if nobody else (another tab) took it first.
  if (row.hintsUsed < ch.hints.length) {
    await prisma.heistSolve.updateMany({ where: { id: row.id, hintsUsed: row.hintsUsed, solvedAt: null }, data: { hintsUsed: row.hintsUsed + 1 } });
  }
  const used = Math.min(ch.hints.length, (await prisma.heistSolve.findUnique({ where: { id: row.id } }))!.hintsUsed);
  return { hints: ch.hints.slice(0, used).map((h) => h.text), worth: ch.points - hintCost(ch, used) };
}

export type SubmitResult =
  | { solved: true; points: number; firstSolve: boolean; writeup: string }
  | { solved: false; message: string }
  | { error: string; status?: number };

export async function submit(userId: string, id: string, answer: string): Promise<SubmitResult> {
  const ch = challengeById(id);
  if (!ch) return { error: "No such challenge.", status: 404 };
  const plan = jobsFor(ch, answer);
  if ("error" in plan) return { error: plan.error, status: 400 };
  const sum = isDivision(ch) ? judgeDivision(answer) : null;
  if (sum && "error" in sum) return { error: sum.error, status: 400 };

  const row = await prisma.heistSolve.upsert({
    where: { userId_challengeId: { userId, challengeId: id } },
    create: { userId, challengeId: id, attempts: 1 },
    update: { attempts: { increment: 1 } },
  });

  if (sum) return { solved: false, message: sum.miss };
  for (const job of plan.jobs) {
    const res = await formalOnBackend(job.design, job.harness, "bmc", job.depth);
    if (res.status !== 200) return { error: "The checker is busy or unreachable. Try again in a minute.", status: 503 };
    if (!met(job, res.data)) return { solved: false, message: missMessage(job, res.data) };
  }

  if (row.solvedAt) return { solved: true, points: row.points, firstSolve: false, writeup: ch.writeup };
  const points = ch.points - hintCost(ch, row.hintsUsed);
  const claimed = await prisma.heistSolve.updateMany({ where: { id: row.id, solvedAt: null }, data: { solvedAt: new Date(), points } });
  if (claimed.count === 1) {
    await awardXp(userId, points, `heist:${id}`);
    await checkAchievements(userId);   // the Heist achievements; never throws
  }
  return { solved: true, points, firstSolve: claimed.count === 1, writeup: ch.writeup };
}
