/** GET /api/checks/[id] — one of your check runs, with its report (lib/checks.ts). Session or "checks" token. */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requestUser } from "@/lib/api-tokens";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: { id: string } }) {
  const me = await requestUser(request, "checks");
  if (!me) return NextResponse.json({ error: "Sign in, or send a BitFlow token." }, { status: 401 });
  const run = await prisma.checkRun.findFirst({ where: { id: params.id, userId: me.id } });
  if (!run) return NextResponse.json({ error: "Check run not found." }, { status: 404 });
  const parse = (s: string | null) => { try { return s ? JSON.parse(s) : null; } catch { return null; } };
  return NextResponse.json({
    id: run.id, source: run.source, status: run.status, createdAt: run.createdAt, finishedAt: run.finishedAt,
    inputsSha: run.inputsSha, manifest: parse(run.manifest), report: parse(run.report),
  });
}
