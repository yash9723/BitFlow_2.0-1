/**
 * lib/share-cards.ts — what a "Solved X in N tries" card shows (app/u/[username]/solved/[slug]). Same rule as the
 * profile: opted in, adult, not banned, not hidden by reports; plus the problem is solved and not archived. Anyone
 * else gets a 404. Tries are Submits up to the first solve, not Runs and not later Submits.
 */
import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { PRIVACY_SELECT } from "@/lib/privacy";
import { ownerShown } from "@/lib/repo";
import { visibility } from "@/lib/repo-server";
import { problemHref } from "@/lib/problem-href";

export const solvedPath = (username: string, slug: string) => `/u/${username}/solved/${slug}`;

export const solvedCard = cache(async (username: string, slug: string) => {
  const u = await prisma.user.findUnique({
    where: { username: decodeURIComponent(username) },
    select: { id: true, username: true, avatar: true, publicProfile: true, bannedAt: true, ...PRIVACY_SELECT },
  });
  if (!u || !ownerShown(u) || (await visibility("user", u.id, u, null)) !== "shown") return null;
  const q = await prisma.question.findUnique({
    where: { slug: decodeURIComponent(slug) },
    select: { id: true, slug: true, title: true, difficulty: true, learningLevel: true, category: true, archived: true },
  });
  if (!q || q.archived) return null;
  const p = await prisma.userProgress.findUnique({
    where: { userId_problemId: { userId: u.id, problemId: q.id } },
    select: { solved: true, firstSolvedAt: true },
  });
  if (!p?.solved || !p.firstSolvedAt) return null;
  const tries = await prisma.submission.count({
    where: { userId: u.id, problemId: q.id, submissionType: "SUBMIT", createdAt: { lte: p.firstSolvedAt } },
  });
  return {
    username: u.username, avatar: u.avatar,
    title: q.title, difficulty: q.difficulty, href: problemHref(q),
    tries: Math.max(tries, 1), solvedAt: p.firstSolvedAt,
  };
});
