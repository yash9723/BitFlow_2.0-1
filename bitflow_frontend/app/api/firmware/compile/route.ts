/** POST /api/firmware/compile { source } — C to a program for the board of /firmware, compiled by the simulator (api/routes/firmware.py). Runs nothing: the program runs in the browser. */
import { NextResponse } from "next/server";
import { getSessionUser, signInRequired } from "@/lib/auth-utils";
import { firmwareOnBackend } from "@/lib/backend";
import { reportError } from "@/lib/error-log";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
const MAX_CHARS = 40_000;

export async function POST(request: Request) {
  const user = await getSessionUser(); if (!user) return signInRequired();
  const { success } = await rateLimit(request, { limit: 60, windowMs: 5 * 60_000, prefix: "firmware", key: `user:${user.id}` });
  if (!success) return NextResponse.json({ ok: false, error: "That's a lot of builds. Please wait a few minutes." }, { status: 429 });
  const body = (await request.json().catch(() => null)) as { source?: unknown } | null;
  if (typeof body?.source !== "string" || !body.source.trim() || body.source.length > MAX_CHARS) return NextResponse.json({ ok: false, error: `Send some C, up to ${MAX_CHARS.toLocaleString("en")} characters.` }, { status: 400 });
  try { const { status, data } = await firmwareOnBackend(body.source); return NextResponse.json(status === 200 ? data : { ok: false, error: "The compiler didn't answer. Try again in a moment." }, { status: status === 200 ? 200 : 502 }); }
  catch (err) { await reportError("[firmware/compile POST]", err); return NextResponse.json({ ok: false, error: "The compiler didn't answer. Try again in a moment." }, { status: 502 }); }
}
