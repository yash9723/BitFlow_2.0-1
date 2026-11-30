/**
 * POST /api/projects/[id]/tests/runs — record one "Run all":
 *   { batchId, versionId?, results: [{ testCaseId, passed, durationMs?, summary? }] }
 * The tests run in the browser (components/TestsPanel.tsx); this keeps their results so the panel can
 * show them across runs. Only the project's latest KEEP_BATCHES runs-of-all are kept. Owner only.
 */

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { KEEP_BATCHES, MAX_TESTS, ownProject } from "@/lib/test-suites";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const own = await ownProject(params.id);
  if ("error" in own) return own.error;
  const { success } = await rateLimit(request, { limit: 20, windowMs: 60_000, prefix: "test-run", key: `user:${own.me.id}` });
  if (!success) return NextResponse.json({ error: "Too many runs. Please wait a moment." }, { status: 429 });

  const body = await request.json().catch(() => ({}));
  const batchId = typeof body?.batchId === "string" && /^[\w-]{8,64}$/.test(body.batchId) ? body.batchId : null;
  const results: unknown[] = Array.isArray(body?.results) ? body.results.slice(0, MAX_TESTS) : [];
  if (!batchId || !results.length) return NextResponse.json({ error: "batchId and results are required." }, { status: 400 });

  const projectId = own.project.id;
  const testIds = new Set((await prisma.testCase.findMany({ where: { projectId }, select: { id: true } })).map((t) => t.id));
  const versionId = typeof body?.versionId === "string"
    && await prisma.projectVersion.findFirst({ where: { id: body.versionId, projectId }, select: { id: true } }) ? body.versionId as string : null;
  const rows = results.flatMap((r) => {
    const x = r as { testCaseId?: unknown; passed?: unknown; durationMs?: unknown; summary?: unknown };
    if (typeof x.testCaseId !== "string" || !testIds.has(x.testCaseId) || typeof x.passed !== "boolean") return [];
    return [{
      projectId, batchId, versionId, testCaseId: x.testCaseId, passed: x.passed,
      durationMs: Number.isInteger(x.durationMs) ? Math.max(0, x.durationMs as number) : null,
      summary: typeof x.summary === "string" ? x.summary.slice(0, 200) : null,
    }];
  });
  if (!rows.length) return NextResponse.json({ error: "No results for this project's tests." }, { status: 400 });
  await prisma.testRun.createMany({ data: rows });

  // Keep the latest KEEP_BATCHES runs-of-all.
  const batches = await prisma.testRun.groupBy({ by: ["batchId"], where: { projectId }, _min: { createdAt: true }, orderBy: { _min: { createdAt: "desc" } } });
  const old = batches.slice(KEEP_BATCHES).map((b) => b.batchId);
  if (old.length) await prisma.testRun.deleteMany({ where: { projectId, batchId: { in: old } } });

  return NextResponse.json({ saved: rows.length }, { status: 201 });
}
