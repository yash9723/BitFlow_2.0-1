/**
 * /api/ip — the verified IP library (lib/ip.ts).
 * GET ?q=:  published blocks (public), newest first, each with its latest version and badges.
 * POST { name, version, description, license, manifest, files, readme? }: publish a version (session, or a token
 *       with the "ip" scope). Every check in the manifest runs on the server first (lib/checks-server.ts recordRun);
 *       the version is stored only if the run passes, and its badges come from that run. A new name belongs to whoever
 *       publishes it first; later versions only from its owner, each higher than the last.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { heavyBudget } from "@/lib/heavy-limit";
import { requestUser } from "@/lib/api-tokens";
import { checkFiles, parseManifest } from "@/lib/checks";
import { recordRun } from "@/lib/checks-server";
import { badgesFrom, compareSemver, publishProblem, topModule } from "@/lib/ip";
import { PRIVACY_SELECT, publicName } from "@/lib/privacy";
import { recordActivity } from "@/lib/social-server";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const parse = <T,>(s: string | null, d: T): T => { try { return s ? JSON.parse(s) : d; } catch { return d; } };

export async function GET(request: Request) {
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().toLowerCase().slice(0, 60);
  const pkgs = await prisma.ipPackage.findMany({
    where: { owner: { bannedAt: null }, ...(q ? { OR: [{ name: { contains: q } }, { description: { contains: q } }] } : {}) },
    orderBy: { updatedAt: "desc" }, take: 100,
    select: { name: true, description: true, license: true, updatedAt: true, owner: { select: { id: true, username: true, ...PRIVACY_SELECT } },
              versions: { where: { yankedAt: null }, select: { version: true, badges: true, createdAt: true } } },
  });
  const blocks = pkgs.flatMap((p) => {
    const latest = [...p.versions].sort((a, b) => compareSemver(b.version, a.version))[0];
    return latest ? [{ name: p.name, description: p.description, license: p.license, owner: publicName(p.owner), updatedAt: p.updatedAt,
                       version: latest.version, badges: parse(latest.badges, []) }] : [];
  });
  return NextResponse.json({ blocks }, { headers: { "Cache-Control": "public, max-age=60" } });
}

export async function POST(request: Request) {
  const me = await requestUser(request, "ip");
  if (!me) return NextResponse.json({ error: "Sign in, or send a BitFlow token with the ip scope." }, { status: 401 });
  const { success } = await rateLimit(request, { limit: 20, windowMs: 24 * 60 * 60_000, prefix: "ip-publish", key: `user:${me.id}` });
  if (!success) return NextResponse.json({ error: "That's a lot of publishing for one day. Try again tomorrow." }, { status: 429 });

  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name : "";
  const pkg = name ? await prisma.ipPackage.findUnique({ where: { name }, select: { id: true, ownerId: true, versions: { select: { version: true } } } }) : null;
  if (pkg && pkg.ownerId !== me.id) return NextResponse.json({ error: `${name} belongs to someone else. Pick another name.` }, { status: 403 });
  const latest = pkg?.versions.map((v) => v.version).sort(compareSemver).pop() ?? null;
  const problem = publishProblem({ name: body?.name, version: body?.version, license: body?.license, description: body?.description }, latest);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  const parsed = parseManifest(body?.manifest);
  if ("error" in parsed) return NextResponse.json({ error: `bitflow.json: ${parsed.error}` }, { status: 400 });
  const { manifest } = parsed;
  if (!manifest.tests.length) return NextResponse.json({ error: "A published block needs at least one testbench in its manifest." }, { status: 400 });
  const bad = checkFiles(manifest, body?.files);
  if (bad) return NextResponse.json({ error: bad }, { status: 400 });
  const files = body.files as Record<string, string>;
  const readme = typeof body?.readme === "string" ? body.readme.slice(0, 64 * 1024) : null;
  const busy = await heavyBudget(request, me.id);
  if (busy) return busy;

  const run = await recordRun(me.id, manifest, files, { source: "cli", label: `ip:${name}@${body.version}`, commitSha: null });
  if (run.report.status !== "pass") {
    return NextResponse.json({
      error: run.report.status === "fail" ? "Not published: a check failed. Fix it and publish again." : "Not published: a check couldn't run. Try again in a moment.",
      checkRun: `/checks/${run.id}`, report: run.report,
    }, { status: run.report.status === "fail" ? 422 : 503 });
  }

  const top = topModule(manifest.sources.map((s) => ({ name: s, text: files[s] })));
  const version = await prisma.$transaction(async (tx) => {
    const p = pkg ?? await tx.ipPackage.create({ data: { name, ownerId: me.id, description: body.description.trim(), license: body.license }, select: { id: true } });
    if (pkg) await tx.ipPackage.update({ where: { id: pkg.id }, data: { description: body.description.trim(), license: body.license } });
    return tx.ipVersion.create({
      data: { packageId: p.id, version: body.version, manifest: JSON.stringify(manifest), files: JSON.stringify(files), sha256: run.sha,
              readme, top: top ? JSON.stringify(top) : null, badges: JSON.stringify(badgesFrom(run.report)), checkRunId: run.id },
      select: { version: true },
    });
  });
  await recordActivity(me.id, "ip", name, `${name}@${version.version}`, `/ip/${name}`);
  return NextResponse.json({ name, version: version.version, url: `/ip/${name}`, checkRun: `/checks/${run.id}` }, { status: 201 });
}
