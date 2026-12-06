/**
 * /api/email — your email address and what's sent to it (lib/email.ts). Nothing is sent until the address
 * is confirmed with the link mailed to it, and nothing to an under-18 account before a parent agrees.
 *   GET            { enabled, allowed, email (masked), pending, verified, prefs }
 *   PUT { email }  set (or change) the address and mail a confirmation link
 *   PATCH { digest?, notify?, streak? }   switches
 *   DELETE         forget the address
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser, signInRequired } from "@/lib/auth-utils";
import { rateLimit } from "@/lib/rate-limit";
import { audit } from "@/lib/privacy-server";
import { EMAIL_KINDS, emailEnabled, emailHash, maskEmail, normalizeEmail, parseEmailPrefs } from "@/lib/email";
import { mayEmail, sendVerification } from "@/lib/email-server";

export const dynamic = "force-dynamic";

const SELECT = { email: true, emailVerifiedAt: true, emailPrefs: true } as const;

function view(u: { email: string | null; emailVerifiedAt: Date | null; emailPrefs: string | null }, allowed: boolean) {
  const { sent: _sent, ...prefs } = parseEmailPrefs(u.emailPrefs);
  return { enabled: emailEnabled(), allowed, email: u.email ? maskEmail(u.email) : null,
           verified: !!u.emailVerifiedAt, pending: !!u.email && !u.emailVerifiedAt, prefs };
}

export async function GET() {
  const me = await getSessionUser();
  if (!me) return signInRequired();
  const u = await prisma.user.findUnique({ where: { id: me.id }, select: SELECT });
  return NextResponse.json(view(u!, mayEmail(me)));
}

export async function PUT(request: Request) {
  const me = await getSessionUser();
  if (!me) return signInRequired();
  if (!mayEmail(me)) return NextResponse.json({ error: "A parent needs to agree first. Send them the link from your dashboard." }, { status: 403 });
  if (!emailEnabled()) return NextResponse.json({ error: "Email isn't set up on this site yet." }, { status: 503 });
  const body = (await request.json().catch(() => ({}))) ?? {};
  // { resend: true } sends the link again to the address already saved (the form shows it masked).
  const saved = body.resend ? (await prisma.user.findUnique({ where: { id: me.id }, select: { email: true } }))?.email : null;
  const email = normalizeEmail(saved ?? body.email);
  if (!email) return NextResponse.json({ error: "That doesn't look like an email address." }, { status: 400 });
  const hash = emailHash(email);

  // Three limits, so the form can't be used to mail strangers: per account, per network, per address.
  for (const [key, limit, prefix] of [[me.id, 3, "email-set-user"], [undefined, 6, "email-set-ip"], [hash, 2, "email-set-to"]] as const) {
    const { success } = await rateLimit(request, { key, limit, windowMs: 3600_000, prefix });
    if (!success) return NextResponse.json({ error: "Too many tries. Please wait an hour." }, { status: 429 });
  }

  const cur = await prisma.user.findUnique({ where: { id: me.id }, select: { emailHash: true, emailVerifiedAt: true } });
  if (cur?.emailHash === hash && cur.emailVerifiedAt) return NextResponse.json({ ok: true, verified: true });
  // The same answer whether or not another account uses the address: confirming it is where that's checked.
  await prisma.user.update({ where: { id: me.id }, data: { email, emailHash: hash, emailVerifiedAt: null } });
  await audit(me.id, "email.set", me.id);
  const sent = await sendVerification(me.id, email);
  return NextResponse.json({ ok: true, sent });
}

export async function PATCH(request: Request) {
  const me = await getSessionUser();
  if (!me) return signInRequired();
  const body = (await request.json().catch(() => ({}))) ?? {};
  const u = await prisma.user.findUnique({ where: { id: me.id }, select: SELECT });
  const prefs = parseEmailPrefs(u?.emailPrefs);
  for (const k of EMAIL_KINDS) if (typeof body[k] === "boolean") prefs[k] = body[k];
  const saved = await prisma.user.update({ where: { id: me.id }, data: { emailPrefs: JSON.stringify(prefs) }, select: SELECT });
  return NextResponse.json(view(saved, mayEmail(me)));
}

export async function DELETE() {
  const me = await getSessionUser();
  if (!me) return signInRequired();
  await prisma.user.update({ where: { id: me.id }, data: { email: null, emailHash: null, emailVerifiedAt: null, emailTokenHash: null, emailTokenExp: null } });
  await audit(me.id, "email.removed", me.id);
  return NextResponse.json({ ok: true });
}
