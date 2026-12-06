/**
 * app/api/privacy/consent/route.ts — your consent record (DPDP, lib/privacy.ts).
 *
 * GET  — what you agreed to and when, the parent consents on your account, and the
 *        privacy-related events in the audit trail.
 * POST { consent: true, birthYear?, birthMonth?, username?, email? } — accept the current notice. Accounts
 *        made before the notice existed, or by Google/GitHub sign-in, also give their month and year
 *        of birth here (once; a correction later goes through /contact, so safe mode can't be
 *        switched off by hand). Google/GitHub accounts choose their username and give their email here too.
 */
import { NextResponse } from "next/server";
import { getSessionUser, usernameProblem } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { CONSENT_VERSION, birthProblem, isMinor } from "@/lib/privacy";
import { audit } from "@/lib/privacy-server";
import { normalizeEmail } from "@/lib/email";
import { saveSignupEmail } from "@/lib/email-server";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const [row, guardians, events] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { consentVersion: true, consentAt: true, guardianStatus: true, guardianAllowAi: true, nomineeName: true, nomineeContact: true } }),
    prisma.guardianConsent.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, select: { guardianName: true, relationship: true, allowAi: true, createdAt: true } }),
    prisma.auditLog.findMany({
      where:   { targetId: user.id, OR: [{ action: { startsWith: "consent." } }, { action: { startsWith: "guardian." } }, { action: { startsWith: "data." } }] },
      orderBy: { createdAt: "desc" }, take: 50, select: { action: true, detail: true, createdAt: true },
    }),
  ]);
  return NextResponse.json({ ...row, currentVersion: CONSENT_VERSION, minor: isMinor(user), guardians, events });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { success } = await rateLimit(request, { limit: 10, windowMs: 60_000, prefix: "consent", key: `user:${user.id}` });
  if (!success) return NextResponse.json({ error: "Too many attempts. Please wait a minute." }, { status: 429 });

  const body = await request.json().catch(() => ({}));
  if (body?.consent !== true) return NextResponse.json({ error: "Tick the box to accept the privacy notice." }, { status: 400 });

  const data: { consentVersion: string; consentAt: Date; birthYear?: number; birthMonth?: number; guardianStatus?: string; username?: string; usernamePending?: boolean } =
    { consentVersion: CONSENT_VERSION, consentAt: new Date() };
  // Accounts made by Google/GitHub sign-in pick their username and give an email here (app/api/auth/oauth).
  const email = user.usernamePending ? normalizeEmail(body.email) : null;
  if (user.usernamePending && !email) return NextResponse.json({ error: body.email ? "That doesn't look like an email address." : "Enter your email address. We'll send a link to confirm it." }, { status: 400 });
  if (user.usernamePending) {
    const username = typeof body.username === "string" ? body.username.trim() : "";
    const bad = usernameProblem(username);
    if (bad) return NextResponse.json({ error: bad }, { status: 400 });
    const owner = await prisma.user.findUnique({ where: { username }, select: { id: true } });
    if (owner && owner.id !== user.id) return NextResponse.json({ error: "That username is taken. Try another." }, { status: 400 });
    Object.assign(data, { username, usernamePending: false });
  }
  let minor = isMinor(user);
  if (!user.birthYear) {
    const birthYear = Number(body.birthYear), birthMonth = Number(body.birthMonth);
    const bad = birthProblem(birthYear, birthMonth);
    if (bad) return NextResponse.json({ error: bad }, { status: 400 });
    minor = isMinor({ birthYear, birthMonth });
    if (minor && user.role === "ADMIN") return NextResponse.json({ error: "Admin accounts need an adult." }, { status: 400 });
    // A minor's profile can't stay public (lib/privacy.ts safe mode).
    Object.assign(data, { birthYear, birthMonth, guardianStatus: minor ? "pending" : "none", ...(minor ? { publicProfile: false } : {}) });
  }
  await prisma.user.update({ where: { id: user.id }, data });
  if (email) await saveSignupEmail(request, { ...user, ...data }, email).catch((e) => console.warn("consent: sign-up email failed", e instanceof Error ? e.message : e));
  await audit(user.id, "consent.given", user.id, `notice ${CONSENT_VERSION}${data.guardianStatus === "pending" ? "; under 18, parent consent pending" : ""}`);
  return NextResponse.json({ ok: true, minor, guardianPending: minor && (data.guardianStatus ?? user.guardianStatus) !== "granted" });
}
