/**
 * PATCH  /api/projects/[id]/tests/[testId] — rename a test or replace its testbench: { name?, testbenchCode? }.
 * DELETE /api/projects/[id]/tests/[testId] — remove a test (its runs go with it).
 * Owner only.
 */

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { MAX_TESTBENCH_CHARS, ownProject } from "@/lib/test-suites";

export const dynamic = "force-dynamic";

async function ownTest(id: string, testId: string) {
  const own = await ownProject(id);
  if (own.error) return { error: own.error };
  const test = await prisma.testCase.findFirst({ where: { id: testId, projectId: own.project.id }, select: { id: true } });
  return test ? { test } : { error: NextResponse.json({ error: "Test not found." }, { status: 404 }) };
}

export async function PATCH(request: Request, { params }: { params: { id: string; testId: string } }) {
  const own = await ownTest(params.id, params.testId);
  if ("error" in own) return own.error;
  const body = await request.json().catch(() => ({}));
  const data: { name?: string; testbenchCode?: string } = {};
  if (typeof body?.name === "string" && body.name.trim()) data.name = body.name.trim().slice(0, 80);
  if (typeof body?.testbenchCode === "string" && body.testbenchCode.trim()) {
    if (body.testbenchCode.length > MAX_TESTBENCH_CHARS) return NextResponse.json({ error: "The testbench exceeds 512 KB." }, { status: 413 });
    data.testbenchCode = body.testbenchCode;
  }
  if (!Object.keys(data).length) return NextResponse.json({ error: "Nothing to change." }, { status: 400 });
  const test = await prisma.testCase.update({ where: { id: own.test.id }, data });
  return NextResponse.json({ test });
}

export async function DELETE(_request: Request, { params }: { params: { id: string; testId: string } }) {
  const own = await ownTest(params.id, params.testId);
  if ("error" in own) return own.error;
  await prisma.testCase.delete({ where: { id: own.test.id } });
  return NextResponse.json({ ok: true });
}
