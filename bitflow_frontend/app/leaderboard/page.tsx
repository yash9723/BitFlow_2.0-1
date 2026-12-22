"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import Podium from "@/components/rank/Podium";
import RankBoard, { type RankRow } from "@/components/rank/RankBoard";
import { goalSentence, nextGoal, type Movement } from "@/lib/rank/standings";

type Period = "week" | "all";
type Entry = { rank: number; username: string; profile: boolean; avatar: string; photo?: string | null; totalXp: number; solved: number; isMe: boolean; move: Movement | null };
type Mine = { username: string; totalXp: number; solved: number; rank: number | null } | null;
type Daily = {
  date: string;
  bonusXp: number;
  claimedToday: boolean;
  problem: { title: string; difficulty: string; learningLevel: string; xpReward: number; href: string } | null;
};

/** The day this week's board began, UTC. */
function monday(): string {
  const now = new Date();
  return new Date(now.getTime() - ((now.getUTCDay() + 6) % 7) * 86_400_000).toISOString().slice(0, 10);
}

export default function LeaderboardPage() {
  // The board on screen keeps its own period: the old one stays until the new one arrives, then the rows move.
  const [board, setBoard] = useState<{ period: Period; entries: Entry[]; me: Mine } | null>(null);
  const [daily, setDaily] = useState<Daily | null>(null);
  const [failed, setFailed] = useState(false);
  const [period, setPeriod] = useState<Period>("week");

  useEffect(() => {
    let old = false;
    setFailed(false);
    fetch(`/api/leaderboard?period=${period}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => { if (!old) setBoard({ period, ...d }); })
      .catch(() => { if (!old) setFailed(true); });
    return () => { old = true; };
  }, [period]);

  useEffect(() => {
    fetch("/api/daily")
      .then((r) => (r.ok ? r.json() : null))
      .then(setDaily)
      .catch(() => {});
  }, []);

  const { podium, rest, everyone, goal } = useMemo(() => {
    const everyone: RankRow[] = (board?.entries ?? []).map((e) => ({
      key: e.username, rank: e.rank, name: e.username, value: e.totalXp, you: e.isMe, profile: e.profile,
      avatar: e.avatar, photo: e.photo ?? null, move: e.move, note: `${e.solved} solved`,
    }));
    const g = nextGoal(everyone);
    return { everyone, podium: everyone.slice(0, 3), rest: everyone.slice(3), goal: g && goalSentence(g, 0, "You're the first one here. Everyone else has to catch you.") };
  }, [board]);
  const loading = board?.period !== period && !failed;

  return (
    <div className="min-h-screen bg-void text-bright">
      <SiteHeader />

      <div className="max-w-4xl min-h-screen mx-auto px-4 sm:px-6 py-8">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div>
            <h1 className="font-serif text-3xl">Leaderboard</h1>
            <p className="mt-1 text-[14px] text-ghost">
              {period === "week" ? "XP earned this week. It starts again every Monday at 00:00 UTC." : "All the XP you've ever earned."}
            </p>
          </div>
          <div role="group" aria-label="Leaderboard period" className="relative grid grid-cols-2 rounded-lg border border-rim p-0.5 text-[13px]">
            <span aria-hidden="true" className="absolute inset-y-0.5 left-0.5 w-[calc(50%-2px)] rounded-md bg-phosphor/15 transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]"
                  style={{ transform: period === "all" ? "translateX(100%)" : "none" }} />
            {(["week", "all"] as const).map((p) => (
              <button key={p} type="button" aria-pressed={period === p} onClick={() => setPeriod(p)}
                      className={`relative rounded-md px-4 py-1.5 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor ${period === p ? "text-phosphor" : "text-ghost hover:text-bright"}`}>
                {p === "week" ? "This week" : "All time"}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-8" aria-busy={loading}>
          {failed ? (
            <p role="alert" className="rounded-xl border border-rim bg-pit p-6 text-[14px] text-danger">Couldn&apos;t load the leaderboard. Try refreshing.</p>
          ) : !board ? (
            <div aria-hidden="true" className="space-y-px">
              <div className="h-[310px]" />
              {Array.from({ length: 6 }, (_, i) => <div key={i} className="h-14 rounded bg-pit/60" />)}
            </div>
          ) : everyone.length === 0 ? (
            <p className="rounded-xl border border-dashed border-rim p-8 text-[15px] text-pale">
              {board.period === "week" ? "Nobody has earned XP yet this week. " : "Nobody has earned XP yet. "}
              <Link href="/problems" className="text-info hover:underline">Solve a problem</Link> and 1st place is yours.
            </p>
          ) : (
            <>
              <Podium rows={podium} />
              {goal && <p className="mt-5 text-center text-[14px] text-pale">{goal}</p>}
              {rest.length > 0 && (
                <div className="mt-6">
                  <RankBoard rows={rest} all={everyone} offset={podium.length} label={`Places from ${rest[0].rank}`} storageKey={`bitflow_rank_${board.period}`} epoch={board.period === "week" ? monday() : ""} />
                </div>
              )}
            </>
          )}
        </div>

        {board?.me && !everyone.some((e) => e.you) && (
          <p className="sticky bottom-3 z-[2] mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 rounded-lg border border-rim bg-pit px-4 py-3 text-[14px] text-ghost shadow-[0_10px_24px_-10px_rgba(0,0,0,.65)]">
            <span>
              You:{" "}
              <span className="font-semibold text-bright">
                {board.me.rank ? `#${board.me.rank}` : board.period === "week" ? "no XP yet this week" : "no XP yet"}
              </span>
            </span>
            <span className="tabular-nums">{board.me.solved} solved · <span className="font-semibold text-bright">{board.me.totalXp.toLocaleString("en-US")} XP</span></span>
          </p>
        )}

        {daily?.problem && (
          <Link href={daily.problem.href}
                className="group mt-8 flex items-center justify-between gap-4 rounded-xl border border-rim bg-pit p-5 transition-colors hover:border-phosphor/60">
            <span className="min-w-0">
              <span className="block truncate font-serif text-lg text-bright transition-colors group-hover:text-phosphor">Today&apos;s challenge: {daily.problem.title}</span>
              <span className="mt-1 block text-[13px] text-ghost">{daily.problem.learningLevel}</span>
            </span>
            <span className={`shrink-0 text-[13px] ${daily.claimedToday ? "text-phosphor" : "text-warn"}`}>
              {daily.claimedToday ? "Bonus claimed" : `+${daily.bonusXp} XP bonus`}
            </span>
          </Link>
        )}
      </div>
    </div>
  );
}
