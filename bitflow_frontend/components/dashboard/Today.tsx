"use client";
/**
 * components/dashboard/Today.tsx — the dashboard's Today section. One card leads (lib/dashboard.ts upNext): the daily
 * challenge with its streak at stake until it's solved, then the one thing most worth resuming. Daily quests sit
 * beside it; a resume strip (the places not already leading) and certificate tracks below. Three columns on wide
 * screens, two on tablets, one on phones, and no card left alone on a row.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { signal } from "@/lib/signalfx";
import { useCelebrate } from "@/components/pixel/CelebrationProvider";
import { PixelIcon } from "@/components/pixel/PixelIcon";
import PixelBar from "@/components/pixel/PixelBar";
import PixelLoader from "@/components/pixel/PixelLoader";
import { Term } from "@/components/dashboard/Ascii";
import { resumeTargets, streakLine, upNext, type DailyInfo, type ResumeState, type ResumeTarget } from "@/lib/dashboard";
import type { ProfileData } from "@/lib/profile";

/** A Today block: a terminal window (components/dashboard/Ascii.tsx Term) whose body is a column, so footers can sit at the bottom. */
function Panel({ title, action, children, className = "" }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return <Term solid title={title} action={action} className={`flex flex-col ${className}`} bodyClass="flex flex-1 flex-col p-5">{children}</Term>;
}

function Check({ className = "" }: { className?: string }) {
  return (
    <svg className={`w-3 h-3 ${className}`} viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
      <path d="M2 6.5l2.5 2.5L10 3.5" strokeLinecap="square" />
    </svg>
  );
}

const Chip = ({ children, tone = "text-ghost border-rim" }: { children: React.ReactNode; tone?: string }) => (
  <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-term text-[11px] ${tone}`}>{children}</span>
);

const PRIMARY = "inline-flex items-center gap-2 rounded-lg bg-phosphor px-4 py-2 font-term text-[13px] font-bold uppercase tracking-wider text-void transition-[background-color,transform] duration-150 ease-out hover:bg-phosphor/85 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";

const WAVE = <Link href="/wave" className="text-[12px] text-ghost hover:text-phosphor transition-colors">Wave of the Day, in two minutes</Link>;

/** The lead card. */
function UpNext({ daily, resume }: { daily: DailyInfo | null | undefined; resume: ResumeState }) {
  const u = upNext(daily, resume);
  if (u.kind === "loading") {
    return (
      <Panel title="today ~ up-next" className="md:col-span-2 min-h-[188px]">
        <div className="space-y-3 animate-pulse" aria-label="Loading today's challenge">
          <div className="h-5 w-40 rounded bg-rim/70" /><div className="h-8 w-3/4 rounded bg-rim/70" /><div className="h-4 w-1/2 rounded bg-rim/50" />
        </div>
      </Panel>
    );
  }
  if (u.kind === "daily") {
    const d = u.daily;
    return (
      <Panel title="today ~ up-next" className="md:col-span-2">
        <div className="flex flex-wrap items-center gap-2">
          <Chip tone="text-phosphor border-phosphor/40">Daily challenge</Chip>
          <Chip>{d.level}</Chip>
          <Chip tone="text-warn border-warn/40">+{d.bonusXp} XP today</Chip>
        </div>
        <h3 className="mt-3 font-serif text-2xl md:text-[28px] leading-tight text-bright text-balance">{d.title}</h3>
        <p className="mt-2 flex items-center gap-2 text-[13px] text-pale">
          {d.streak > 0 && <PixelIcon name="flame" size={20} label="streak" />}
          {streakLine(d)}{d.freezes > 0 && <span className="text-dim">· {d.freezes} streak {d.freezes === 1 ? "freeze" : "freezes"} saved</span>}
        </p>
        <div className="mt-auto pt-5 flex flex-wrap items-center gap-4">
          <Link href={d.href} className={PRIMARY}>Solve it</Link>
          <Link href="/leaderboard" className="text-[12px] text-ghost hover:text-phosphor transition-colors">Leaderboard</Link>
          {WAVE}
        </div>
      </Panel>
    );
  }
  const t = u.target;
  return (
    <Panel title="today ~ up-next" className="md:col-span-2">
      <div className="flex flex-wrap items-center gap-2">
        {u.daily ? (
          <Chip tone="text-phosphor border-phosphor/40"><Check /> Daily done · +{u.daily.bonusXp} XP{u.daily.streak > 0 ? ` · ${u.daily.streak}-day streak` : ""}</Chip>
        ) : <Chip>No daily challenge today</Chip>}
      </div>
      <h3 className="mt-3 font-serif text-2xl md:text-[28px] leading-tight text-bright text-balance">{t.title}</h3>
      <p className="mt-2 text-[13px] text-pale">{t.detail}</p>
      {t.pct !== null && <PixelBar value={t.pct} max={100} tone="violet" height={5} segments={20} className="mt-3 max-w-md" label={`${t.detail}: ${t.pct}%`} />}
      <div className="mt-auto pt-5 flex flex-wrap items-center gap-4">
        <Link href={t.href} className={PRIMARY}>Continue</Link>
        {WAVE}
      </div>
    </Panel>
  );
}

type QuestRow = { id: string; title: string; xp: number; target: number; progress: number; done: boolean; claimed: boolean };

/** Today's three quests (/api/quests): progress, and a Claim button once one is finished. */
function Quests({ onXp }: { onXp: (xp: number) => void }) {
  const [quests, setQuests] = useState<QuestRow[] | null | undefined>(undefined);
  const [busy, setBusy] = useState<string | null>(null);
  const celebrate = useCelebrate();
  useEffect(() => {
    fetch("/api/quests").then((r) => (r.ok ? r.json() : null)).then((j) => setQuests(j?.quests ?? null)).catch(() => setQuests(null));
  }, []);
  const claim = async (id: string, el: HTMLElement) => {
    const box = el.closest("li") ?? el;   // the button is replaced once claimed; react on its row
    setBusy(id);
    try {
      const j = await fetch("/api/quests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }).then((r) => r.json());
      if (Array.isArray(j?.quests)) setQuests(j.quests);
      if (j?.xp > 0) { onXp(j.xp); signal.quest(box); celebrate({ kind: "xp", xp: j.xp }); }
    } finally {
      setBusy(null);
    }
  };
  const done = quests?.filter((q) => q.claimed).length ?? 0;
  return (
    <Panel title="today ~ quests" action={quests ? <span className="tabular-nums">{done}/{quests.length} claimed</span> : undefined}>
      {quests ? (
        <ul className="space-y-4">
          {quests.map((q) => (
            <li key={q.id}>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className={`text-[13px] min-w-0 ${q.claimed ? "text-dim line-through decoration-rim" : "text-pale"}`}>{q.title}</span>
                {q.claimed ? <span className="inline-flex items-center gap-1 text-[11px] text-phosphor shrink-0"><Check /> +{q.xp} XP</span>
                  : q.done ? <button onClick={(e) => claim(q.id, e.currentTarget)} disabled={busy === q.id}
                                     className="shrink-0 rounded-md border border-phosphor/60 px-2 py-0.5 text-[11px] font-semibold text-phosphor hover:bg-phosphor/10 disabled:opacity-50">Claim +{q.xp} XP</button>
                  : <span className="text-[11px] text-dim shrink-0 tabular-nums">{q.progress}/{q.target} · +{q.xp} XP</span>}
              </div>
              <PixelBar value={Math.min(100, (100 * q.progress) / q.target)} max={100} height={5} label={`${q.title}: ${q.progress} of ${q.target}`} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="text-xs text-dim">{quests === undefined ? <PixelLoader size="sm" /> : "Quests couldn't load. Try refreshing."}</div>
      )}
      <p className="mt-auto pt-4 text-[11px] text-dim">New quests every day at 00:00 UTC.</p>
    </Panel>
  );
}

/** Places to pick up from, except the one Up next already leads with. */
function ResumeStrip({ targets }: { targets: ResumeTarget[] }) {
  return (
    <Panel title="today ~ pick up where you left off" className="md:col-span-2">
      <div className={`grid gap-3 ${targets.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        {targets.map((t) => (
          <Link key={t.id} href={t.href}
                className="group rounded-lg border border-rim/60 bg-void/40 p-3 transition-colors duration-150 hover:border-phosphor/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor">
            <div className="text-[13px] text-pale group-hover:text-bright transition-colors line-clamp-2">{t.title}</div>
            <div className="mt-1 text-[11px] text-dim">{t.detail}</div>
            {t.pct !== null && <PixelBar value={t.pct} max={100} tone={t.id === "academy" ? "violet" : "info"} height={4} className="mt-2" label={`${t.detail}: ${t.pct}%`} />}
          </Link>
        ))}
      </div>
    </Panel>
  );
}

/** Certificate tracks, in progress first. */
function Tracks({ tracks }: { tracks: ProfileData["tracks"] | undefined }) {
  const top = [...(tracks ?? [])]
    .sort((a, b) => Number(a.complete) - Number(b.complete) || b.solved / Math.max(b.total, 1) - a.solved / Math.max(a.total, 1))
    .slice(0, 3);
  return (
    <Panel title="today ~ certificate tracks">
      {top.length > 0 ? (
        <div className="space-y-3">
          {top.map((t) => (
            <div key={t.id}>
              <div className="mb-1 flex items-baseline justify-between gap-2">
                <span className="truncate text-[13px] text-pale">{t.name}</span>
                <span className={`inline-flex shrink-0 items-center gap-1 text-[11px] tabular-nums ${t.complete ? "text-phosphor" : "text-dim"}`}>
                  {t.complete ? <><Check /> complete</> : `${t.solved}/${t.total}`}
                </span>
              </div>
              <PixelBar value={t.total ? (100 * t.solved) / t.total : 0} max={100} tone={t.complete ? "phosphor" : "info"} height={5} label={`${t.name} progress`} />
            </div>
          ))}
        </div>
      ) : (
        <div className="text-xs text-dim">{tracks === undefined ? <PixelLoader size="sm" /> : "Solve Arena problems to make progress on a track."}</div>
      )}
      <Link href="/profile" className="mt-auto pt-4 text-[12px] text-ghost hover:text-phosphor transition-colors">All tracks and certificates</Link>
    </Panel>
  );
}

export default function Today({ daily, resume, tracks, onXp }: {
  daily: DailyInfo | null | undefined; resume: ResumeState; tracks: ProfileData["tracks"] | undefined; onXp: (xp: number) => void;
}) {
  const u = upNext(daily, resume);
  const lead = u.kind === "resume" ? u.target.id : null;
  const strip = resumeTargets(resume).filter((t) => t.id !== lead);
  return (
    // Two columns: dense packing pulls Tracks up beside Quests, so the two-wide resume strip doesn't strand either.
    <div className="grid gap-4 md:grid-cols-2 md:grid-flow-row-dense lg:grid-cols-3">
      <UpNext daily={daily} resume={resume} />
      <Quests onXp={onXp} />
      <ResumeStrip targets={strip} />
      <Tracks tracks={tracks} />
    </div>
  );
}
