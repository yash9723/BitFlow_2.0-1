/**
 * /api/credentials — your signed credentials (lib/credentials.ts, lib/skills-server.ts).
 * GET:  { signing, credentials, tracks } — whether this server can sign, what you hold, and the graded tracks.
 * POST { kind: "track" | "skill" | "assessment", ref }: issues one (or returns the one you already have).
 *       ref is a track id, a skill id (signed at your current level) or a passed assessment's id.
 *       Eligibility is checked here from the database, never taken from the request.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";
import { rateLimit } from "@/lib/rate-limit";
import { SITE_URL } from "@/lib/site";
import { trackProgress, TRACKS } from "@/lib/tracks";
import { credentialKey, credentialName, linkedInUrl } from "@/lib/credentials";
import { issueAssessment, issueSkill, issueTrack } from "@/lib/skills-server";

export const dynamic = "force-dynamic";

export async function GET() {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Sign in to see your credentials." }, { status: 401 });
  const [rows, tracks] = await Promise.all([
    prisma.credential.findMany({ where: { userId: me.id }, orderBy: { issuedAt: "desc" } }),
    trackProgress(me.id),
  ]);
  const graded = new Set(TRACKS.filter((t) => !t.lessons).map((t) => t.id));
  return NextResponse.json({
    signing: !!credentialKey(),
    credentials: rows.map((c) => {
      const name = credentialName(c.jwt);
      return {
        id: c.id, kind: c.kind, ref: c.ref, name, shown: c.shown, issuedAt: c.issuedAt, revokedAt: c.revokedAt,
        linkedIn: c.revokedAt ? null : linkedInUrl(SITE_URL, c.id, name, c.issuedAt),
      };
    }),
    tracks: tracks.filter((t) => graded.has(t.id)),
  });
}

export async function POST(request: Request) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { success } = await rateLimit(request, { limit: 30, windowMs: 60 * 60_000, prefix: "credential", key: `user:${me.id}` });
  if (!success) return NextResponse.json({ error: "Too many requests. Try again later." }, { status: 429 });
  const body = await request.json().catch(() => ({}));
  const ref = String(body?.ref ?? "");
  const result = body?.kind === "track" ? await issueTrack(me.id, ref)
    : body?.kind === "skill" ? await issueSkill(me.id, ref)
    : body?.kind === "assessment" ? await issueAssessment(me.id, ref)
    : { error: "kind must be track, skill or assessment.", status: 400 };
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ id: result.credential.id, url: `/verify/${result.credential.id}` }, { status: 201 });
}
