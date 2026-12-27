/**
 * lib/events.ts — daily counters in PageView (no user, no text): Ask's outcomes (/ask#...) and the product funnel
 * (/events#signup, #invite-accepted, #publish, #star, #follow, #email-verified, #core-play...), shown in /admin's analytics.
 * Server-side only; never throws.
 */
import { prisma } from "@/lib/prisma";

/** Add one to today's counter for `path`; returns the new count (0 if the write failed). */
export async function countPath(path: string): Promise<number> {
  const key = { day: new Date().toISOString().slice(0, 10), path, referrer: "" };
  const row = await prisma.pageView.upsert({ where: { day_path_referrer: key }, create: { ...key, count: 1 }, update: { count: { increment: 1 } } })
    .catch(() => prisma.pageView.update({ where: { day_path_referrer: key }, data: { count: { increment: 1 } } }).catch(() => null));
  return row?.count ?? 0;
}

export type ProductEvent = "signup" | "invite-accepted" | "publish" | "star" | "follow" | "email-verified"
  | "core-play" | "core-own-part" | "core-own-cpu" | "live-play" | "fab-made" | "fab-wafer" | "firmware-run" | "firmware-own-cpu" | "scripts-run" | "analog-sized";   // /core, /live, /fab, /firmware and /scripts (app/api/core/event)
export const EVENT_PREFIX = "/events#";
export const countEvent = (name: ProductEvent) => countPath(EVENT_PREFIX + name).then(() => undefined);
