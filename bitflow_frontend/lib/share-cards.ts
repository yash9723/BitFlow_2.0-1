/**
 * lib/share-cards.ts — what a "Solved X in N tries" card shows (app/u/[username]/solved/[slug]/[key]). Same rule as
 * the profile: opted in, adult, not banned, not hidden by reports; plus the problem is solved and not archived.
 * The link carries a key signed for that user and problem, so a card exists only once its owner shares it: nobody
 * can look up which problems someone solved, or in how many tries, by guessing URLs. Anyone else gets a 404.
 * Tries are the failed Submits before the first solve, plus that one; unknown (null) without an accepted Submit.
 *
 * Env: SHARE_SECRET (or JWT_SECRET / JWT_PRIVATE_KEY): rotating it breaks the links already shared.
 */
import crypto from "crypto";
import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { PRIVACY_SELECT } from "@/lib/privacy";
import { ownerShown } from "@/lib/repo";
import { visibility } from "@/lib/repo-server";
import { problemHref } from "@/lib/problem-href";

const secret = () => process.env.SHARE_SECRET || process.env.JWT_SECRET || process.env.JWT_PRIVATE_KEY || "";

export const solvedKey = (userId: string, slug: string, key = secret()) =>
  crypto.createHmac("sha256", key).update(`solved:${userId}:${slug}`).digest("hex").slice(0, 20);

const keyOk = (userId: string, slug: string, given: string) => {
  const k = secret();
  if (k.length < 16) return false;
  const want = Buffer.from(solvedKey(userId, slug, k)), got = Buffer.from(given);
  return want.length === got.length && crypto.timingSafeEqual(want, got);
};

export const solvedPath = (user: { id: string; username: string }, slug: string) =>
  `/u/${user.username}/solved/${slug}/${solvedKey(user.id, slug)}`;

export const solvedCard = cache(async (username: string, slug: string, key: string) => {
  const u = await prisma.user.findUnique({
    where: { username: decodeURIComponent(username) },
    select: { id: true, username: true, avatar: true, publicProfile: true, bannedAt: true, ...PRIVACY_SELECT },
  });
  slug = decodeURIComponent(slug);
  if (!u || !keyOk(u.id, slug, key) || !ownerShown(u) || (await visibility("user", u.id, u, null)) !== "shown") return null;
  const q = await prisma.question.findUnique({
    where: { slug },
    select: { id: true, slug: true, title: true, difficulty: true, learningLevel: true, category: true, archived: true },
  });
  if (!q || q.archived) return null;
  const p = await prisma.userProgress.findUnique({
    where: { userId_problemId: { userId: u.id, problemId: q.id } },
    select: { solved: true, firstSolvedAt: true },
  });
  if (!p?.solved || !p.firstSolvedAt) return null;
  const sub = { userId: u.id, problemId: q.id, submissionType: "SUBMIT" };
  const [failed, accepted] = await Promise.all([
    prisma.submission.count({ where: { ...sub, accepted: false, createdAt: { lt: p.firstSolvedAt } } }),
    prisma.submission.count({ where: { ...sub, accepted: true } }),
  ]);
  return {
    username: u.username, avatar: u.avatar,
    title: q.title, difficulty: q.difficulty, href: problemHref(q),
    tries: accepted ? failed + 1 : null, solvedAt: p.firstSolvedAt,
  };
});
