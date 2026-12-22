/**
 * app/leagues/page.tsx — your weekly league: the crest of your tier, last week's result (components/rank/WeekResult), the
 * ten tiers, and your cohort's standings with the promotion and demotion lines (lib/leagues-server.ts). Names and faces
 * follow the privacy rules decided on the server.
 */
import Link from "next/link";
import { redirect } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import Countdown from "@/components/rank/Countdown";
import RankBoard, { type Zone } from "@/components/rank/RankBoard";
import TierLadder from "@/components/rank/TierLadder";
import WeekResult from "@/components/rank/WeekResult";
import { getSessionUser } from "@/lib/auth-utils";
import { tierName } from "@/lib/leagues";
import { standings } from "@/lib/leagues-server";
import { goalSentence, nextGoal } from "@/lib/rank/standings";
import { pageMeta } from "@/lib/site";

export const dynamic = "force-dynamic";
export const metadata = { ...pageMeta("/leagues", "Leagues", "Weekly leagues: earn XP, finish near the top of your league of 30, move up a tier."), robots: { index: false } };

export default async function LeaguesPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/leagues");
  const s = await standings(user.id);
  const goal = nextGoal(s.rows.map((r) => ({ rank: r.rank, value: r.xp, you: r.you })), s.up);
  const zones: Zone[] = [
    ...(s.up ? [{ after: s.up, label: `Top ${s.up === 1 ? "place moves" : `${s.up} move`} up to ${tierName(s.tier + 1)}`, tone: "up" as const }] : []),
    ...(s.down ? [{ after: s.rows.length - s.down, label: `Last ${s.down === 1 ? "place moves" : `${s.down} move`} down to ${tierName(s.tier - 1)}`, tone: "down" as const }] : []),
  ];

  return (
    <main className="min-h-screen bg-void text-bright">
      <SiteHeader />
      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-10 pb-20">
        <WeekResult tier={s.tier} last={s.last}>
          <h1 className="font-serif text-[38px] leading-tight">{s.tierName} league</h1>
          {s.playing && goal && (
            <p className="mt-2 max-w-[44ch] text-[16px] text-pale">{goalSentence(goal, s.up, "You're the first one in this league. More learners join as they earn XP.")}</p>
          )}
          <p className="mt-4 text-[15px]"><Countdown to={s.endsAt} className="text-[20px] font-semibold" /> <span className="text-ghost">left this week</span></p>
        </WeekResult>

        <div className="mt-12"><TierLadder tier={s.tier} best={s.bestTier} /></div>

        {s.optOut ? (
          <p className="mt-10 rounded-xl border border-rim p-6 text-[15px] text-pale">
            You&apos;ve left leagues, so you aren&apos;t on any board. <Link href="/settings/privacy" className="text-info hover:underline">Rejoin in settings</Link>.
          </p>
        ) : !s.playing ? (
          <p className="mt-10 rounded-xl border border-dashed border-rim p-6 text-[15px] text-pale">
            Earn any XP this week (solve a problem, finish a lesson, review flashcards) and you&apos;ll join a league of up to 30 learners in {s.tierName}.
          </p>
        ) : (
          <section className="mt-12" aria-labelledby="standings">
            <h2 id="standings" className="mb-4 font-serif text-[22px]">Standings</h2>
            <RankBoard label="League standings" ordinals zones={zones} storageKey="bitflow_rank_league" epoch={s.week}
                       rows={s.rows.map((r) => ({
                         key: r.key, rank: r.rank, name: r.name, value: r.xp, you: r.you, profile: r.href !== null, avatar: r.avatar, photo: r.photo, move: r.move,
                         tone: r.zone === "stay" ? null : r.zone,
                       }))} />
            <p className="mt-4 text-[13px] text-ghost">
              Every XP you earn counts until the week ends. Under-18s and private profiles show as &ldquo;a learner&rdquo;.{" "}
              <Link href="/settings/privacy" className="text-info hover:underline">Leave leagues</Link>
            </p>
          </section>
        )}
      </div>
      <SiteFooter />
    </main>
  );
}
