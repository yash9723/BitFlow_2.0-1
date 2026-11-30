/**
 * app/replay/[id]/page.tsx — the editor timeline of a verified assessment (lib/timeline.ts), replayed.
 * The learner and admins can always open it; anyone else only while the learner shares it and its credential is
 * valid (not withdrawn). Everyone else gets a 404, so a private replay can't be found here. Not indexed.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";
import { parseSlugs } from "@/lib/contests";
import { mockReport } from "@/lib/interview-server";
import { skillById } from "@/lib/skills";
import { eventsOf, parseTimeline } from "@/lib/timeline";
import { SITE_NAME } from "@/lib/site";
import TimelineReplay from "@/components/TimelineReplay";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Assessment replay", robots: { index: false } };

export default async function ReplayPage({ params }: { params: { id: string } }) {
  const mock = await prisma.mockInterview.findFirst({ where: { id: params.id, skill: { not: null } } });
  if (!mock) notFound();
  const viewer = await getSessionUser();
  const allowed = viewer?.id === mock.userId || viewer?.role === "ADMIN" || (mock.replayShared
    && !!(await prisma.credential.findFirst({ where: { kind: "assessment", ref: mock.id, revokedAt: null }, select: { id: true } })));
  if (!allowed) notFound();

  const report = await mockReport(mock);
  if (report.running && viewer?.id !== mock.userId) notFound();
  const timeline = parseTimeline(mock.timeline);
  const bySlug = new Map(report.problems.map((p) => [p.slug, p]));
  const problems = parseSlugs(mock.problems).flatMap((slug) => {
    const p = bySlug.get(slug);
    return p ? [{ slug, title: p.title, events: eventsOf(timeline, slug), signals: p.signals }] : [];
  });
  const skill = skillById(mock.skill!);

  return (
    <main className="min-h-screen bg-void text-bright px-4 py-10">
      <div className="max-w-4xl mx-auto space-y-6">
        <Link href="/" className="text-[12px] text-ghost hover:text-pale">{SITE_NAME}</Link>
        <div>
          <h1 className="font-serif text-3xl">Assessment replay</h1>
          <p className="text-[13px] text-ghost mt-1">
            {skill?.name ?? mock.skill}, {mock.level}: {report.passed ? "passed" : report.running ? "still running" : "not passed"}.
            Times are from the start of the assessment. This is what the learner&apos;s browser recorded: weigh it, don&apos;t
            treat it as proof either way.
          </p>
        </div>
        <TimelineReplay startedAt={mock.startedAt.getTime()} problems={problems} />
      </div>
    </main>
  );
}
