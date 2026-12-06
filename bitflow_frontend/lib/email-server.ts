/**
 * lib/email-server.ts — the database side of email (lib/email.ts): who may get mail, the shared daily budget, the
 * verification link, and claiming a scheduled send so a re-run can't send it twice. Server-side only.
 */
import { prisma } from "@/lib/prisma";
import { countPath } from "@/lib/events";
import { PRIVACY_SELECT, isMinor, type PrivacyUser } from "@/lib/privacy";
import { decodeAvatar, defaultAvatar, encodeAvatar } from "@/lib/avatar";
import { BULK_CAP, DAILY_CAP, TOKEN_TTL_MS, artUrl, newToken, oneClickUrl, parseEmailPrefs, render, sendEmail, unsubscribeUrl, type SentKind } from "@/lib/email";
import { todayKey } from "@/lib/daily";
import { SITE_NAME, SITE_URL } from "@/lib/site";

/** Email is for adults only (a parent's consent doesn't extend to it); banned users get none. */
export const mayEmail = (u: PrivacyUser & { bannedAt?: Date | null }) => !isMinor(u) && !u.bannedAt;

/**
 * Take one message from today's budget (a counter in PageView, so it's in /admin's analytics as /email#budget).
 * Bulk mail stops at BULK_CAP so verification links still go out; past DAILY_CAP nothing does.
 */
export async function reserveSend(bulk: boolean): Promise<boolean> {
  const n = await countPath("/email#budget");
  return n > 0 && n <= (bulk ? BULK_CAP : DAILY_CAP);
}

/** Store a fresh verification token for `email` and send the link. The address stays unverified until it's used. */
export async function sendVerification(userId: string, email: string): Promise<boolean> {
  const { token, hash } = newToken();
  await prisma.user.update({ where: { id: userId }, data: { emailTokenHash: hash, emailTokenExp: new Date(Date.now() + TOKEN_TTL_MS) } });
  if (!(await reserveSend(false))) return false;
  const link = `${SITE_URL}/email/confirm?token=${token}`;
  const { html, text } = render("Confirm your email address", [
    `Someone (we hope you) asked to get ${SITE_NAME} email at this address. Confirm it within 24 hours and you're set.`,
    { button: "Confirm my address", href: link },
    { note: `Button not working? Paste this into your browser: ${link}` },
    "If it wasn't you, ignore this message: nothing more will be sent.",
  ], { why: `You got this because this address was entered in ${SITE_NAME}'s settings.`, unsubscribe: null },
  { tag: "Confirm email", preheader: "One click to start getting your weekly digest.",
    hero: { src: artUrl("verify"), alt: "A chip powering on, with a signal running from your inbox to a pad marked CONFIRM" } });
  return (await sendEmail({ to: email, subject: `Confirm your ${SITE_NAME} email`, html, text })).sent;
}

/**
 * Mark `kind` as sent today, but only if nobody else did since `prevJson` was read (a compare-and-set on the
 * stored JSON): a schedule that fires twice, or overlapping runs, send once.
 */
export async function claimSend(userId: string, prevJson: string | null, kind: SentKind, day: string): Promise<boolean> {
  const p = parseEmailPrefs(prevJson);
  p.sent[kind] = day;
  const r = await prisma.user.updateMany({ where: { id: userId, emailPrefs: prevJson }, data: { emailPrefs: JSON.stringify(p) } });
  return r.count === 1;
}

/**
 * The one-time welcome, sent when an account first confirms an address (app/api/email/verify). Claimed in
 * emailPrefs.sent.welcome before sending, so a double submit or a later change of address doesn't repeat it.
 */
export async function sendWelcome(userId: string): Promise<boolean> {
  const u = await prisma.user.findUnique({ where: { id: userId },
    select: { id: true, username: true, avatar: true, email: true, emailVerifiedAt: true, emailPrefs: true, bannedAt: true, ...PRIVACY_SELECT } });
  if (!u?.email || !u.emailVerifiedAt || !mayEmail(u) || parseEmailPrefs(u.emailPrefs).sent.welcome) return false;
  if (!(await reserveSend(false))) return false;
  if (!(await claimSend(u.id, u.emailPrefs, "welcome", todayKey()))) return false;
  const avatar = encodeAvatar(decodeAvatar(u.avatar) ?? defaultAvatar(u.username));
  const { html, text } = render(`Welcome to ${SITE_NAME}`, [
    "Your address is confirmed. Here's where to start:",
    { section: "First steps", count: 3 },
    { text: "Solve your first problem, checked by a real simulator", href: `${SITE_URL}/problems` },
    { text: "Open the Sandbox and build anything in Verilog", href: `${SITE_URL}/sandbox` },
    { text: "Learn the ideas in the Academy, step by step", href: `${SITE_URL}/academy` },
    { button: "Start building", href: `${SITE_URL}/dashboard` },
    parseEmailPrefs(u.emailPrefs).digest
      ? "Your weekly digest is on: one email a week with your streak, new problems and contests. You can change that in your settings."
      : "Want a weekly digest with your streak, new problems and contests? Switch it on in your settings.",
  ], { why: `You got this once, because you confirmed this address in ${SITE_NAME}'s settings.`, unsubscribe: unsubscribeUrl(u.id, "all") },
  { tag: "Welcome", preheader: "Your address is confirmed. Here's where to start.",
    hero: { src: artUrl("welcome", { a: avatar }), alt: "Your avatar on a chip, wired to three blocks: Learn, Build and Compete" } });
  const sent = (await sendEmail({ to: u.email, subject: `Welcome to ${SITE_NAME}`, html, text, oneClick: oneClickUrl(u.id, "all") })).sent;
  if (!sent) {   // give the claim back, so a later confirmation can try again
    const cur = await prisma.user.findUnique({ where: { id: u.id }, select: { emailPrefs: true } });
    const p = parseEmailPrefs(cur?.emailPrefs);
    delete p.sent.welcome;
    await prisma.user.updateMany({ where: { id: u.id, emailPrefs: cur?.emailPrefs ?? null }, data: { emailPrefs: JSON.stringify(p) } });
  }
  return sent;
}
