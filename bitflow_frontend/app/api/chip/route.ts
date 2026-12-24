/**
 * /api/chip — the Living Chip (lib/chip/server.ts).
 *   GET                       every tile, and your own code; anyone may look
 *   POST { name, code }       check a design and start its layout: { id } to follow at GET /api/layout/<id>; { busy } means ask again
 *   PUT  { id, name, code }   that layout is done: put it on the chip, in place of your old tile
 *   DELETE                    take your tile off
 */
import { NextResponse } from "next/server";
import { getSessionUser, signInRequired } from "@/lib/auth-utils";
import { begin, chip, finish, passed, remove } from "@/lib/chip/server";
import { reportError } from "@/lib/error-log";
import { heavyBudget } from "@/lib/heavy-limit";
import { isJobId, layoutConfigured } from "@/lib/layout";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET() {
  try {
    return NextResponse.json(await chip(await getSessionUser()));
  } catch (err) {
    await reportError("[chip GET]", err);
    return NextResponse.json({ error: "Couldn't load the chip." }, { status: 500 });
  }
}

async function change(request: Request, done: boolean) {
  const user = await getSessionUser();
  if (!user) return signInRequired();
  if (!layoutConfigured()) return NextResponse.json({ error: "Chip layout isn't available right now." }, { status: 503 });
  // Asking again for a turn is a request too: once every few seconds for as long as someone waits.
  const { success } = await rateLimit(request, { limit: 120, windowMs: 10 * 60_000, prefix: "chip", key: `user:${user.id}` });
  if (!success) return NextResponse.json({ error: "That's a lot of requests. Please wait a few minutes." }, { status: 429 });
  const body = await request.json().catch(() => null) as { id?: unknown; name?: unknown; code?: unknown } | null;
  if (typeof body?.name !== "string" || typeof body.code !== "string" || (done && (typeof body.id !== "string" || !isJobId(body.id)))) return NextResponse.json({ error: "Send a name and code." }, { status: 400 });
  try {
    const spent = !done && (await passed(user.id, body.code)) ? null : await heavyBudget(request, user.id);      // waiting for a turn costs nothing
    if (spent) return spent;
    const name = body.name.replace(/\s+/g, " ").trim(), r = done ? await finish(body.id as string, user.id, name, body.code) : await begin(request, user.id, name, body.code);
    return r.ok ? NextResponse.json(r) : NextResponse.json({ error: r.error, busy: r.busy }, { status: r.status });
  } catch (err) {
    await reportError(`[chip ${done ? "PUT" : "POST"}]`, err);
    return NextResponse.json({ error: done ? "The finished layout couldn't be collected. Try again." : "The server didn't answer. Try again in a minute." }, { status: 502 });
  }
}
export const POST = (request: Request) => change(request, false);
export const PUT = (request: Request) => change(request, true);

export async function DELETE() {
  const user = await getSessionUser();
  if (!user) return signInRequired();
  await remove(user.id);
  return NextResponse.json({ ok: true });
}
