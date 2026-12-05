/**
 * /api/admin/reports — reported repos, shared designs and profiles (lib/repo.ts).
 * GET: items with open reports, most reported first, with the reasons.
 * PATCH { kind, ref, action: "keep" | "remove" }: keep it (its reports are closed, so the same people can't hide
 * it again), or remove it (a design is unlisted and unpublished; a profile is made private). Remove deletes the
 * reports, so the same people can report it again if the owner puts it back. Bans are on the Users tab.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { adminDenied } from "@/lib/auth-utils";
import { auditAdmin } from "@/lib/privacy-server";
import { REPORTS_TO_HIDE, isReportKind } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function GET() {
  const denied = await adminDenied();
  if (denied) return denied;
  const open = await prisma.contentReport.findMany({
    where: { dismissedAt: null }, orderBy: { createdAt: "desc" }, take: 500,
    select: { kind: true, ref: true, reason: true, createdAt: true },
  });
  const groups = new Map<string, { kind: string; ref: string; count: number; reasons: string[]; last: Date }>();
  for (const r of open) {
    const k = `${r.kind}:${r.ref}`;
    const g = groups.get(k) ?? { kind: r.kind, ref: r.ref, count: 0, reasons: [], last: r.createdAt };
    g.count++;
    if (r.reason && g.reasons.length < 5) g.reasons.push(r.reason);
    groups.set(k, g);
  }
  const list = Array.from(groups.values()).sort((a, b) => b.count - a.count || +b.last - +a.last).slice(0, 100);
  const designIds = list.filter((g) => g.kind === "design").map((g) => g.ref);
  const userIds = list.filter((g) => g.kind === "user").map((g) => g.ref);
  const [designs, users] = await Promise.all([
    prisma.sharedDesign.findMany({ where: { id: { in: designIds } }, select: { id: true, title: true, owner: { select: { username: true } } } }),
    prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, username: true } }),
  ]);
  const d = new Map(designs.map((x) => [x.id, x])), u = new Map(users.map((x) => [x.id, x]));
  return NextResponse.json({
    hideAt: REPORTS_TO_HIDE,
    reports: list.map((g) => g.kind === "design"
      ? { ...g, title: d.get(g.ref)?.title ?? "(deleted)", owner: d.get(g.ref)?.owner.username ?? null, href: `/s/${g.ref}` }
      : { ...g, title: u.get(g.ref)?.username ?? "(deleted)", owner: u.get(g.ref)?.username ?? null, href: u.get(g.ref) ? `/u/${u.get(g.ref)!.username}` : null }),
  });
}

export async function PATCH(request: Request) {
  const denied = await adminDenied();
  if (denied) return denied;
  const { kind, ref, action } = (await request.json().catch(() => ({}))) ?? {};
  if (!isReportKind(kind) || typeof ref !== "string" || (action !== "keep" && action !== "remove")) {
    return NextResponse.json({ error: "kind, ref and action (keep or remove) are required." }, { status: 400 });
  }
  if (action === "keep") await prisma.contentReport.updateMany({ where: { kind, ref, dismissedAt: null }, data: { dismissedAt: new Date() } });
  else {
    const clear = prisma.contentReport.deleteMany({ where: { kind, ref } });
    await prisma.$transaction(kind === "design"
      ? [clear, prisma.sharedDesign.updateMany({ where: { id: ref }, data: { public: false, slug: null, publishedAt: null } })]
      : [clear, prisma.user.updateMany({ where: { id: ref }, data: { publicProfile: false } })]);
  }
  await auditAdmin(`admin.report.${action}`, ref, kind);
  return NextResponse.json({ ok: true });
}
