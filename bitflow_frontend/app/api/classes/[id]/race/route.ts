/**
 * GET /api/classes/[id]/race — the Core League's boards for this class's students (lib/core/league-server.ts classRace).
 * Members only. Teachers see usernames, as in the progress grid; students see each other as on the public boards.
 */
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth-utils";
import { classRole } from "@/lib/classes";
import { classRace } from "@/lib/core/league-server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const me = await getSessionUser();
  if (!me) return NextResponse.json({ error: "Sign in to view this class." }, { status: 401 });
  const role = await classRole(params.id, me);
  if (!role) return NextResponse.json({ error: "Class not found." }, { status: 404 });
  const students = await prisma.classMember.findMany({ where: { classId: params.id, role: "STUDENT" }, select: { userId: true } });
  return NextResponse.json(await classRace(me.id, students.map((s) => s.userId), role === "TEACHER"));
}
