/**
 * lib/profile.ts — a learner's profile stats: XP, solved counts, activity,
 * streaks, badges, certificate tracks, verified skills and shown credentials. Used by GET /api/profile (your own
 * profile) and the public page /u/<username> (only for opted-in profiles).
 */

import { prisma } from "@/lib/prisma";
import { problemHref } from "@/lib/problem-href";
import { currentStreak } from "@/lib/daily";
import { parseSlugs } from "@/lib/contests";
import { trackProgress, type TrackProgress } from "@/lib/tracks";
import { userSkills } from "@/lib/skills-server";
import { credentialName } from "@/lib/credentials";
import type { LearningLevel } from "@/lib/problem-types";
import { parseJsonList } from "@/lib/identity";
import { isRepo, repoPath } from "@/lib/repo";
import { hiddenRefs } from "@/lib/repo-server";
import { followCounts } from "@/lib/social-server";
import { INVITE_BADGE_AT } from "@/lib/invites";
import { parseLook, type Look } from "@/lib/look";
import { photoUrl } from "@/lib/photo";

const BEGINNER: LearningLevel = "Verilog Beginner";

// Curriculum tiers (lib/problems) and arena labels (lib/arena) share one scale on the profile
const DIFF_BAND: Record<string, string> = { beginner: "Easy", intermediate: "Medium", advanced: "Hard" };
const band = (d: string) => DIFF_BAND[d] ?? d;

const toDateKey = (d: Date) => d.toISOString().slice(0, 10); // YYYY-MM-DD

export interface ProfileData {
  user: { id: string; username: string; role: string; createdAt: string };
  publicProfile: boolean;
  /** Search engines may list the profile and its repos (User.indexable). */
  indexable: boolean;
  totalXp: number;
  totalSolved: number;
  totalProblems: number;
  solvedByDifficulty: Record<string, number>;
  totalByDifficulty: Record<string, number>;
  totalSubmissions: number;
  totalActiveDays: number;
  maxStreak: number;
  activity: Record<string, number>;
  recentAC: Array<{ title: string; slug: string; href: string; difficulty: string; submittedAt: string }>;
  badges: Array<{ id: string; label: string; description: string; earned: boolean }>;
  dailyStreak: number;
  tracks: TrackProgress[];
  /** Skills with a level or a passed assessment (lib/skills.ts). */
  skills: Array<{ id: string; name: string; level: string | null; assessed: string | null }>;
  /** Signed credentials the learner shows on their profile (lib/credentials.ts), not withdrawn. */
  credentials: Array<{ id: string; name: string; kind: string }>;
  /** What they wrote about themselves (lib/identity.ts); avatar is the stored string, null = default. */
  identity: { avatar: string | null; bio: string | null; links: string[]; pinned: WorkItem[]; work: WorkItem[];
              /** Banner, accent, status and README (lib/look.ts); photo = their uploaded photo's URL, or null. */
              look: Look; photo: string | null };
  /** Followers and following, banned accounts left out (lib/social-server.ts). */
  social: { followers: number; following: number };
}

/** A public piece of work: a repo (lib/repo.ts), a shared design listed on /explore, or a published IP block. */
export interface WorkItem { ref: string; kind: "repo" | "design" | "ip"; title: string; href: string; detail: string }

export async function profileStats(userId: string): Promise<ProfileData | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, username: true, role: true, createdAt: true, publicProfile: true, indexable: true, avatar: true, bio: true, links: true, pinned: true, look: true, photoAt: true },
  });
  if (!user) return null;

  const oneYearAgo = new Date();
  oneYearAgo.setDate(oneYearAgo.getDate() - 365);

  const [xpRecord, solvedProgress, questionCounts, activitySubs, recentAcceptedRaw, totalSubmissions, beginnerTotal, contests, tracks, skills, credentials, designs, ipPackages, hidden] =
    await Promise.all([
      prisma.userXp.findUnique({ where: { userId } }),
      prisma.userProgress.findMany({
        where: { userId, solved: true },
        select: { question: { select: { difficulty: true, learningLevel: true } } },
      }),
      prisma.question.groupBy({ by: ["difficulty"], where: { archived: false }, _count: { _all: true } }),
      prisma.submission.findMany({
        where: { userId, createdAt: { gte: oneYearAgo } },
        select: { createdAt: true },
      }),
      prisma.submission.findMany({
        where: { userId, accepted: true },
        orderBy: { createdAt: "desc" },
        take: 30,
        select: {
          createdAt: true,
          problemId: true,
          question: { select: { title: true, slug: true, difficulty: true, category: true, learningLevel: true } },
        },
      }),
      prisma.submission.count({ where: { userId } }),
      prisma.question.count({ where: { learningLevel: BEGINNER, archived: false } }),
      prisma.contest.findMany({ where: { startsAt: { lte: new Date() } }, select: { startsAt: true, endsAt: true, problemSlugs: true }, take: 200 }),
      trackProgress(userId),
      userSkills(userId),
      prisma.credential.findMany({ where: { userId, shown: true, revokedAt: null }, orderBy: { issuedAt: "desc" }, select: { id: true, kind: true, jwt: true } }),
      prisma.sharedDesign.findMany({ where: { removedAt: null, ownerId: userId, public: true }, orderBy: { updatedAt: "desc" }, take: 30,
                                     select: { id: true, title: true, forks: true, kind: true, public: true, slug: true, publishedAt: true, description: true, stars: true } }),
      prisma.ipPackage.findMany({ where: { removedAt: null, ownerId: userId }, orderBy: { updatedAt: "desc" }, take: 30, select: { name: true, description: true } }),
      hiddenRefs("design"),
    ]);

  // Took part in a contest: any SUBMIT to one of its problems inside its window
  const contested = contests.length > 0 && !!(await prisma.submission.findFirst({
    where: {
      userId, submissionType: "SUBMIT",
      OR: contests.map((c) => ({
        createdAt: { gte: c.startsAt, lt: c.endsAt },
        question:  { slug: { in: parseSlugs(c.problemSlugs) } },
      })),
    },
    select: { id: true },
  }));

  // Solved / total counts per difficulty
  const solvedByDifficulty: Record<string, number> = {};
  for (const p of solvedProgress) {
    const diff = band(p.question.difficulty);
    solvedByDifficulty[diff] = (solvedByDifficulty[diff] || 0) + 1;
  }
  const totalByDifficulty: Record<string, number> = {};
  let totalProblems = 0;
  for (const q of questionCounts) {
    const diff = band(q.difficulty);
    totalByDifficulty[diff] = (totalByDifficulty[diff] || 0) + q._count._all;
    totalProblems += q._count._all;
  }

  // Activity heatmap (past year) + streaks
  const activity: Record<string, number> = {};
  for (const s of activitySubs) {
    const key = toDateKey(s.createdAt);
    activity[key] = (activity[key] || 0) + 1;
  }
  const activeDays = Object.keys(activity).sort();
  let maxStreak = 0;
  let currentRun = 0;
  let prevTime: number | null = null;
  for (const key of activeDays) {
    const t = new Date(key + "T00:00:00Z").getTime();
    currentRun = prevTime !== null && t - prevTime === 86400000 ? currentRun + 1 : 1;
    maxStreak = Math.max(maxStreak, currentRun);
    prevTime = t;
  }

  // Recent accepted submissions, deduped to one entry per problem
  const seen = new Set<string>();
  const recentAC: ProfileData["recentAC"] = [];
  for (const s of recentAcceptedRaw) {
    if (seen.has(s.problemId)) continue;
    seen.add(s.problemId);
    recentAC.push({
      title: s.question.title,
      slug: s.question.slug,
      href: problemHref(s.question),
      difficulty: band(s.question.difficulty),
      submittedAt: s.createdAt.toISOString(),
    });
    if (recentAC.length >= 10) break;
  }

  const solved = solvedProgress.length;
  const beginnerSolved = solvedProgress.filter((p) => p.question.learningLevel === BEGINNER).length;
  // Invitees who solved a problem (each one an XpEvent "invite:<id>" for the inviter: lib/invites.ts). Counted, never named.
  const recruited = await prisma.xpEvent.count({ where: { userId: user.id, source: { startsWith: "invite:" } } });
  const badges = [
    { id: "first-solve", label: "First Solve",  description: "Solve your first problem",           earned: solved >= 1 },
    { id: "solved-10",   label: "Ten Down",     description: "Solve 10 problems",                  earned: solved >= 10 },
    { id: "solved-25",   label: "Quarter Century", description: "Solve 25 problems",               earned: solved >= 25 },
    { id: "solved-50",   label: "Half Century", description: "Solve 50 problems",                  earned: solved >= 50 },
    { id: "streak-7",    label: "Week Streak",  description: "Be active 7 days in a row",          earned: maxStreak >= 7 },
    { id: "beginner",    label: "Foundations",  description: "Solve every Beginner problem",       earned: beginnerTotal > 0 && beginnerSolved >= beginnerTotal },
    { id: "contest",     label: "Contender",    description: "Submit a solution during a contest", earned: contested },
    { id: "recruiter",   label: "Recruiter",    description: `Invite ${INVITE_BADGE_AT} people who go on to solve a problem`, earned: recruited >= INVITE_BADGE_AT },
  ];

  const work: WorkItem[] = [
    ...ipPackages.map((p) => ({ ref: `ip:${p.name}`, kind: "ip" as const, title: p.name, href: `/ip/${p.name}`, detail: p.description })),
    ...designs.filter((d) => !hidden.has(d.id)).map((d) => {
      const repo = isRepo(d) && user.publicProfile;
      const counts = `${repo && d.stars ? ` · ★ ${d.stars}` : ""}${d.forks ? ` · ${d.forks} fork${d.forks === 1 ? "" : "s"}` : ""}`;
      return { ref: `s:${d.id}`, kind: repo ? "repo" as const : "design" as const, title: repo ? d.slug! : d.title,
               href: repo ? repoPath(user.username, d.slug!) : `/s/${d.id}`,
               detail: (repo && d.description ? d.description : d.kind === "circuit" ? "Circuit" : "Design") + counts };
    }),
  ];
  const byRef = new Map(work.map((w) => [w.ref, w]));
  const { publicProfile, indexable, avatar, bio, links, pinned, look, photoAt, ...publicUser } = user;
  return {
    user: { ...publicUser, createdAt: user.createdAt.toISOString() },
    publicProfile,
    indexable,
    badges,
    dailyStreak: currentStreak(xpRecord),
    totalXp: xpRecord?.totalXp || 0,
    totalSolved: solved,
    totalProblems,
    solvedByDifficulty,
    totalByDifficulty,
    totalSubmissions,
    totalActiveDays: activeDays.length,
    maxStreak,
    activity,
    recentAC,
    tracks,
    skills: skills.filter((s) => s.level || s.assessed).map((s) => ({ id: s.id, name: s.name, level: s.level, assessed: s.assessed })),
    credentials: credentials.map((c) => ({ id: c.id, kind: c.kind, name: credentialName(c.jwt) })),
    identity: {
      avatar, bio, links: parseJsonList(links),
      pinned: parseJsonList(pinned).map((r) => byRef.get(r)).filter((w): w is WorkItem => !!w),   // drops work since unpublished
      work,
      look: parseLook(look),
      photo: photoAt ? photoUrl(user.username, photoAt) : null,
    },
    social: await followCounts(userId),
  };
}
