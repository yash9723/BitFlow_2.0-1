/**
 * GET /api/email/verify?token= — the link in the confirmation email (lib/email-server.ts sendVerification). Single use,
 * 24 hours. An address can be confirmed on one account only: checked here, in the same transaction that confirms it.
 * Redirects to the profile settings with ?email=verified|taken|expired.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { tokenHash } from "@/lib/email";
import { countEvent } from "@/lib/events";
import { audit } from "@/lib/privacy-server";

export const dynamic = "force-dynamic";

const go = (request: Request, status: "verified" | "taken" | "expired") => NextResponse.redirect(new URL(`/profile?email=${status}#settings`, request.url), 303);

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return go(request, "expired");
  const hash = tokenHash(token);
  const result = await prisma.$transaction(async (tx) => {
    const u = await tx.user.findFirst({ where: { emailTokenHash: hash, emailTokenExp: { gt: new Date() } }, select: { id: true, emailHash: true } });
    if (!u?.emailHash) return null;
    const taken = await tx.user.findFirst({ where: { emailHash: u.emailHash, emailVerifiedAt: { not: null }, id: { not: u.id } }, select: { id: true } });
    await tx.user.update({ where: { id: u.id }, data: taken
      ? { emailTokenHash: null, emailTokenExp: null }
      : { emailVerifiedAt: new Date(), emailTokenHash: null, emailTokenExp: null } });
    return { id: u.id, taken: !!taken };
  });
  if (!result) return go(request, "expired");
  if (result.taken) return go(request, "taken");
  await audit(result.id, "email.verified", result.id);
  await countEvent("email-verified");
  return go(request, "verified");
}
