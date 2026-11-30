/**
 * GET  /api/projects/[id]/tests — the project's regression tests and their recent runs.
 * POST /api/projects/[id]/tests — add a test: { name, testbenchCode, testbenchLanguage? }.
 * Owner only (other users' projects are 404). components/TestsPanel.tsx runs them in the browser.
 */

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { MAX_TESTBENCH_CHARS, MAX_TESTS, ownProject } from "@/lib/test-suites";

export const dynamic = "force-dynamic";

const RUNS_SHOWN = 400;   // enough for the last runs-of-all of a full suite

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const own = await ownProject(params.id);
  if ("error" in own) return own.error;
  const [tests, runs] = await Promise.all([
    prisma.testCase.findMany({ where: { projectId: own.project.id }, orderBy: { createdAt: "asc" } }),
    prisma.testRun.findMany({ where: { projectId: own.project.id }, orderBy: { createdAt: "desc" }, take: RUNS_SHOWN }),
  ]);
  return NextResponse.json({ tests, runs });
}

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const own = await ownProject(params.id);
  if ("error" in own) return own.error;
  const { success } = await rateLimit(request, { limit: 30, windowMs: 60_000, prefix: "test-case", key: `user:${own.me.id}` });
  if (!success) return NextResponse.json({ error: "Too many changes. Please wait a moment." }, { status: 429 });
  const body = await request.json().catch(() => ({}));
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, 80) : "";
  const testbenchCode = typeof body?.testbenchCode === "string" ? body.testbenchCode : "";
  const testbenchLanguage = ["vhdl", "python"].includes(body?.testbenchLanguage) ? body.testbenchLanguage as string : "verilog";
  if (!name || !testbenchCode.trim()) return NextResponse.json({ error: "A test needs a name and a testbench." }, { status: 400 });
  if (testbenchCode.length > MAX_TESTBENCH_CHARS) return NextResponse.json({ error: "The testbench exceeds 512 KB." }, { status: 413 });
  if (await prisma.testCase.count({ where: { projectId: own.project.id } }) >= MAX_TESTS) {
    return NextResponse.json({ error: `A project can have up to ${MAX_TESTS} tests.` }, { status: 400 });
  }
  const test = await prisma.testCase.create({ data: { projectId: own.project.id, name, testbenchCode, testbenchLanguage } });
  return NextResponse.json({ test }, { status: 201 });
}
