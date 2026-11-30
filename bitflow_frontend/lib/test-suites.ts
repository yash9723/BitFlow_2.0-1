/**
 * lib/test-suites.ts — shared by the regression-suite routes (app/api/projects/[id]/tests/**):
 * the owner check and the limits. Server only.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";

export const MAX_TESTS = 50;
export const MAX_TESTBENCH_CHARS = 512 * 1024;
/** Runs-of-all kept per project; older ones are dropped when a new one is saved. */
export const KEEP_BATCHES = 30;

/** The signed-in user and their project, or the response to send (401, or 404 for anyone else's). */
export async function ownProject(id: string) {
  const me = await getSessionUser();
  if (!me) return { error: NextResponse.json({ error: "Sign in to use test suites." }, { status: 401 }) };
  const project = await prisma.project.findFirst({ where: { id, ownerId: me.id }, select: { id: true } });
  return project ? { me, project } : { error: NextResponse.json({ error: "Project not found." }, { status: 404 }) };
}
