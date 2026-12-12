/**
 * GET /api/admin/activity?user=<id>&kinds=run,visit&before=<iso>&limit=50 — what people did, newest first
 * (lib/admin-activity.ts), for staff with activity.read. `next` is the cursor for older items.
 */
import { NextResponse } from "next/server";
import { staffGate } from "@/lib/auth-utils";
import { timeline } from "@/lib/admin-activity";
import { parseKinds } from "@/lib/admin-activity-merge";
import { reportError } from "@/lib/error-log";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const gate = await staffGate("activity.read");
  if (gate.denied) return gate.denied;
  const p = new URL(request.url).searchParams;
  const before = p.get("before") ? new Date(p.get("before")!) : undefined;
  try {
    return NextResponse.json(await timeline({
      userId: p.get("user") || undefined,
      kinds: parseKinds(p.get("kinds")),
      before: before && !isNaN(+before) ? before : undefined,
      limit: Number(p.get("limit")) || 50,
    }));
  } catch (err) {
    await reportError("[GET /api/admin/activity] error:", err);
    return NextResponse.json({ error: "Couldn't load activity." }, { status: 500 });
  }
}
