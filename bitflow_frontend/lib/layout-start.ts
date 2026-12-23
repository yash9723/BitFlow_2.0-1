/**
 * lib/layout-start.ts — the one way a layout starts: from the Sandbox, the after-layout board and speed runs. There is one
 * machine (layout/cloudrun) and Google's free allowance pays for it, so starts are counted here: MONTHLY_LAYOUTS for the
 * whole site and DAILY_LAYOUTS for one learner. Waiting for a turn costs nothing. Server only.
 */
import { EVENT_PREFIX, countPath } from "@/lib/events";
import { layoutFetch } from "@/lib/layout";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";

export const MONTHLY_LAYOUTS = 150, DAILY_LAYOUTS = 10;
const COUNTER = `${EVENT_PREFIX}layout`, DAY_MS = 86_400_000;
/** Routes that start or follow a layout need this long: a new machine takes about ten seconds, a waiting poll twenty. */
export const POLL_S = 20;

export interface LayoutJob { verilog: string; top: string; clock?: string; period_ns: number; platform: "sky130hd"; overrides?: Record<string, string | number | boolean> }
export type Started =
  | { ok: true; id: string; state: string; cached: boolean }
  | { ok: false; /** Ask again in a few seconds: the machine has someone else's layout. */ busy: boolean; status: number; error: string };

const no = (status: number, error: string, busy = false): Started => ({ ok: false, busy, status, error });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Why this learner can't start one now, or null. `now` for the check script. */
export function overLimit(site: number, mine: number, now = new Date()): string | null {
  if (site >= MONTHLY_LAYOUTS) {
    const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
    return `This month's ${MONTHLY_LAYOUTS} chip layouts are used up. There are new ones on ${next}.`;
  }
  return mine >= DAILY_LAYOUTS ? `That's ${DAILY_LAYOUTS} layouts in a day, the most one person can run. Come back tomorrow.` : null;
}

export async function startLayout(request: Request, userId: string, job: LayoutJob): Promise<Started> {
  const tries = await rateLimit(request, { limit: 120, windowMs: 10 * 60_000, prefix: "layout-try", key: `user:${userId}` });
  if (!tries.success) return no(429, "That's a lot of requests. Please wait a few minutes.");
  const now = new Date(), key = `layout-day:user:${userId}`;
  const [month, day] = await Promise.all([
    prisma.pageView.aggregate({ _sum: { count: true }, where: { path: COUNTER, day: { startsWith: now.toISOString().slice(0, 7) } } }),
    prisma.rateLimit.findUnique({ where: { key } }),
  ]);
  const stop = overLimit(month._sum.count ?? 0, day && day.resetAt > now ? day.count : 0, now);
  if (stop) return no(403, stop);

  // 503 is a machine that has done its one job and is ending: the same request again gets a new one.
  for (let i = 0; i < 4; i++) {
    if (i) await sleep(1500);
    const res = await layoutFetch("/jobs", userId, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(job) }, 25_000).catch(() => null);
    if (!res || res.status >= 500) continue;
    const data = await res.json().catch(() => ({}));
    if (res.status === 429) return no(429, typeof data?.detail === "string" ? data.detail : "The layout machine is busy.", true);
    if (!res.ok || typeof data.id !== "string") {
      const problems = data?.detail?.problems;
      return no(res.ok ? 502 : res.status, Array.isArray(problems) ? problems.join(" ") : typeof data?.detail === "string" ? data.detail : "The layout couldn't start.");
    }
    if (!data.cached) await Promise.all([countPath(COUNTER), rateLimit(request, { limit: DAILY_LAYOUTS, windowMs: DAY_MS, prefix: "layout-day", key: `user:${userId}` })]);
    return { ok: true, id: data.id, state: data.state, cached: !!data.cached };
  }
  return no(502, "The layout service didn't answer. Try again in a minute.");
}

/** A job's state. The service holds the answer until something changes, or POLL_S: its machine only runs while it's being asked. */
export const layoutNews = (id: string, userId: string) => layoutFetch(`/jobs/${id}?wait=${POLL_S}`, userId, {}, (POLL_S + 20) * 1000);
