/** POST /api/scripts/draw { id } — files for one try at a task of /scripts: five sets that the learner hasn't seen, and a signed ticket that says which they are (lib/scripts/judge.ts). */
import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { getSessionUser, signInRequired } from "@/lib/auth-utils";
import { POOL, draw, ticketFor } from "@/lib/scripts/judge";
import { taskById } from "@/lib/scripts/tasks";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getSessionUser(); if (!user) return signInRequired();
  const { success } = await rateLimit(request, { limit: 40, windowMs: 5 * 60_000, prefix: "scripts-draw", key: `user:${user.id}` });
  if (!success) return NextResponse.json({ ok: false, error: "That's a lot of tries. Please wait a few minutes." }, { status: 429 });
  const body = (await request.json().catch(() => null)) as { id?: unknown } | null, task = taskById(body?.id); if (!task) return NextResponse.json({ ok: false, error: "There's no such task." }, { status: 404 });
  const sets = draw(task.id, () => randomInt(1 << 30) / (1 << 30)); return NextResponse.json({ ok: true, ticket: ticketFor(user.id, task.id, sets), sets: sets.map((s) => POOL[task.id][s].z) }, { headers: { "cache-control": "no-store" } });
}
