/**
 * /api/admin/reports — reported repos, shared designs and profiles (lib/repo.ts).
 * GET: items with open reports, most reported first, with the reasons.
 * PATCH { kind, ref, action: "keep" | "remove", reason? }: keep it (its reports are closed, so the same people can't
 * hide it again), or remove it (a design is taken down with the reason, as on /admin/content; a profile is made
 * private; a tile is taken off the Living Chip). Remove deletes the reports, so the same people can report it again if it comes back. Bans are on the
 * user page.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { staffGate } from "@/lib/auth-utils";
import { nameFor } from "@/lib/chip/server";
import { PRIVACY_SELECT } from "@/lib/privacy";
import { audit } from "@/lib/privacy-server";
import { REPORTS_TO_HIDE, isReportKind } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function GET() {
  const gate = await staffGate("reports");
  if (gate.denied) return gate.denied;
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
  const tileIds = list.filter((g) => g.kind === "tile").map((g) => g.ref);
  const [designs, users, tiles] = await Promise.all([
    prisma.sharedDesign.findMany({ where: { id: { in: designIds } }, select: { id: true, title: true, owner: { select: { username: true } } } }),
    prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, username: true } }),
    prisma.chipTile.findMany({ where: { id: { in: tileIds } }, select: { id: true, name: true, user: { select: { id: true, username: true, ...PRIVACY_SELECT } } } }),
  ]);
  const d = new Map(designs.map((x) => [x.id, x])), u = new Map(users.map((x) => [x.id, x])), t = new Map(tiles.map((x) => [x.id, x]));
  return NextResponse.json({
    hideAt: REPORTS_TO_HIDE,
    reports: list.map((g) => g.kind === "tile"
      ? { ...g, title: t.has(g.ref) ? nameFor(t.get(g.ref)!.name, t.get(g.ref)!.user, null) : "(deleted)", owner: t.get(g.ref)?.user.username ?? null, href: t.has(g.ref) ? `/chip?tile=${g.ref}` : null }
      : g.kind === "design"
      ? { ...g, title: d.get(g.ref)?.title ?? "(deleted)", owner: d.get(g.ref)?.owner.username ?? null, href: `/s/${g.ref}` }
      : { ...g, title: u.get(g.ref)?.username ?? "(deleted)", owner: u.get(g.ref)?.username ?? null, href: u.get(g.ref) ? `/u/${u.get(g.ref)!.username}` : null }),
  });
}

export async function PATCH(request: Request) {
  const gate = await staffGate("reports");
  if (gate.denied) return gate.denied;
  const { kind, ref, action, reason } = (await request.json().catch(() => ({}))) ?? {};
  const why = typeof reason === "string" && reason.trim() ? reason.trim().slice(0, 300) : "Removed after reports";
  if (!isReportKind(kind) || typeof ref !== "string" || (action !== "keep" && action !== "remove")) {
    return NextResponse.json({ error: "kind, ref and action (keep or remove) are required." }, { status: 400 });
  }
  if (action === "keep") await prisma.contentReport.updateMany({ where: { kind, ref, dismissedAt: null }, data: { dismissedAt: new Date() } });
  else {
    const clear = prisma.contentReport.deleteMany({ where: { kind, ref } });
    await prisma.$transaction(kind === "tile" ? [clear, prisma.chipTile.deleteMany({ where: { id: ref } })] : kind === "design"
      ? [clear, prisma.sharedDesign.updateMany({ where: { id: ref }, data: { public: false, removedAt: new Date(), removedReason: why } })]
      : [clear, prisma.user.updateMany({ where: { id: ref }, data: { publicProfile: false } })]);
  }
  await audit(gate.user.id, `admin.report.${action}`, ref, action === "remove" ? `${kind}: ${why}` : kind);
  return NextResponse.json({ ok: true });
}
