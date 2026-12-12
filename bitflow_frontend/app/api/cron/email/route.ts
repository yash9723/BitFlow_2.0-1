/**
 * GET /api/cron/email?job=digest|notify|streak — the scheduled email (lib/email.ts), called daily by
 * .github/workflows/email.yml with `Authorization: Bearer $CRON_SECRET`. At most BATCH messages a call; the response
 * says how many are still due so the workflow calls again. Counts only (the repository is public). With email off it
 * answers 200 { off: true } so the job stays green until Brevo is set up.
 *   digest  weekly, on each user's own weekday (digestDay, or the day after if that run was missed): people you
 *           follow, your streak, new problems, contests
 *   notify  daily, opt-in: unread notifications since the last summary
 *   streak  daily, opt-in: your daily-challenge streak ends at 00:00 UTC unless you solve today
 * Who gets mail is checked at send time: adult, not banned, address confirmed, switch on, not sent today.
 */
import { liftExpiredBans } from "@/lib/privacy-server";
import crypto from "crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { PRIVACY_SELECT } from "@/lib/privacy";
import { currentStreak, todayKey } from "@/lib/daily";
import { decodeAvatar, defaultAvatar, encodeAvatar } from "@/lib/avatar";
import { followingFeed } from "@/lib/social-server";
import { activityText, notifyText, plural } from "@/lib/social";
import { ownerShown } from "@/lib/repo";
import { problemHref } from "@/lib/problem-href";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { artUrl, digestDay, emailEnabled, isEmailKind, oneClickUrl, parseEmailPrefs, render, sendEmail, unsubscribeUrl, type EmailKind, type Line } from "@/lib/email";
import { claimSend, mayEmail, reserveSend } from "@/lib/email-server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BATCH = 40;
const TIME_BUDGET_MS = 45_000;   // stop well inside maxDuration (each send can take up to 15 s)
const DAY_MS = 86_400_000;
const same = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const abs = (href: string) => (href.startsWith("http") ? href : `${SITE_URL}${href}`);

type Recipient = { id: string; username: string; avatar: string | null; email: string | null; emailPrefs: string | null; createdAt: Date; xp: { lastDailyBonus: string | null; dailyStreak: number; streakFreezes: number } | null };
type Message = { subject: string; heading: string; lines: Line[]; preheader: string; hero: { src: string; alt: string } } | null;

const avatarOf = (r: Recipient) => encodeAvatar(decodeAvatar(r.avatar) ?? defaultAvatar(r.username));
/** The last 7 days for the streak picture: today "due", the streak's days before it lit (up to 6). */
const streakCells = (n: number): ("on" | "off" | "due")[] =>
  [...Array<"off">(6 - Math.min(n, 6)).fill("off"), ...Array<"on">(Math.min(n, 6)).fill("on"), "due"];
/** ISO week number as the die marking shows it, e.g. "WK49". */
function weekLabel(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  return `WK${Math.ceil(((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / DAY_MS + 1) / 7)}`;
}

/** Whether `kind` is due for this user today (switch on, not already sent in its period). */
function due(kind: EmailKind, r: Recipient, today: string, weekday: number): boolean {
  const p = parseEmailPrefs(r.emailPrefs);
  if (!p[kind] || p.sent[kind] === today) return false;
  if (kind === "digest") {
    const last = p.sent.digest ? Date.parse(p.sent.digest) : 0;
    return (weekday - digestDay(r.id) + 7) % 7 <= 1 && Date.parse(today) - last >= 6 * DAY_MS;
  }
  if (kind === "streak") {
    const tomorrow = todayKey(new Date(Date.parse(today) + DAY_MS));
    return !!r.xp && r.xp.lastDailyBonus !== today && currentStreak(r.xp, today) > 0 && currentStreak(r.xp, tomorrow) === 0;
  }
  return true;
}

async function compose(kind: EmailKind, r: Recipient, today: string): Promise<Message> {
  if (kind === "streak") {
    const n = r.xp!.dailyStreak;
    return { subject: `Your ${n}-day streak ends tonight (UTC)`, heading: `Keep your ${n}-day streak`,
      preheader: "Today's challenge is still open. Solve it before 00:00 UTC.",
      hero: { src: artUrl("streak", { n, d: streakCells(n) }), alt: `Your ${n}-day streak on a chip, with today's cell still waiting` }, lines: [
      `Today's daily challenge isn't solved yet. Your streak ends at 00:00 UTC (05:30 in India) unless you solve it.`,
      { button: "Open today's challenge", href: `${SITE_URL}/dashboard` },
    ] };
  }
  if (kind === "notify") {
    const p = parseEmailPrefs(r.emailPrefs);
    const since = new Date(Math.max(Date.parse(p.sent.notify ?? "1970-01-01"), Date.now() - 2 * DAY_MS));
    const rows = await prisma.notification.findMany({ where: { userId: r.id, readAt: null, createdAt: { gte: since } }, orderBy: { createdAt: "desc" }, take: 10 });
    if (!rows.length) return null;
    const actors = await prisma.user.findMany({ where: { id: { in: rows.map((n) => n.actorId).filter((x): x is string => !!x) } },
      select: { id: true, username: true, publicProfile: true, bannedAt: true, ...PRIVACY_SELECT } });
    const name = new Map(actors.filter(ownerShown).map((a) => [a.id, a.username]));
    return { subject: `${plural(rows.length, "new notification")} on ${SITE_NAME}`, heading: "What happened to your work",
      preheader: notifyText(rows[0].kind, rows[0].actorId ? name.get(rows[0].actorId) ?? null : null, rows[0].title),
      hero: { src: artUrl("notify", { n: rows.length, e: rows.map((x) => x.kind).slice(0, 6) }), alt: `${plural(rows.length, "new notification")} latched on a chip` }, lines: [
      { section: "Since your last summary", count: rows.length },
      ...rows.map((n) => ({ text: notifyText(n.kind, n.actorId ? name.get(n.actorId) ?? null : null, n.title), href: `${SITE_URL}/notifications` })),
      { button: "See all notifications", href: `${SITE_URL}/notifications` },
    ] };
  }
  // digest
  const weekAgo = new Date(Date.parse(today) - 7 * DAY_MS);
  const [feed, problems, contests] = await Promise.all([
    followingFeed(r.id, null),
    prisma.question.findMany({ where: { archived: false, createdAt: { gte: weekAgo } }, orderBy: { createdAt: "desc" }, take: 3,
      select: { title: true, slug: true, learningLevel: true, category: true } }),
    prisma.contest.findMany({ where: { endsAt: { gt: new Date() }, startsAt: { lt: new Date(Date.now() + 8 * DAY_MS) } }, orderBy: { startsAt: "asc" }, take: 2,
      select: { id: true, title: true, startsAt: true } }),
  ]);
  const recent = feed.items.filter((i) => Date.parse(i.createdAt) >= weekAgo.getTime()).slice(0, 6);
  if (!recent.length && !problems.length && !contests.length) return null;
  const streak = r.xp ? currentStreak(r.xp, today) : 0;
  const parts = [recent.length && plural(recent.length, "update"), problems.length && plural(problems.length, "new problem"),
    contests.length && plural(contests.length, "contest")].filter(Boolean).join(", ");
  const art = { a: avatarOf(r), n: streak, u: recent.length, p: problems.length, c: contests.length, w: weekLabel(today) };
  return { subject: `Your week on ${SITE_NAME}`, heading: "Your week on BitFlow", preheader: `This week: ${parts}.`,
    hero: { src: artUrl("digest", art), alt: `This week on BitFlow: ${streak ? `a ${streak}-day streak, ` : ""}${parts}` }, lines: [
    ...(streak ? [`You're on a ${streak}-day streak. Keep it going.`] : []),
    ...(recent.length ? [{ section: "From people you follow", count: recent.length }, ...recent.map((i) => ({ text: `${i.actor.username} ${activityText(i.kind, i.title)}`, href: abs(i.href) }))] : []),
    ...(problems.length ? [{ section: "New problems", count: problems.length }, ...problems.map((q) => ({ text: q.title, href: abs(problemHref(q)) }))] : []),
    ...(contests.length ? [{ section: "Contests" }, ...contests.map((c) => ({ text: `${c.title} (${c.startsAt.toISOString().slice(0, 10)})`, href: `${SITE_URL}/contests/${c.id}` }))] : []),
    { button: "Open BitFlow", href: `${SITE_URL}/dashboard` },
  ] };
}

const TAG: Record<EmailKind, string> = { digest: "Weekly digest", notify: "Daily summary", streak: "Streak" };

const WHY: Record<EmailKind, string> = {
  digest: "You get this weekly digest because you turned it on in your BitFlow settings.",
  notify: "You get this daily summary because you turned it on in your BitFlow settings.",
  streak: "You get streak reminders because you turned them on in your BitFlow settings.",
};

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return NextResponse.json({ error: "CRON_SECRET isn't set." }, { status: 503 });
  if (!same(request.headers.get("authorization") ?? "", `Bearer ${secret}`)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  await liftExpiredBans().catch(() => 0);   // the daily run also ends suspensions whose time is up
  const job = new URL(request.url).searchParams.get("job");
  if (!isEmailKind(job)) return NextResponse.json({ error: "job = digest | notify | streak" }, { status: 400 });
  if (!emailEnabled()) return NextResponse.json({ job, off: true, sent: 0, remaining: 0 });

  const today = todayKey(), weekday = new Date().getUTCDay();
  const people = await prisma.user.findMany({
    where: { emailVerifiedAt: { not: null }, email: { not: null }, bannedAt: null },
    select: { id: true, username: true, avatar: true, email: true, emailPrefs: true, createdAt: true, bannedAt: true, ...PRIVACY_SELECT,
              xp: { select: { lastDailyBonus: true, dailyStreak: true, streakFreezes: true } } },
  });
  const queue = people.filter((r) => mayEmail(r) && due(job, r, today, weekday));
  const started = Date.now();
  let sent = 0, skipped = 0, failed = 0, capped = false;
  for (const r of queue.slice(0, BATCH)) {
    if (Date.now() - started > TIME_BUDGET_MS) break;
    // Nothing to say: marked done for today. Otherwise budget first (over the cap, nothing is marked and it stays
    // due), then claim (a parallel run that got there first wins), then send.
    const msg = await compose(job, r, today);
    if (!msg) { await claimSend(r.id, r.emailPrefs, job, today); skipped++; continue; }
    if (!(await reserveSend(true))) { capped = true; break; }
    if (!(await claimSend(r.id, r.emailPrefs, job, today))) { skipped++; continue; }
    const { html, text } = render(msg.heading, msg.lines, { why: WHY[job], unsubscribe: unsubscribeUrl(r.id, job) }, { tag: TAG[job], preheader: msg.preheader, hero: msg.hero });
    const res = await sendEmail({ to: r.email!, subject: msg.subject, html, text, oneClick: oneClickUrl(r.id, job) });
    if (res.sent) sent++; else failed++;
  }
  const handled = sent + skipped + failed;
  return NextResponse.json({ job, sent, skipped, failed, capped, remaining: capped ? 0 : Math.max(0, queue.length - handled) });
}
