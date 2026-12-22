/** POST /api/bench/runs { model } — start or carry on a Bench run (lib/bench/server.ts begin). Session, or a token with the bench scope. */
import { NextResponse } from "next/server";
import { requestUser } from "@/lib/api-tokens";
import { begin } from "@/lib/bench/server";
import { reportError } from "@/lib/error-log";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await requestUser(request, "bench");
  if (!user) return NextResponse.json({ error: "Sign in, or send a token with the bench scope." }, { status: 401 });
  if (!(await rateLimit(request, { limit: 20, windowMs: 60 * 60_000, prefix: "bench-run", key: `user:${user.id}` })).success) return NextResponse.json({ error: "Too many runs started. Try again in an hour." }, { status: 429 });
  const body = await request.json().catch(() => null) as { model?: unknown } | null;
  try {
    const run = await begin(user.id, typeof body?.model === "string" ? body.model : "");
    return NextResponse.json(run, { status: "error" in run ? 400 : 200 });
  } catch (err) {
    await reportError("[bench/runs POST]", err);
    return NextResponse.json({ error: "Couldn't start the run." }, { status: 500 });
  }
}
