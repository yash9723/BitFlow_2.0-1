/**
 * GET /api/profile/export — everything BitFlow keeps about you, as a JSON download: account,
 * XP, progress, submissions (your code, and the testbench only where you wrote it; never the
 * hidden tests or their results), projects with their history, share links, certificates,
 * comments and classes, stars, follows, activity, notifications and repo comments. Never your password or
 * sessions. Rate limited.
 */

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";
import { rateLimit } from "@/lib/rate-limit";
import { audit } from "@/lib/privacy-server";
import { PRIVACY_SELECT } from "@/lib/privacy";
import { ownerShown } from "@/lib/repo";
import { parseEmailPrefs } from "@/lib/email";
import { inviteCounts } from "@/lib/invites";

export const dynamic = "force-dynamic";

const MAX_SUBMISSIONS = 5000;   // the most recent; a very busy account says so in the file
const parse = (json: string | null) => { try { return json ? JSON.parse(json) : null; } catch { return json; } };

export async function GET(request: Request) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Sign in to download your data." }, { status: 401 });
  const { success } = await rateLimit(request, { limit: 3, windowMs: 60 * 60_000, prefix: "export", key: `user:${me.id}` });
  if (!success) return NextResponse.json({ error: "You can download your data 3 times an hour. Please try again later." }, { status: 429 });

  const id = me.id;
  const [user, xp, progress, submissions, projects, shares, certificates, comments, memberships, owned, guardians, events, lessons, mocks, oauth, xpLog, live, credentials, tokens, checkRuns, ipPackages, stormRuns, reports, stars, following, followers, activity, notifications, repoComments, repoCommentReports, visits] = await Promise.all([
    prisma.user.findUnique({ where: { id }, select: {
      username: true, role: true, bannedAt: true, bannedUntil: true, banReason: true, publicProfile: true, indexable: true, bio: true, links: true, avatar: true, pinned: true, look: true, prefs: true, createdAt: true, announcementsSeenAt: true,
      email: true, emailVerifiedAt: true, emailPrefs: true, referredById: true,
      birthYear: true, birthMonth: true, consentVersion: true, consentAt: true, guardianStatus: true, guardianAllowAi: true, nomineeName: true, nomineeContact: true } }),
    prisma.userXp.findUnique({ where: { userId: id }, select: { totalXp: true, dailyStreak: true, streakFreezes: true, lastDailyBonus: true, updatedAt: true } }),
    prisma.userProgress.findMany({ where: { userId: id }, orderBy: { createdAt: "asc" },
      select: { solved: true, attempts: true, firstSolvedAt: true, xpEarned: true, question: { select: { slug: true, title: true } } } }),
    prisma.submission.findMany({ where: { userId: id }, orderBy: { createdAt: "desc" }, take: MAX_SUBMISSIONS + 1,
      select: { createdAt: true, submissionType: true, language: true, accepted: true, numTestsPassed: true, numTestsTotal: true,
                xpEarned: true, gateCount: true, logicDepth: true, fmaxMhz: true, designCode: true, testbenchCode: true,
                question: { select: { slug: true, title: true, problemType: true } } } }),
    prisma.project.findMany({ where: { ownerId: id }, orderBy: { createdAt: "asc" },
      select: { name: true, designCode: true, testbenchCode: true, files: true, designLanguage: true, testbenchLanguage: true, pins: true, createdAt: true, updatedAt: true,
                versions: { orderBy: { createdAt: "asc" }, select: { createdAt: true, message: true, designCode: true, testbenchCode: true, files: true, designLanguage: true, testbenchLanguage: true, pins: true } } } }),
    prisma.sharedDesign.findMany({ where: { ownerId: id }, select: { id: true, title: true, designCode: true, testbenchCode: true, files: true, createdAt: true,
                                                                public: true, slug: true, description: true, topics: true, stars: true, publishedAt: true, removedAt: true, removedReason: true } }),
    prisma.certificate.findMany({ where: { userId: id }, select: { id: true, track: true, issuedAt: true, revokedAt: true, revokedReason: true } }),
    prisma.comment.findMany({ where: { userId: id }, select: { body: true, hidden: true, createdAt: true, question: { select: { slug: true } } } }),
    prisma.classMember.findMany({ where: { userId: id }, select: { role: true, joinedAt: true, classroom: { select: { name: true } } } }),
    prisma.classroom.findMany({ where: { ownerId: id }, select: { name: true, joinCode: true, createdAt: true } }),
    prisma.guardianConsent.findMany({ where: { userId: id }, orderBy: { createdAt: "asc" }, select: { guardianName: true, relationship: true, allowAi: true, createdAt: true } }),
    prisma.auditLog.findMany({ where: { targetId: id }, orderBy: { createdAt: "asc" }, take: 1000, select: { action: true, detail: true, createdAt: true } }),
    prisma.lessonProgress.findMany({ where: { userId: id }, select: { kind: true, slug: true, done: true, quizScore: true, hwBoard: true, draft: true, xpAwarded: true, completedAt: true, updatedAt: true } }),
    prisma.mockInterview.findMany({ where: { userId: id }, orderBy: { startedAt: "asc" }, select: { problems: true, startedAt: true, endsAt: true, finishedAt: true, skill: true, level: true, timeline: true, replayShared: true } }),
    prisma.oAuthAccount.findMany({ where: { userId: id }, select: { provider: true, providerAccountId: true, createdAt: true } }),
    prisma.xpEvent.findMany({ where: { userId: id }, orderBy: { createdAt: "asc" }, select: { amount: true, source: true, createdAt: true } }),
    prisma.liveSnapshot.findMany({ where: { userId: id }, select: { files: true, run: true, note: true, joinedAt: true, updatedAt: true, lab: { select: { classroom: { select: { name: true } } } } } }),
    prisma.credential.findMany({ where: { userId: id }, orderBy: { issuedAt: "asc" }, select: { id: true, kind: true, ref: true, jwt: true, shown: true, issuedAt: true, revokedAt: true } }),
    // Tokens: name, prefix and dates only; the hash is a credential, not data about you.
    prisma.apiToken.findMany({ where: { userId: id }, orderBy: { createdAt: "asc" }, select: { name: true, prefix: true, scopes: true, createdAt: true, lastUsedAt: true, revokedAt: true } }),
    prisma.checkRun.findMany({ where: { userId: id }, orderBy: { createdAt: "asc" }, select: { id: true, source: true, status: true, manifest: true, report: true, inputsSha: true, createdAt: true, finishedAt: true } }),    prisma.ipPackage.findMany({ where: { ownerId: id }, orderBy: { createdAt: "asc" }, select: { name: true, description: true, license: true, createdAt: true, removedAt: true, removedReason: true, versions: { select: { version: true, sha256: true, createdAt: true, yankedAt: true } } } }),
    prisma.stormRun.findMany({ where: { userId: id }, orderBy: { createdAt: "asc" }, select: { id: true, title: true, spec: true, points: true, status: true, createdAt: true, finishedAt: true } }),
    // Reports you filed. Reports about your work are not yours to read: they would name who reported it.
    prisma.contentReport.findMany({ where: { userId: id }, orderBy: { createdAt: "asc" }, select: { kind: true, ref: true, reason: true, createdAt: true } }),
    prisma.star.findMany({ where: { userId: id }, orderBy: { createdAt: "asc" }, select: { kind: true, ref: true, createdAt: true } }),
    prisma.follow.findMany({ where: { followerId: id }, orderBy: { createdAt: "asc" }, select: { createdAt: true, followee: { select: { username: true } } } }),
    // Who follows you: only people whose own profile is public are named (under-18s never are).
    prisma.follow.findMany({ where: { followeeId: id }, orderBy: { createdAt: "asc" }, select: { createdAt: true, follower: { select: { username: true, publicProfile: true, bannedAt: true, ...PRIVACY_SELECT } } } }),
    prisma.activity.findMany({ where: { actorId: id }, orderBy: { createdAt: "asc" }, select: { kind: true, title: true, href: true, createdAt: true } }),
    // Without who did it: that's another person's id.
    prisma.notification.findMany({ where: { userId: id }, orderBy: { createdAt: "asc" }, select: { kind: true, title: true, href: true, readAt: true, createdAt: true } }),
    prisma.repoComment.findMany({ where: { userId: id }, orderBy: { createdAt: "asc" }, select: { shareId: true, body: true, hidden: true, createdAt: true } }),
    prisma.repoCommentReport.findMany({ where: { userId: id }, orderBy: { createdAt: "asc" }, select: { commentId: true, createdAt: true } }),
    // Pages you visited while signed in (kept VISIT_RETENTION_DAYS).
    prisma.userVisit.findMany({ where: { userId: id }, orderBy: { at: "asc" }, select: { path: true, at: true } }),
  ]);
  if (!user) return NextResponse.json({ error: "Account not found." }, { status: 404 });
  await audit(id, "data.exported", id);
  // Engagement: flashcard schedules, achievements, leagues, push devices (lib/fsrs.ts, achievements, leagues, push).
  const [cardReviews, achievements, leagueWeeks, league, pushDevices, heistSolves, coreEntries, benchRuns, sumoBots, chipTile] = await Promise.all([
    prisma.cardReview.findMany({ where: { userId: id }, orderBy: { cardId: "asc" }, select: { cardId: true, due: true, stability: true, difficulty: true, reps: true, lapses: true, lastReview: true } }),
    prisma.userAchievement.findMany({ where: { userId: id }, orderBy: { earnedAt: "asc" }, select: { achievementId: true, earnedAt: true } }),
    prisma.leagueMembership.findMany({ where: { userId: id }, orderBy: { week: "asc" }, select: { week: true, tier: true, finalRank: true, result: true } }),
    prisma.userLeague.findUnique({ where: { userId: id }, select: { tier: true, bestTier: true, optOut: true } }),
    // The push address only: its keys are a credential for that device, not data about you.
    prisma.pushSubscription.findMany({ where: { userId: id }, orderBy: { createdAt: "asc" }, select: { endpoint: true, createdAt: true } }),
    prisma.heistSolve.findMany({ where: { userId: id }, orderBy: { createdAt: "asc" }, select: { challengeId: true, hintsUsed: true, attempts: true, points: true, solvedAt: true, createdAt: true } }),
    prisma.coreEntry.findMany({ where: { userId: id }, orderBy: { createdAt: "asc" }, select: { season: true, code: true, cycles: true, mhz: true, areaUm2: true, cells: true, createdAt: true } }),
    prisma.benchRun.findMany({ where: { userId: id }, orderBy: { createdAt: "asc" }, select: { model: true, version: true, answers: true, write: true, twin: true, test: true, debug: true, finishedAt: true, createdAt: true } }),
    prisma.sumoBot.findMany({ where: { userId: id }, orderBy: { createdAt: "asc" }, select: { kind: true, code: true, gates: true, ffs: true, weight: true, house: true, createdAt: true } }),
    prisma.chipTile.findUnique({ where: { userId: id }, select: { name: true, code: true, weight: true, cells: true, areaUm2: true, slackNs: true, createdAt: true } }),
  ]);
  const photo = await prisma.userPhoto.findUnique({ where: { userId: id }, select: { mime: true, data: true, createdAt: true, removedAt: true } });

  const { birthYear, birthMonth, consentVersion, consentAt, guardianStatus, guardianAllowAi, nomineeName, nomineeContact, email, emailVerifiedAt, emailPrefs, referredById, ...account } = user;
  const invites = await inviteCounts(id);
  const data = {
    exportedAt: new Date().toISOString(),
    site: "bitflowvlsi.tech",
    account: { ...account, prefs: parse(account.prefs), look: parse(account.look),   // editor settings (lib/prefs.ts); profile banner, status, README (lib/look.ts)
               photo: photo && { mime: photo.mime, createdAt: photo.createdAt, removedAt: photo.removedAt,   // your uploaded profile photo
                                 base64: photo.data.length ? Buffer.from(photo.data).toString("base64") : null } },
    // Email (lib/email.ts): the address, whether it's confirmed, the switches and when each was last sent.
    email: email || emailPrefs ? { address: email, verifiedAt: emailVerifiedAt, settings: parseEmailPrefs(emailPrefs) } : null,
    // Invites (lib/invites.ts): whether someone invited you, and how many joined with your link. Never who: that's them.
    invites: { invitedBySomeone: !!referredById, joinedWithYourLink: invites.joined, solvedAProblem: invites.solved },
    connectedAccounts: oauth,   // Google/GitHub sign-in: only the provider's account id is kept
    privacy: { birthYear, birthMonth, consentVersion, consentAt, guardianStatus, guardianAllowAi, nominee: nomineeName ? { name: nomineeName, contact: nomineeContact } : null,
               parentConsents: guardians, events },
    xp,
    xpLog,      // each XP award since the log began (problems, lessons, daily bonus, quests)
    liveLabs: live.map(({ lab, files, run, ...l }) => ({ class: lab.classroom.name, ...l, files: parse(files), run: parse(run) })),   // deleted when the lab ends
    lessons,
    progress: progress.map(({ question, ...p }) => ({ problem: question.slug, title: question.title, ...p })),
    submissions: submissions.slice(0, MAX_SUBMISSIONS).map(({ question, testbenchCode, ...s }) => ({
      problem: question.slug, title: question.title, ...s,
      // The testbench is yours only on testbench and formal problems; elsewhere it is the problem's.
      ...(question.problemType === "testbench" || question.problemType === "formal" ? { testbenchCode } : {}),
    })),
    ...(submissions.length > MAX_SUBMISSIONS ? { submissionsNote: `Only your ${MAX_SUBMISSIONS} most recent submissions are included.` } : {}),
    projects: projects.map((p) => ({ ...p, files: parse(p.files), pins: parse(p.pins), versions: p.versions.map((v) => ({ ...v, files: parse(v.files), pins: parse(v.pins) })) })),
    shareLinks: shares.map((s) => ({ ...s, url: s.slug && s.publishedAt ? `/u/${user.username}/${s.slug}` : `/s/${s.id}`, files: parse(s.files), topics: parse(s.topics) })),
    // A reported profile by its username, not its internal id.
    reportsFiled: await Promise.all(reports.map(async (r) => r.kind === "user"
      ? { ...r, ref: (await prisma.user.findUnique({ where: { id: r.ref }, select: { username: true } }))?.username ?? "(deleted)" }
      : r)),
    stars: stars.map((s) => ({ ...s, url: s.kind === "repo" ? `/s/${s.ref}` : `/ip/${s.ref}` })),
    following: following.map((f) => ({ username: f.followee.username, since: f.createdAt })),
    followers: {
      count: followers.length,
      named: followers.filter((f) => ownerShown(f.follower)).map((f) => ({ username: f.follower.username, since: f.createdAt })),
    },
    activity,
    notifications,
    repoComments: repoComments.map(({ shareId, ...c }) => ({ ...c, on: `/s/${shareId}` })),
    repoCommentReportsFiled: repoCommentReports,
    pagesVisited: visits,
    flashcardSchedules: cardReviews,
    achievements,
    league: { current: league, weeks: leagueWeeks },
    pushDevices,
    siliconHeist: heistSolves,
    coreLeague: coreEntries.map(({ cycles, ...e }) => ({ ...e, cycles: parse(cycles) })),   // CPUs you entered (lib/core/league-server.ts)
    gateSumo: sumoBots.map(({ house, ...b }) => ({ ...b, againstBitFlow: parse(house) })),   // robots you entered (lib/sumo/server.ts)
    livingChip: chipTile,   // your tile on the chip (lib/chip/server.ts)
    bench: benchRuns.map(({ answers, ...r }) => ({ ...r, answers: parse(answers) })),   // models you ran on BitFlow Bench
    certificates: certificates.map((c) => ({ ...c, url: `/c/${c.id}` })),
    comments: comments.map(({ question, ...c }) => ({ problem: question.slug, ...c })),
    mockInterviews: mocks.map((m) => ({ ...m, problems: parse(m.problems), timeline: parse(m.timeline) })),
    credentials: credentials.map((c) => ({ ...c, url: `/verify/${c.id}` })),
    apiTokens: tokens,
    checkRuns: checkRuns.map((r) => ({ ...r, manifest: parse(r.manifest), report: parse(r.report) })),    ipPackages: ipPackages.map((p) => ({ ...p, url: `/ip/${p.name}` })),
    stormRuns: stormRuns.map((r) => ({ ...r, spec: parse(r.spec), points: parse(r.points), url: `/storm/${r.id}` })),
    classes: { member: memberships.map((m) => ({ name: m.classroom.name, role: m.role, joined: m.joinedAt })), teaching: owned },
  };
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="bitflow-${user.username}-${date}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
