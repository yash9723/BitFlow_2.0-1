/**
 * POST /api/equivalence — is a revised design equivalent to a reference one? (Yosys miter + SAT,
 * api/routes/synthesize.py POST /equivalence.)
 *
 * Body: { goldCode, gateCode, cycles?: 1..24 }  (Verilog; gold is the reference, gate the revision)
 * Returns { status: "differs", cycles, vcd_base64 } with the shortest input sequence from reset where
 * the outputs differ; { status: "no_difference", cycles, proven } where proven means k-induction
 * showed they match for every length; or { status: "unknown", reason }.
 * Signed-in users only, rate-limited like /api/formal.
 */

import { NextResponse } from "next/server";
import { equivalenceOnBackend } from "@/lib/backend";
import { rateLimit } from "@/lib/rate-limit";
import { heavyBudget } from "@/lib/heavy-limit";
import { getSessionUser, signInRequired } from "@/lib/auth-utils";
import { reportError } from "@/lib/error-log";

export const dynamic = "force-dynamic";

const MAX_SOURCE_CHARS = 512 * 1024;

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return signInRequired();
  const { success } = await rateLimit(request, { limit: 15, windowMs: 60_000, prefix: "equivalence", key: `user:${user.id}` });
  if (!success) return NextResponse.json({ error: "Too many equivalence checks. Please wait a moment." }, { status: 429 });
  const busy = await heavyBudget(request, user.id);
  if (busy) return busy;

  const body = await request.json().catch(() => ({}));
  const { goldCode, gateCode } = body ?? {};
  const cycles = Number.isInteger(body?.cycles) ? Math.min(24, Math.max(1, body.cycles)) : 16;
  if (typeof goldCode !== "string" || !goldCode.trim() || typeof gateCode !== "string" || !gateCode.trim()) {
    return NextResponse.json({ error: "Both designs are required." }, { status: 400 });
  }
  if (goldCode.length > MAX_SOURCE_CHARS || gateCode.length > MAX_SOURCE_CHARS) {
    return NextResponse.json({ error: "Source exceeds 512 KB." }, { status: 413 });
  }
  try {
    const { status, data } = await equivalenceOnBackend(goldCode, gateCode, cycles);
    if (status !== 200) return NextResponse.json({ error: data?.detail || data?.error || "The equivalence check failed." }, { status });
    return NextResponse.json(data);
  } catch (err) {
    await reportError("[equivalence] backend unreachable:", err);
    return NextResponse.json({ error: "The equivalence server isn't reachable right now." }, { status: 502 });
  }
}
