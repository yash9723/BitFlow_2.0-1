/**
 * GET /api/badge?user=<username>&label=<label> — a README badge (lib/badge.ts): the status of that learner's latest
 * finished check run with that label, e.g. label=github:owner/repo@main. Only for learners with a public profile;
 * anyone else, an unknown label, or no finished run gives the same grey "unknown", so nothing private can be probed.
 */
import { prisma } from "@/lib/prisma";
import { badgeSvg } from "@/lib/badge";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const username = q.get("user") ?? "", label = q.get("label") ?? "";
  let status = "unknown";
  if (username && label && label.length <= 200) {
    const user = await prisma.user.findUnique({ where: { username }, select: { id: true, publicProfile: true } });
    if (user?.publicProfile) {
      const run = await prisma.checkRun.findFirst({
        where: { userId: user.id, label, finishedAt: { not: null } }, orderBy: { createdAt: "desc" }, select: { status: true },
      });
      status = run?.status ?? "unknown";
    }
  }
  return new Response(badgeSvg(status), {
    headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "public, max-age=300", "Access-Control-Allow-Origin": "*" },
  });
}
