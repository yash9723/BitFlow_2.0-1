/**
 * /api/checks — check runs (lib/checks.ts), for the `bitflow` CLI, CI and the website.
 * Signed in, or `Authorization: Bearer <token>` with the "checks" scope (lib/api-tokens.ts).
 * POST { manifest, files: { path: text }, source?, label?, commit?, baseline? }: runs every check on the server and
 *       returns { id, url, report, comparison }. label names where it ran ("github:owner/repo@main"); with baseline
 *       (another label), comparison holds the change from that label's latest finished run (lib/checks.ts).
 *       The run is recorded as "running" first, so one that outlives the function's time limit still shows up.
 * GET:  your 30 most recent runs (no reports; GET /api/checks/[id] for one).
 */
import crypto from "crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { heavyBudget } from "@/lib/heavy-limit";
import { requestUser } from "@/lib/api-tokens";
import { checkFiles, compareMetrics, metricsOf, neededFiles, parseManifest, type CheckReport } from "@/lib/checks";
import { runChecks } from "@/lib/checks-server";

export const dynamic = "force-dynamic";

/** A run's label: letters, digits and . _ - / : @ # (e.g. "github:owner/repo@main", "github:owner/repo#pr-12"). */
const LABEL = /^[\w.\-/:@#]{1,200}$/;

/** The change from the latest finished run with the baseline label (not this one), or null baseline when there's none. */
async function compareWith(userId: string, baseline: string, excludeId: string, report: CheckReport) {
  const base = await prisma.checkRun.findFirst({
    where: { userId, label: baseline, report: { not: null }, id: { not: excludeId } }, orderBy: { createdAt: "desc" },
    select: { id: true, commitSha: true, finishedAt: true, report: true },
  });
  if (!base?.report) return { baseline: null, changes: [] };
  return {
    baseline: { id: base.id, url: `/checks/${base.id}`, commit: base.commitSha, at: base.finishedAt },
    changes: compareMetrics(metricsOf(JSON.parse(base.report)), metricsOf(report)),
  };
}
export const maxDuration = 300;

export async function GET(request: Request) {
  const me = await requestUser(request, "checks");
  if (!me) return NextResponse.json({ error: "Sign in, or send a BitFlow token." }, { status: 401 });
  const runs = await prisma.checkRun.findMany({
    where: { userId: me.id }, orderBy: { createdAt: "desc" }, take: 30,
    select: { id: true, source: true, status: true, createdAt: true, finishedAt: true },
  });
  return NextResponse.json({ runs });
}

export async function POST(request: Request) {
  const me = await requestUser(request, "checks");
  if (!me) return NextResponse.json({ error: "Sign in, or send a BitFlow token (Authorization: Bearer bf_…)." }, { status: 401 });
  const { success } = await rateLimit(request, { limit: 30, windowMs: 60 * 60_000, prefix: "check-run", key: `user:${me.id}` });
  if (!success) return NextResponse.json({ error: "That's a lot of check runs for one hour. Try again later." }, { status: 429 });
  const busy = await heavyBudget(request, me.id);
  if (busy) return busy;

  const body = await request.json().catch(() => null);
  const parsed = parseManifest(body?.manifest);
  if ("error" in parsed) return NextResponse.json({ error: `bitflow.json: ${parsed.error}` }, { status: 400 });
  const { manifest } = parsed;
  const bad = checkFiles(manifest, body?.files);
  if (bad) return NextResponse.json({ error: bad }, { status: 400 });
  const files = body.files as Record<string, string>;
  const source = ["cli", "web", "github"].includes(body?.source) ? body.source as string : "cli";
  const label = typeof body?.label === "string" && LABEL.test(body.label) ? body.label : null;
  const baseline = typeof body?.baseline === "string" && LABEL.test(body.baseline) ? body.baseline : null;
  const commitSha = typeof body?.commit === "string" && /^[0-9a-f]{7,40}$/i.test(body.commit) ? body.commit.toLowerCase() : null;

  const hash = crypto.createHash("sha256").update(JSON.stringify(manifest));
  for (const p of neededFiles(manifest)) hash.update(`\0${p}\0${files[p]}`);
  const run = await prisma.checkRun.create({
    data: { id: crypto.randomBytes(9).toString("base64url"), userId: me.id, source, label, commitSha, manifest: JSON.stringify(manifest), inputsSha: hash.digest("hex") },
    select: { id: true },
  });
  const report = await runChecks(manifest, files);
  await prisma.checkRun.update({ where: { id: run.id }, data: { status: report.status, report: JSON.stringify(report), finishedAt: new Date() } });
  return NextResponse.json({ id: run.id, url: `/checks/${run.id}`, report, comparison: baseline ? await compareWith(me.id, baseline, run.id, report) : null }, { status: 201 });
}
