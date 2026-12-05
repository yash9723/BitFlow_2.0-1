/**
 * POST /api/interview/mock/[id]/timeline { slug, events } — a batch of the editor timeline of one problem in a
 * running verified assessment (lib/timeline.ts), from hooks/useAssessmentTimeline.ts (fetch, or sendBeacon when
 * the page is closing). The batch is cleaned, capped and stamped with when it arrived here.
 * Owner only; only while the assessment runs (with a minute's grace for the last flush) and only for its problems.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";
import { rateLimit } from "@/lib/rate-limit";
import { parseSlugs } from "@/lib/contests";
import { mockClosesAt } from "@/lib/interview";
import { appendBatch, cleanEvents, parseTimeline } from "@/lib/timeline";

export const dynamic = "force-dynamic";

const GRACE_MS = 60_000;

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { success } = await rateLimit(request, { limit: 120, windowMs: 60_000, prefix: "timeline", key: `user:${me.id}` });
  if (!success) return NextResponse.json({ error: "Too many timeline batches." }, { status: 429 });

  // Assessments, and mocks run in locked mode (the learner was told both are recorded).
  const mock = await prisma.mockInterview.findFirst({ where: { id: params.id, userId: me.id, OR: [{ skill: { not: null } }, { locked: true }] } });
  if (!mock) return NextResponse.json({ error: "Assessment not found." }, { status: 404 });
  const now = Date.now();
  if (now < mock.startedAt.getTime() || now > mockClosesAt(mock).getTime() + GRACE_MS) {
    return NextResponse.json({ error: "The assessment isn't running." }, { status: 409 });
  }

  const body = await request.json().catch(() => null);
  const slug = typeof body?.slug === "string" ? body.slug : "";
  if (!parseSlugs(mock.problems).includes(slug)) return NextResponse.json({ error: "That problem isn't in this assessment." }, { status: 400 });
  const events = cleanEvents(body?.events);
  if (!events) return NextResponse.json({ error: "Send { slug, events: [...] }." }, { status: 400 });
  if (!events.length) return NextResponse.json({ ok: true, stored: 0 });

  // ponytail: read-modify-write; one browser tab sends batches one at a time, so a lost batch needs two tabs racing.
  const timeline = parseTimeline(mock.timeline);
  if (!appendBatch(timeline, slug, { at: now, events })) return NextResponse.json({ error: "The timeline is full." }, { status: 413 });
  await prisma.mockInterview.update({ where: { id: mock.id }, data: { timeline: JSON.stringify(timeline) } });
  return NextResponse.json({ ok: true, stored: events.length });
}
