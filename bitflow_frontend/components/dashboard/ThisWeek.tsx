"use client";
/**
 * components/dashboard/ThisWeek.tsx — the dashboard's "This week": your league (rank, zone, time left; lib/leagues)
 * and the flashcards due for review (lib/fsrs via /api/review). Both link to their full pages.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { ordinal } from "@/lib/leagues";
import type { Standings } from "@/lib/leagues-server";

type Due = { dueCount: number; seen: number; total: number };

function left(iso: string): string {
  const ms = Date.parse(iso) - Date.now();
  if (ms <= 0) return "ending now";
  const d = Math.floor(ms / 86_400_000), h = Math.floor((ms % 86_400_000) / 3_600_000);
  return d ? `${d}d ${h}h left` : `${h}h left`;
}

export default function ThisWeek() {
  const [league, setLeague] = useState<Standings | null | undefined>(undefined);
  const [due, setDue] = useState<Due | null | undefined>(undefined);
  useEffect(() => {
    fetch("/api/leagues").then((r) => (r.ok ? r.json() : null)).then(setLeague).catch(() => setLeague(null));
    fetch("/api/review?count").then((r) => (r.ok ? r.json() : null)).then(setDue).catch(() => setDue(null));
  }, []);

  const me = league?.rows.find((r) => r.you);
  const zone = me?.zone === "up" ? { text: "Promotion zone", tone: "text-phosphor" }
    : me?.zone === "down" ? { text: "Demotion zone", tone: "text-warn" } : { text: "Safe", tone: "text-ghost" };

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
              <div className="mt-2 flex items-baseline justify-between gap-3">
                <p className="font-serif text-[24px] text-bright">{league.tierName}</p>
                <p className="font-term text-[12px] text-pale tabular-nums">{me ? `${ordinal(me.rank)} of ${league.rows.length}` : ""}</p>
              </div>
              <p className="mt-1 text-[13px] text-pale">
                <span className="tabular-nums text-bright">{me?.xp ?? 0}</span> XP this week ·{" "}
                <span className={zone.tone}>{zone.text}</span> · <span className="text-ghost">{left(league.endsAt)}</span>
              </p>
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
