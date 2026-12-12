/**
 * Staff takedowns of what people publish.
 *
 * GET   /api/admin/content?kind=repo|ip|cert&q=&status=removed — up to 50, newest first; q matches title, slug,
 *       package name, certificate id or owner username.
 * PATCH /api/admin/content { kind, id, action, reason } —
 *   repo | ip: "hide" (not found for everyone but the owner and staff, who see the reason) or "restore"
 *   cert:      "revoke" (/verify shows it as revoked) or "restore"
 * Repos and IP need content.hide (moderators too); certificates need the certificates permission (admins).
 * Every change needs a reason and is in the audit trail.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { staffGate } from "@/lib/auth-utils";
import { can, reasonProblem } from "@/lib/admin-rules";
import { audit } from "@/lib/privacy-server";

export const dynamic = "force-dynamic";

const KINDS = ["repo", "ip", "cert"] as const;
type Kind = (typeof KINDS)[number];
const isKind = (k: unknown): k is Kind => (KINDS as readonly unknown[]).includes(k);
const owner = { select: { id: true, username: true } } as const;

export async function GET(request: Request) {
  const gate = await staffGate("content.hide");
  if (gate.denied) return gate.denied;
  const p = new URL(request.url).searchParams;
  const kind = isKind(p.get("kind")) ? (p.get("kind") as Kind) : "repo";
  const q = (p.get("q") ?? "").trim().slice(0, 60);
  const removed = p.get("status") === "removed";

  if (kind === "repo") {
    const items = await prisma.sharedDesign.findMany({
      where: {
        ...(removed ? { removedAt: { not: null } } : { OR: [{ public: true }, { publishedAt: { not: null } }, { removedAt: { not: null } }] }),
        ...(q ? { AND: [{ OR: [{ title: { contains: q } }, { slug: { contains: q } }, { id: q }, { owner: { username: { contains: q } } }] }] } : {}),
      },
      orderBy: { updatedAt: "desc" }, take: 50,
      select: { id: true, title: true, slug: true, public: true, stars: true, publishedAt: true, removedAt: true, removedReason: true, updatedAt: true, owner },
    });
    return NextResponse.json({ kind, items: items.map((d) => ({ ...d, href: d.slug ? `/u/${encodeURIComponent(d.owner.username)}/${d.slug}` : `/s/${d.id}` })) });
  }
  if (kind === "ip") {
    const items = await prisma.ipPackage.findMany({
      where: { ...(removed ? { removedAt: { not: null } } : {}), ...(q ? { OR: [{ name: { contains: q } }, { owner: { username: { contains: q } } }] } : {}) },
      orderBy: { updatedAt: "desc" }, take: 50,
      select: { id: true, name: true, description: true, stars: true, removedAt: true, removedReason: true, updatedAt: true, owner },
    });
    return NextResponse.json({ kind, items: items.map((d) => ({ ...d, title: d.name, href: `/ip/${encodeURIComponent(d.name)}` })) });
  }
  const items = await prisma.certificate.findMany({
    where: { ...(removed ? { revokedAt: { not: null } } : {}), ...(q ? { OR: [{ id: q }, { track: { contains: q } }, { user: { username: { contains: q } } }] } : {}) },
    orderBy: { issuedAt: "desc" }, take: 50,
    select: { id: true, track: true, issuedAt: true, revokedAt: true, revokedReason: true, user: owner },
  });
  return NextResponse.json({ kind, items: items.map(({ user, revokedAt, revokedReason, ...c }) => ({ ...c, owner: user, title: c.track, removedAt: revokedAt, removedReason: revokedReason, href: `/verify/${c.id}` })) });
}

export async function PATCH(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const kind = body?.kind, id = body?.id, action = body?.action;
  if (!isKind(kind) || typeof id !== "string" || !id) return NextResponse.json({ error: "kind (repo, ip or cert) and id are required." }, { status: 400 });
  const gate = await staffGate(kind === "cert" ? "certificates" : "content.hide");
  if (gate.denied) return gate.denied;
  const ok = kind === "cert" ? ["revoke", "restore"] : ["hide", "restore"];
  if (typeof action !== "string" || !ok.includes(action)) return NextResponse.json({ error: `action must be ${ok.join(" or ")}.` }, { status: 400 });
  const why = reasonProblem(body?.reason);
  if (why) return NextResponse.json({ error: why }, { status: 400 });
  const reason = String(body!.reason).trim();
  const off = action !== "restore";

  const n = kind === "repo"
    ? (await prisma.sharedDesign.updateMany({ where: { id }, data: off ? { removedAt: new Date(), removedReason: reason } : { removedAt: null, removedReason: null } })).count
    : kind === "ip"
      ? (await prisma.ipPackage.updateMany({ where: { id }, data: off ? { removedAt: new Date(), removedReason: reason } : { removedAt: null, removedReason: null } })).count
      : (await prisma.certificate.updateMany({ where: { id }, data: off ? { revokedAt: new Date(), revokedReason: reason } : { revokedAt: null, revokedReason: null } })).count;
  if (!n) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const ownerId = kind === "repo" ? (await prisma.sharedDesign.findUnique({ where: { id }, select: { ownerId: true } }))?.ownerId
    : kind === "ip" ? (await prisma.ipPackage.findUnique({ where: { id }, select: { ownerId: true } }))?.ownerId
      : (await prisma.certificate.findUnique({ where: { id }, select: { userId: true } }))?.userId;
  // Logged against the owner, so it shows on their user page; the item is in the detail.
  await audit(gate.user.id, `admin.content.${kind}.${action}`, ownerId ?? id, `${id}: ${reason}`);
  return NextResponse.json({ ok: true, canCerts: can(gate.user.role, "certificates") });
}
