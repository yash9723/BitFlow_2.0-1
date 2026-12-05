/**
 * /api/assessments — verified skills (lib/skills.ts).
 * GET:  { now, minutes, skills, attempts, retakeAt } for the signed-in learner.
 * POST { skill, level, acknowledged: true }: starts a timed assessment, a MockInterview with a skill, so the
 *       mock's window, grading and closed tutor/hints/editorials (lib/interview-server.ts) apply as they are.
 *       `acknowledged` is the learner confirming they were told the editor timeline is recorded. Adults only.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";
import { rateLimit } from "@/lib/rate-limit";
import { MOCK_MINUTES } from "@/lib/interview";
import { activeMock } from "@/lib/interview-server";
import { isLevel, pickAssessment, RETAKE_HOURS, skillById } from "@/lib/skills";
import { assessmentReports, skillBank, userSkills } from "@/lib/skills-server";
import { solvedSlugs } from "@/lib/unlock";
import { isMinor } from "@/lib/privacy";

export const dynamic = "force-dynamic";

const RETAKE_MS = RETAKE_HOURS * 3_600_000;

/** When each skill and level can be taken again: { "fsm:Foundation": ISO date }, only for ones still waiting. */
async function retakeAt(userId: string, now: Date) {
  const recent = await prisma.mockInterview.findMany({
    where: { userId, skill: { not: null }, startedAt: { gt: new Date(now.getTime() - RETAKE_MS) } },
    select: { skill: true, level: true, startedAt: true },
  });
  const out: Record<string, string> = {};
  for (const r of recent) {
    const key = `${r.skill}:${r.level}`, at = new Date(r.startedAt.getTime() + RETAKE_MS).toISOString();
    if (!out[key] || out[key] < at) out[key] = at;
  }
  return out;
}

export async function GET() {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Sign in to see your skills." }, { status: 401 });
  const now = new Date();
  const [skills, attempts, waits] = await Promise.all([userSkills(me.id), assessmentReports(me.id), retakeAt(me.id, now)]);
  return NextResponse.json({ now, minutes: MOCK_MINUTES, skills, attempts, retakeAt: waits });
}

export async function POST(request: Request) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Sign in to take an assessment." }, { status: 401 });
  // ponytail: an assessment records a behavioural timeline; learners under 18 can't take one until there's a
  // guardian-consent decision for it (lib/privacy.ts). Practice levels and certificates are open to everyone.
  if (isMinor(me)) return NextResponse.json({ error: "Verified assessments are for learners 18 and over." }, { status: 403 });
  const body = await request.json().catch(() => ({}));
  const skill = skillById(String(body?.skill ?? ""));
  const level = String(body?.level ?? "");
  if (!skill || !isLevel(level)) return NextResponse.json({ error: "Choose a skill and a level." }, { status: 400 });
  if (body?.acknowledged !== true) {
    return NextResponse.json({ error: "Confirm that you've read how the assessment is recorded." }, { status: 400 });
  }
  if (body?.fullscreen !== true) {
    return NextResponse.json({ error: "Assessments run in locked mode, which needs fullscreen: use a computer or tablet browser." }, { status: 400 });
  }

  const running = await activeMock(me.id);
  if (running) return NextResponse.json({ error: "Finish the mock interview or assessment you're in first.", id: running.id }, { status: 409 });

  const { success } = await rateLimit(request, { limit: 10, windowMs: 60 * 60_000, prefix: "assessment", key: `user:${me.id}` });
  if (!success) return NextResponse.json({ error: "That's a lot of assessments for one hour. Try again later." }, { status: 429 });

  const now = new Date();
  const wait = (await retakeAt(me.id, now))[`${skill.id}:${level}`];
  if (wait) return NextResponse.json({ error: `You can take this assessment again after ${new Date(wait).toUTCString()}.`, retakeAt: wait }, { status: 429 });

  const status = (await userSkills(me.id)).find((s) => s.id === skill.id)!;
  if (!status.assessments.includes(level)) {
    return NextResponse.json({ error: `There aren't enough ${skill.name} problems for a ${level} assessment yet.` }, { status: 409 });
  }
  const pick = pickAssessment(await skillBank(), skill, level, await solvedSlugs(me.id));
  if (!pick) return NextResponse.json({ error: "Couldn't set this assessment right now." }, { status: 503 });

  const mock = await prisma.mockInterview.create({
    data: {
      userId: me.id, problems: JSON.stringify(pick.slugs), repeats: JSON.stringify(pick.repeats), skill: skill.id, level,
      startedAt: now, endsAt: new Date(now.getTime() + MOCK_MINUTES * 60_000), locked: true,
    },
    select: { id: true },
  });
  return NextResponse.json({ id: mock.id }, { status: 201 });
}
