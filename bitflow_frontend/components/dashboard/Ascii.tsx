"use client";
/**
 * components/dashboard/Ascii.tsx — the dashboard's terminal-style blocks, in the sign-in page's ASCII look
 * (Departure Mono `font-term`, character art, a title bar like a terminal window): the status readout under the
 * greeting, the Studio tool menu, the activity heatmap drawn in shade characters, and the solve log.
 */
import { useEffect, useRef } from "react";
import Link from "next/link";
import { levelFromXp } from "@/lib/levels";
import PixelLoader from "@/components/pixel/PixelLoader";
import PixelEmpty from "@/components/pixel/PixelEmpty";
import { STUDIO_TOOLS } from "@/lib/studio/tools";

/** A terminal window: a title bar with three dots and a path, then the body. */
export function Term({ title, children, className = "", action }: { title: string; children: React.ReactNode; className?: string; action?: React.ReactNode }) {
  return (
    <div className={`rounded-xl border border-rim/70 bg-pit/70 backdrop-blur-md overflow-hidden ${className}`}>
      <div className="flex items-center gap-2 border-b border-rim/70 bg-void/60 px-3 py-2 font-term text-[11px] text-dim">
        <span className="flex gap-1" aria-hidden><i className="h-2 w-2 rounded-full bg-rim" /><i className="h-2 w-2 rounded-full bg-rim" /><i className="h-2 w-2 rounded-full bg-phosphor/60" /></span>
        <span className="truncate">{title}</span>
        {action && <span className="ml-auto shrink-0">{action}</span>}
      </div>
      <div className="p-4 font-term text-[13px] leading-relaxed">{children}</div>
    </div>
  );
}

/** "[######----]": an ASCII meter. */
export const asciiBar = (value: number, max: number, width = 10) => {
  const n = max > 0 ? Math.round((Math.min(value, max) / max) * width) : 0;
  return `[${"#".repeat(n)}${"-".repeat(width - n)}]`;
};

type Stats = { totalXp: number; totalSolved: number; totalProblems: number; totalActiveDays: number; maxStreak: number };

/** The greeting's readout: XP and level, solved, streak, active days — one terminal block instead of four tiles. */
export function StatusReadout({ stats, streak, freezes }: { stats: Stats | null | undefined; streak: number | null; freezes: number }) {
  const row = (k: string, v: React.ReactNode, sub?: React.ReactNode) => (
    <div className="flex flex-wrap items-baseline gap-x-3">
      <dt className="w-16 shrink-0 text-dim">{k}</dt>
      <dd className="text-bright tabular-nums">{v}{sub && <span className="ml-2 text-dim">{sub}</span>}</dd>
    </div>
  );
  if (stats === undefined) return <Term title="bitflow ~ status"><PixelLoader size="sm" /></Term>;
  if (!stats) return <Term title="bitflow ~ status"><span className="text-dim">status unavailable — refresh to try again</span></Term>;
  const { level, into, needed } = levelFromXp(stats.totalXp);
  return (
    <Term title="bitflow ~ status">
      <dl className="space-y-1">
        {row("xp", <span className="text-phosphor">{stats.totalXp.toLocaleString()}</span>,
             <><span className="text-bright">lv {level}</span> <span className="text-phosphor" aria-label={`${into} of ${needed} XP to level ${level + 1}`}>{asciiBar(into, needed)}</span> {needed - into} to lv {level + 1}</>)}
        {row("solved", `${stats.totalSolved} / ${stats.totalProblems}`)}
        {row("streak", <span className="text-warn">{streak ?? "–"} {streak === 1 ? "day" : "days"}</span>, freezes > 0 ? `${freezes} ${freezes === 1 ? "freeze" : "freezes"} saved` : undefined)}
        {row("active", `${stats.totalActiveDays} days`, `best run ${stats.maxStreak}`)}
      </dl>
    </Term>
  );
}

/** Studio's tools as a terminal menu of prompts. */
export function StudioMenu() {
  return (
    <Term title="studio ~ tools" action={<Link href="/studio" className="hover:text-info transition-colors">all tools ›</Link>}>
      <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
        {STUDIO_TOOLS.map((t) => (
          <li key={t.href}>
            <Link href={t.href} title={t.blurb}
                  className="group flex items-baseline gap-2 rounded px-1 -mx-1 py-0.5 text-pale hover:bg-info/10 hover:text-bright focus-visible:outline focus-visible:outline-2 focus-visible:outline-info transition-colors duration-150">
              <span className="text-info/70 group-hover:text-info" aria-hidden>&gt;</span>
              <span className="truncate">{t.title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Term>
  );
}

const SHADES = ["·", "░", "▒", "▓", "█"];
const shade = (n: number) => (n <= 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : n <= 6 ? 3 : 4);

/** Nine months of activity as shade characters: a column per week, a row per weekday. */
export function AsciiActivity({ weeks, activeDays, maxStreak, loading }: { weeks: { key: string; count: number }[][]; activeDays: number | null; maxStreak: number | null; loading: boolean }) {
  // On a narrow screen the grid scrolls: start at this week, not nine months ago.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (box.current) box.current.scrollLeft = box.current.scrollWidth; }, [weeks.length, loading]);
  return (
    <Term title="activity ~ last 9 months" className="h-full">
      {/* overflow-x alone turns overflow-y to auto too, and the glyphs' line height would draw a stray vertical bar */}
      <div ref={box} className="overflow-x-auto overflow-y-hidden pb-1">
        <div className="inline-grid grid-flow-col grid-rows-7 gap-x-[3px] leading-[1.1] text-[13px]" role="img"
             aria-label={activeDays === null ? "Activity loading" : `${activeDays} active days in the last nine months`}>
          {weeks.flatMap((week, wi) => Array.from({ length: 7 }, (_, d) => {
            const day = week[d];
            if (!day) return <span key={`${wi}-${d}`} />;
            const s = shade(day.count);
            return <span key={day.key} title={`${day.key}: ${day.count}`} className={s ? "text-phosphor" : "text-rim"} style={s ? { opacity: 0.35 + s * 0.16 } : undefined}>{SHADES[s]}</span>;
          }))}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-dim">
        <span>{loading ? "loading…" : `${activeDays ?? 0} active days · best run ${maxStreak ?? 0}`}</span>
        <span aria-hidden>less {SHADES.map((c, i) => <span key={i} className={i ? "text-phosphor" : "text-rim"} style={i ? { opacity: 0.35 + i * 0.16 } : undefined}>{c}</span>)} more</span>
      </div>
    </Term>
  );
}

const ago = (iso: string) => {
  const d = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  return d <= 0 ? "today" : d === 1 ? "1d ago" : `${d}d ago`;
};

/** Recent accepted solutions as a log. */
export function SolveLog({ recent, loading }: { recent: { title: string; slug: string; href: string; submittedAt: string }[] | null; loading: boolean }) {
  return (
    <Term title="solves ~ recent" className="h-full">
      {loading ? <PixelLoader size="sm" /> : recent && recent.length ? (
        <ul className="space-y-1">
          {recent.slice(0, 6).map((r) => (
            <li key={`${r.slug}-${r.submittedAt}`} className="flex items-baseline gap-2">
              <span className="text-phosphor shrink-0">[ok]</span>
              <Link href={r.href} className="min-w-0 truncate text-pale hover:text-phosphor transition-colors">{r.title}</Link>
              <span className="flex-1 border-b border-dotted border-rim translate-y-[-3px] min-w-[12px]" aria-hidden />
              <span className="shrink-0 text-[11px] text-dim">{ago(r.submittedAt)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <PixelEmpty compact title="No solves yet" action={<Link href="/arena" className="text-ghost hover:text-phosphor">Try the Arena ›</Link>} />
      )}
    </Term>
  );
}
