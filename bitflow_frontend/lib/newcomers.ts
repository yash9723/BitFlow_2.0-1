/**
 * lib/newcomers.ts — where newcomers stop: of the accounts made in the last weeks, how many did something, submitted an answer, solved one, and
 * came back on another day. Totals only: no names, no ids, nothing about any one person leaves this file. Staff aren't counted.
 * countSteps is pure. Self-check: scripts/newcomers.check.ts.
 */
import { prisma } from "@/lib/prisma";

export interface Step { id: "joined" | "tried" | "submitted" | "solved" | "returned"; label: string; people: number }
/** One thing a person did, and when. */
export interface Did { userId: string; at: Date; kind: "try" | "submit" | "solve" }
const day = (d: Date) => d.toISOString().slice(0, 10);

export function countSteps(joined: { id: string; createdAt: Date }[], did: Did[]): Step[] {
  const since = new Map(joined.map((u) => [u.id, day(u.createdAt)])), tried = new Set<string>(), submitted = new Set<string>(), solved = new Set<string>(), returned = new Set<string>();
  for (const { userId, at, kind } of did) {
    const first = since.get(userId); if (first === undefined) continue;
    tried.add(userId); if (kind !== "try") submitted.add(userId); if (kind === "solve") solved.add(userId); if (day(at) > first) returned.add(userId);
  }
  return [
    { id: "joined", label: "Made an account", people: since.size }, { id: "tried", label: "Ran, opened or saved something", people: tried.size }, { id: "submitted", label: "Submitted an answer", people: submitted.size },
    { id: "solved", label: "Solved a problem", people: solved.size }, { id: "returned", label: "Came back another day", people: returned.size },
  ];
}

export async function newcomers(days: number): Promise<Step[]> {
  const joined = await prisma.user.findMany({ where: { role: "STUDENT", createdAt: { gte: new Date(Date.now() - days * 86_400_000) } }, select: { id: true, createdAt: true } });
  const userId = { in: joined.map((u) => u.id) };      // ponytail: fine for some thousands of newcomers; a daily rollup after that
  const [subs, lessons, projects] = await Promise.all([
    prisma.submission.findMany({ where: { userId }, select: { userId: true, createdAt: true, submissionType: true, accepted: true } }),
    prisma.lessonProgress.findMany({ where: { userId }, select: { userId: true, updatedAt: true } }),
    prisma.project.findMany({ where: { ownerId: userId }, select: { ownerId: true, updatedAt: true } }),
  ]);
  return countSteps(joined, [
    ...subs.map((s): Did => ({ userId: s.userId!, at: s.createdAt, kind: s.submissionType !== "SUBMIT" ? "try" : s.accepted ? "solve" : "submit" })),
    ...lessons.map((l): Did => ({ userId: l.userId, at: l.updatedAt, kind: "try" })), ...projects.map((p): Did => ({ userId: p.ownerId, at: p.updatedAt, kind: "try" })),
  ]);
}
