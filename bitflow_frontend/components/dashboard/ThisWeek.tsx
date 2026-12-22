"use client";
/**
 * components/dashboard/ThisWeek.tsx — the dashboard's "This week": your league (crest, place, next goal, time left; lib/leagues)
 * and the flashcards due for review (lib/fsrs via /api/review). Both link to their full pages.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { ordinal } from "@/lib/leagues";
import type { Standings } from "@/lib/leagues-server";
import { goalSentence, nextGoal } from "@/lib/rank/standings";
import Countdown from "@/components/rank/Countdown";
import CrestStill from "@/components/rank/CrestStill";
import Moved from "@/components/rank/Moved";

type Due = { dueCount: number; seen: number; total: number };

export default function ThisWeek() {
  const [league, setLeague] = useState<Standings | null | undefined>(undefined);
  const [due, setDue] = useState<Due | null | undefined>(undefined);
  useEffect(() => {
    fetch("/api/leagues").then((r) => (r.ok ? r.json() : null)).then(setLeague).catch(() => setLeague(null));
    fetch("/api/review?count").then((r) => (r.ok ? r.json() : null)).then(setDue).catch(() => setDue(null));
  }, []);

  const me = league?.rows.find((r) => r.you);
  const goal = league ? nextGoal(league.rows.map((r) => ({ rank: r.rank, value: r.xp, you: r.you })), league.up) : null;

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Link href="/leagues" className="group rounded-xl border border-rim bg-pit/40 p-5 transition-colors hover:border-phosphor/40">
        <p className="font-term text-[10.5px] uppercase tracking-[0.18em] text-dim">League</p>
        {league === undefined ? <p className="mt-3 text-[13px] text-dim" aria-busy="true">Loading…</p>
          : !league ? <p className="mt-3 text-[13px] text-ghost">Couldn&apos;t load your league.</p>
          : league.optOut ? <p className="mt-3 text-[13px] text-ghost">You&apos;ve left leagues. Rejoin in settings.</p>
          : !league.playing ? (
            <>
              <p className="mt-2 font-serif text-[24px] text-bright">{league.tierName}</p>
              <p className="mt-1 text-[13px] text-ghost">Earn XP this week to join a league of up to 30.</p>
            </>
          ) : (
            <>
              <div className="mt-3 flex items-center gap-4">
                <CrestStill tier={league.tier} size={64} />
                <div className="min-w-0">
                  <p className="font-serif text-[24px] leading-tight text-bright">{league.tierName}</p>
                  <p className="mt-1 flex items-center gap-2 text-[14px] text-pale tabular-nums">
                    {me && <>{ordinal(me.rank)} of {league.rows.length}<Moved move={me.move || null} className="" /></>}
                    <span className="text-ghost">{(me?.xp ?? 0).toLocaleString("en-US")} XP</span>
                  </p>
                </div>
              </div>
              <p className="mt-3 text-[13px] text-pale">{goal && goalSentence(goal, league.up, "You're the first one in this league.")}</p>
              <p className="mt-1 text-[13px] text-ghost"><Countdown to={league.endsAt} /> left</p>
            </>
          )}
        <p className="mt-3 text-[12px] text-info group-hover:underline">See the standings →</p>
      </Link>

      <Link href="/review" className="group rounded-xl border border-rim bg-pit/40 p-5 transition-colors hover:border-phosphor/40">
        <p className="font-term text-[10.5px] uppercase tracking-[0.18em] text-dim">Flashcard review</p>
        {due === undefined ? <p className="mt-3 text-[13px] text-dim" aria-busy="true">Loading…</p>
          : !due ? <p className="mt-3 text-[13px] text-ghost">Couldn&apos;t load your cards.</p>
          : (
            <>
              <p className="mt-2 font-serif text-[24px] text-bright tabular-nums">
                {due.dueCount ? `${due.dueCount} due` : due.seen ? "All caught up" : "Start reviewing"}
              </p>
              <p className="mt-1 text-[13px] text-ghost">
                {due.seen ? `${due.seen} of ${due.total} cards on your schedule.` : `${due.total} cards from every Academy chapter, spaced so they stick.`}
              </p>
            </>
          )}
        <p className="mt-3 text-[12px] text-info group-hover:underline">{due?.dueCount ? "Review now →" : "Open review →"}</p>
      </Link>
    </div>
  );
}
