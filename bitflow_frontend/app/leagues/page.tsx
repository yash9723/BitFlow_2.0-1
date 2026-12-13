/**
 * app/leagues/page.tsx — your weekly league: the ten tiers, your cohort's standings with the promotion and demotion
 * zones, and last week's result (lib/leagues-server.ts). Names follow the privacy rules decided on the server.
 */
import Link from "next/link";
import { redirect } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { getSessionUser } from "@/lib/auth-utils";
import { TIERS, ordinal } from "@/lib/leagues";
import { standings } from "@/lib/leagues-server";
import { pageMeta } from "@/lib/site";

export const dynamic = "force-dynamic";
export const metadata = { ...pageMeta("/leagues", "Leagues", "Weekly leagues: earn XP, finish near the top of your league of 30, move up a tier."), robots: { index: false } };

const ROW_TONE = { up: "border-l-phosphor bg-phosphor/[0.05]", down: "border-l-warn bg-warn/[0.04]", stay: "border-l-transparent" } as const;

export default async function LeaguesPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/leagues");
  const s = await standings(user.id);
  const ends = new Date(s.endsAt);

  return (
    <main className="min-h-screen bg-void text-bright">
      <SiteHeader />
      <div className="max-w-3xl mx-auto px-6 pt-14 pb-20">
        <p className="font-term text-[11px] uppercase tracking-[0.2em] text-dim">Weekly league</p>
        <h1 className="mt-2 font-serif text-[36px] leading-tight">{s.tierName} league</h1>
        <p className="mt-3 text-[14px] text-pale max-w-[62ch]">
          Every XP you earn this week counts. When the week ends ({ends.toUTCString().slice(0, 22)} UTC), the top of your
          league moves up a tier and the bottom moves down.
        </p>

        <ol className="mt-8 flex flex-wrap gap-1.5" aria-label="Tiers, lowest first">
          {TIERS.map((t, i) => (
            <li key={t} aria-current={i === s.tier ? "step" : undefined}
                className={`rounded-md border px-2.5 py-1 font-term text-[11px] ${i === s.tier ? "border-phosphor text-phosphor bg-phosphor/10"
                  : i <= s.bestTier ? "border-rim text-pale" : "border-rim/50 text-dim"}`}>
              {t}
            </li>
          ))}
        </ol>

        {s.last && (
          <p className="mt-6 text-[13px] text-ghost">
            Last week: {ordinal(s.last.rank)} of {s.last.of},{" "}
            {s.last.result === "up" ? `promoted to ${s.last.tierName}` : s.last.result === "down" ? `moved down to ${s.last.tierName}` : `stayed in ${s.last.tierName}`}.
          </p>
        )}

        {s.optOut ? (
          <p className="mt-10 rounded-xl border border-rim p-6 text-[14px] text-pale">
            You&apos;ve left leagues, so you aren&apos;t on any board. <Link href="/settings/privacy" className="text-info hover:underline">Rejoin in settings</Link>.
          </p>
        ) : !s.playing ? (
          <p className="mt-10 rounded-xl border border-dashed border-rim p-6 text-[14px] text-pale">
            Earn any XP this week (solve a problem, finish a lesson, review flashcards) and you&apos;ll join a league of up to 30 learners in {s.tierName}.
          </p>
        ) : (
          <section className="mt-10" aria-labelledby="standings">
            <div className="flex items-baseline justify-between gap-3 mb-3">
              <h2 id="standings" className="font-term text-[11px] uppercase tracking-[0.18em] text-ghost">Standings</h2>
              <p className="text-[12px] text-dim">{s.up ? `Top ${s.up} move up` : "Nobody moves up alone"}{s.down ? ` · bottom ${s.down} move down` : ""}</p>
            </div>
            <ol className="divide-y divide-rim/50 rounded-xl border border-rim overflow-hidden">
              {s.rows.map((r) => (
                <li key={r.rank} className={`flex items-center gap-4 border-l-2 px-4 py-2.5 ${ROW_TONE[r.zone]} ${r.you ? "outline outline-1 -outline-offset-1 outline-info/50" : ""}`}>
                  <span className="w-10 font-term text-[12px] text-dim tabular-nums">{ordinal(r.rank)}</span>
                  <span className={`flex-1 min-w-0 truncate text-[14px] ${r.you ? "text-bright font-semibold" : r.href ? "text-pale" : "text-ghost italic"}`}>
                    {r.href && !r.you ? <Link href={r.href} className="hover:underline">{r.name}</Link> : r.name}{r.you && " (you)"}
                  </span>
                  <span className="font-term text-[12px] text-pale tabular-nums">{r.xp} XP</span>
                </li>
              ))}
            </ol>
            <p className="mt-3 text-[12px] text-dim">
              Under-18s and private profiles show as &ldquo;a learner&rdquo;. <Link href="/settings/privacy" className="text-info hover:underline">Leave leagues</Link>
            </p>
          </section>
        )}
      </div>
      <SiteFooter />
    </main>
  );
}
