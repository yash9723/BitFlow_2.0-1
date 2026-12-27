/**
 * POST /api/core/event?name=... — counts that someone played on /core, ran it on a part of their own, or on a whole CPU
 * of their own, or that someone changed the code on /live, made a whole chip on /fab, or changed its wafers. A daily number and nothing else (lib/events.ts), under the same rules as page views: not with Do Not
 * Track or Global Privacy Control, not for under-18s. Always 204.
 */
import { getSessionUser } from "@/lib/auth-utils";
import { countEvent } from "@/lib/events";
import { isMinor } from "@/lib/privacy";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const NAMES = ["core-play", "core-own-part", "core-own-cpu", "live-play", "fab-made", "fab-wafer", "firmware-run", "firmware-own-cpu", "scripts-run", "analog-sized"] as const;

export async function POST(request: Request) {
  const none = new Response(null, { status: 204 }), h = request.headers;
  if (h.get("dnt") === "1" || h.get("sec-gpc") === "1") return none;
  const name = NAMES.find((n) => n === new URL(request.url).searchParams.get("name"));
  if (!name || isMinor(await getSessionUser().catch(() => null))) return none;
  if ((await rateLimit(request, { limit: 20, anonymousLimit: 400, windowMs: 60_000, prefix: "core-event" })).success) await countEvent(name);
  return none;
}
