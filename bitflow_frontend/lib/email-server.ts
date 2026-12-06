/**
 * lib/email-server.ts — the database side of email (lib/email.ts): who may get mail, the shared daily budget, the
 * verification link, and claiming a scheduled send so a re-run can't send it twice. Server-side only.
 */
import { prisma } from "@/lib/prisma";
import { countPath } from "@/lib/events";
import { isMinor, type PrivacyUser } from "@/lib/privacy";
import { BULK_CAP, DAILY_CAP, TOKEN_TTL_MS, newToken, parseEmailPrefs, render, sendEmail, type EmailKind } from "@/lib/email";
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
  { tag: "Confirm email", preheader: "One click to start getting your weekly digest." });
  return (await sendEmail({ to: email, subject: `Confirm your ${SITE_NAME} email`, html, text })).sent;
}

/**
 * Mark `kind` as sent today, but only if nobody else did since `prevJson` was read (a compare-and-set on the
 * stored JSON): a schedule that fires twice, or overlapping runs, send once.
 */
export async function claimSend(userId: string, prevJson: string | null, kind: EmailKind, day: string): Promise<boolean> {
  const p = parseEmailPrefs(prevJson);
  p.sent[kind] = day;
  const r = await prisma.user.updateMany({ where: { id: userId, emailPrefs: prevJson }, data: { emailPrefs: JSON.stringify(p) } });
  return r.count === 1;
}
