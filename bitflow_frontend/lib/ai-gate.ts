/**
 * lib/ai-gate.ts — the checks every AI feature runs before it spends money, in one place so they can't drift:
 * guardian consent for under-18s (DPDP), off during a mock interview, per-user minute and day limits, and the
 * site-wide daily ceiling and budget (lib/ai-budget.ts). The day and site counters are shared, so the tutor
 * (app/api/ai/chat) and BitStorm answers (app/api/ask) draw on the same allowance.
 */
import { NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import { budgetState, spentTodayPaise, type BudgetState } from "@/lib/ai-budget";
import { canUseAi, type PrivacyUser } from "@/lib/privacy";
import { activeMock } from "@/lib/interview-server";

const MAX_PER_DAY = 200;    // a per-user ceiling on what AI features can cost
/**
 * A ceiling on what AI can cost the whole site per day, whoever asks (AI_GLOBAL_PER_DAY overrides it). The per-user
 * limits stop one person; this stops many. Provider spend has no hard stop of its own, so past this AI features say
 * they are resting until tomorrow instead of running up a bill.
 */
const GLOBAL_PER_DAY = (() => { const n = Number(process.env.AI_GLOBAL_PER_DAY); return Number.isFinite(n) && n > 0 ? Math.floor(n) : 2000; })();

/** The response to return when the user may not use AI now (`name` begins its messages), or today's budget state. */
export async function aiGate(req: Request, user: PrivacyUser & { id: string }, name = "The AI tutor"): Promise<{ denied: NextResponse } | { budget: BudgetState }> {
  const no = (error: string, status: number) => ({ denied: NextResponse.json({ error }, { status }) });
  // DPDP: an under-18 account's text goes to the AI provider only with a parent's permission.
  if (!canUseAi(user)) return no(`${name} needs your parent's or guardian's permission. They can allow it from the parent link on your dashboard.`, 403);
  if (await activeMock(user.id)) return no(`${name} is off during your mock interview.`, 403);
  const { success } = await rateLimit(req, { limit: 20, windowMs: 60_000, prefix: "ai", key: `user:${user.id}` });
  if (!success) return no("Too many AI requests. Please wait a moment and try again.", 429);
  const today = await rateLimit(req, { limit: MAX_PER_DAY, windowMs: 24 * 60 * 60_000, prefix: "ai-day", key: `user:${user.id}` });
  if (!today.success) return no("You've reached today's AI limit. It resets within a day.", 429);
  const site = await rateLimit(req, { limit: GLOBAL_PER_DAY, windowMs: 24 * 60 * 60_000, prefix: "ai-global", key: "site" });
  const budget = budgetState(await spentTodayPaise());
  if (!site.success || budget === "paused") return no(`${name} has answered a lot of questions today and is resting until tomorrow. Everything else on BitFlow still works.`, 429);
  return { budget };
}
