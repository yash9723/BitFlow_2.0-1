/**
 * /api/ip/[name] — one block in the IP library (lib/ip.ts). Public.
 * GET ?version=x.y.z: the block, its versions, and one version in full (files included): the latest one that isn't
 *       yanked, unless a version is asked for (a yanked version can still be fetched by number, for repeatable builds).
 * DELETE ?version=x.y.z: yank that version (owner only). It stays readable but is no longer offered as the latest.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";
import { isStaff } from "@/lib/admin-rules";
import { compareSemver } from "@/lib/ip";
import { PRIVACY_SELECT, publicName } from "@/lib/privacy";

export const dynamic = "force-dynamic";

const parse = <T,>(s: string | null, d: T): T => { try { return s ? JSON.parse(s) : d; } catch { return d; } };

export async function GET(request: Request, { params }: { params: { name: string } }) {
  const want = new URL(request.url).searchParams.get("version");
  const pkg = await prisma.ipPackage.findUnique({
    where: { name: params.name },
    select: { name: true, description: true, license: true, createdAt: true, removedAt: true, owner: { select: { id: true, username: true, bannedAt: true, ...PRIVACY_SELECT } },
              versions: { select: { version: true, createdAt: true, yankedAt: true, badges: true } } },
  });
  const me = pkg?.removedAt ? await getSessionUser() : null;
  // A ban hides their blocks; a staff takedown hides one from everyone but its owner and staff.
  if (!pkg || pkg.owner.bannedAt || (pkg.removedAt && !isStaff(me?.role) && me?.id !== pkg.owner.id)) {
    return NextResponse.json({ error: "No block by that name." }, { status: 404 });
  }
  const versions = [...pkg.versions].sort((a, b) => compareSemver(b.version, a.version));
  const pick = want ? versions.find((v) => v.version === want) : versions.find((v) => !v.yankedAt);
  if (!pick) return NextResponse.json({ error: want ? `No version ${want}.` : "Every version is yanked." }, { status: 404 });
  const v = await prisma.ipVersion.findFirst({
    where: { package: { name: pkg.name }, version: pick.version },
    select: { version: true, manifest: true, files: true, sha256: true, readme: true, top: true, badges: true, checkRunId: true, yankedAt: true, createdAt: true },
  });
  return NextResponse.json({
    name: pkg.name, description: pkg.description, license: pkg.license, owner: publicName(pkg.owner), createdAt: pkg.createdAt,
    versions: versions.map((x) => ({ version: x.version, createdAt: x.createdAt, yanked: !!x.yankedAt, badges: parse(x.badges, []) })),
    version: v && { ...v, manifest: parse(v.manifest, null), files: parse(v.files, {}), top: parse(v.top, null), badges: parse(v.badges, []) },
  }, { headers: { "Cache-Control": "public, max-age=60" } });
}

export async function DELETE(request: Request, { params }: { params: { name: string } }) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const version = new URL(request.url).searchParams.get("version") ?? "";
  const v = await prisma.ipVersion.findFirst({ where: { version, package: { name: params.name, ownerId: me.id } }, select: { id: true, yankedAt: true } });
  if (!v) return NextResponse.json({ error: "Not found, or not yours." }, { status: 404 });
  const yankedAt = v.yankedAt ?? (await prisma.ipVersion.update({ where: { id: v.id }, data: { yankedAt: new Date() } })).yankedAt;
  return NextResponse.json({ yankedAt });
}
