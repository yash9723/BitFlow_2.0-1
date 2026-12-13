"use client";
/**
 * components/profile/sections.tsx — the parts of the datasheet profile (components/ProfileView.tsx): the key
 * specifications strip, the numbered section frame and its contents rail, and the sections themselves (work,
 * activity, problem solving, certificates and skills, badges). Logic moved unchanged from the old ProfileView.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import type { ProfileData } from "@/lib/profile";
import PixelBar from "@/components/pixel/PixelBar";
import PixelEmpty from "@/components/pixel/PixelEmpty";
import { ACHIEVEMENT_BY_ID } from "@/lib/achievements";
import { PixelIcon, badgeIcon } from "@/components/pixel/PixelIcon";
import { useCelebrate } from "@/components/pixel/CelebrationProvider";
import BitzyWatcher from "@/components/pixel/BitzyWatcher";
import PixelFire from "@/components/PixelFire";
import { signal } from "@/lib/signalfx";
import type { Animation } from "@/lib/pixel/bitzy";
import { levelFromXp, tierFromXp } from "@/lib/levels";
import { ACCENTS, lookTextVars, type Accent } from "@/lib/look";
import { MAX_PINNED } from "@/lib/identity";

export const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The last day with any activity (YYYY-MM-DD), or null. */
export const lastActive = (activity: Record<string, number>) => Object.keys(activity).filter((k) => activity[k] > 0).sort().pop() ?? null;

/** Days since the last day with any activity (Infinity if none). Keys are YYYY-MM-DD. */
export function daysSinceActive(activity: Record<string, number>, now = Date.now()) {
  const last = lastActive(activity);
  return last ? Math.floor((now - Date.parse(last + "T00:00:00Z")) / 86_400_000) : Infinity;
}
/** Bitzy's mood: cheering after a solve this week; asleep after two idle weeks, but only on your own page. */
export function companionMood(days: number, own: boolean): Animation {
  if (days <= 7) return "cheer";
  return own && days > 14 ? "sleep" : "idle";
}

/** Submissions per month for the last 12 months, oldest first. Keys are YYYY-MM-DD. */
export function monthTotals(activity: Record<string, number>, now = new Date()): { key: string; label: string; count: number }[] {
  const out: { key: string; label: string; count: number }[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = d.toISOString().slice(0, 7);
    out.push({ key, label: MONTH_NAMES[d.getUTCMonth()], count: 0 });
  }
  for (const [day, n] of Object.entries(activity)) { const m = out.find((o) => o.key === day.slice(0, 7)); if (m) m.count += n; }
  return out;
}

/** The profile accent as text and rule colours: theme tokens for phosphor (so skins recolour it), the look's shades otherwise. */
export function accentOf(a: Accent) {
  if (a === "phosphor") return { text: "text-phosphor", style: undefined, rule: "border-phosphor/35" as string | undefined, ruleColor: undefined as string | undefined };
  return { text: "text-[color:var(--look)] [[data-theme=light]_&]:text-[color:var(--look-l)]", style: lookTextVars(a), rule: undefined, ruleColor: `${ACCENTS[a]}59` };
}

/** An anime "scouter" readout: the number counts up once, in the pixel font. Still with reduced motion. */
function PowerLevel({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || value <= 0) return;
    let raf = 0; const t0 = performance.now(), dur = 900;
    const tick = (t: number) => { const k = Math.min(1, (t - t0) / dur); setShown(Math.round(value * (1 - (1 - k) ** 3))); if (k < 1) raf = requestAnimationFrame(tick); };
    setShown(0); raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span className="font-pixel text-[26px] leading-none text-phosphor tabular-nums" aria-label={`${value} XP`}>{shown.toLocaleString()}</span>;
}

/* ── Key specifications ─────────────────────────────────────────────────────── */

function Spec({ label, children, note }: { label: string; children: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="bg-pit px-4 py-3.5 min-w-0">
      <dt className="font-term text-[10px] uppercase tracking-[0.14em] text-dim">{label}</dt>
      <dd className="mt-1.5 text-[22px] leading-none text-bright tabular-nums truncate">{children}</dd>
      {note && <dd className="mt-1 text-[10.5px] text-ghost truncate">{note}</dd>}
    </div>
  );
}

export function KeySpecs({ data, own, followers }: { data: ProfileData; own: boolean; followers: number }) {
  const tier = tierFromXp(data.totalXp);
  const lv = levelFromXp(data.totalXp).level;
  const linked = data.publicProfile;
  const people = (n: number, path: string, word: string) => linked
    ? <Link href={`/u/${data.user.username}/${path}`} className="hover:text-phosphor transition-colors">{n} <span className="text-[12px] text-ghost">{word}</span></Link>
    : <>{n} <span className="text-[12px] text-ghost">{word}</span></>;
  return (
    <section aria-label="Key specifications" className="rounded-xl border border-rim overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 py-2 bg-shaft/60 border-b border-rim font-term text-[10px] uppercase tracking-[0.18em] text-dim">
        <span>Key specifications</span>
        <span className="hidden sm:inline">Values at {new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
      </div>
      <div className="flex">
        <dl className="flex-1 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-px bg-rim/60">
          <Spec label="Total XP" note={tier.label}><PowerLevel value={data.totalXp} /></Spec>
          <Spec label="Level"><span className="font-pixel text-[24px]">LV {lv}</span></Spec>
          <Spec label="Solved" note={`of ${data.totalProblems} problems`}>{data.totalSolved}</Spec>
          <Spec label="Daily streak" note={`best ${data.maxStreak} ${data.maxStreak === 1 ? "day" : "days"}`}>
            <span className="inline-flex items-center gap-1.5">{data.dailyStreak}{data.dailyStreak >= 3 && <PixelFire cell={3} className="w-4 h-5" />}</span>
          </Spec>
          <Spec label="Active days" note="past year">{data.totalActiveDays}</Spec>
          <Spec label="Network" note={people(data.social.following, "following", "following")}>{people(followers, "followers", followers === 1 ? "follower" : "followers")}</Spec>
        </dl>
        <div className="hidden xl:flex items-center justify-center px-4 bg-pit border-l border-rim/60">
          <BitzyWatcher size={64} rest={companionMood(daysSinceActive(data.activity), own)} />
        </div>
      </div>
    </section>
  );
}

/* ── Section frame and contents rail ────────────────────────────────────────── */

export interface SectionDef { id: string; title: string; aside?: React.ReactNode; body: React.ReactNode }

export function Section({ n, def, accent }: { n: number; def: SectionDef; accent: Accent }) {
  const a = accentOf(accent);
  return (
    <section id={def.id} aria-labelledby={`${def.id}-h`} className="scroll-mt-24">
      <div className={`flex items-baseline gap-3 pb-2.5 mb-5 border-b ${a.rule ?? ""}`} style={a.ruleColor ? { borderColor: a.ruleColor } : undefined}>
        <span className={`font-term text-[12px] tabular-nums ${a.text}`} style={a.style}>{String(n).padStart(2, "0")}</span>
        <h2 id={`${def.id}-h`} className="font-serif text-[22px] leading-tight text-bright">{def.title}</h2>
        {def.aside && <span className="ml-auto text-[11px] text-dim">{def.aside}</span>}
      </div>
      {def.body}
    </section>
  );
}

/** Sticky numbered contents; the section in view is lit (no animation, so reduced motion needs nothing extra). */
export function SectionRail({ sections, accent }: { sections: SectionDef[]; accent: Accent }) {
  const [current, setCurrent] = useState(sections[0]?.id);
  const a = accentOf(accent);
  const ids = sections.map((s) => s.id).join(",");
  useEffect(() => {
    const els = ids.split(",").map((id) => document.getElementById(id)).filter((e): e is HTMLElement => !!e);
    // The last section may be too short to reach the observer's band: at the bottom of the page it is the one lit.
    const sc = document.body;
    const atEnd = () => els.length > 0 && sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 4;
    const io = new IntersectionObserver((entries) => {
      if (atEnd()) return setCurrent(els[els.length - 1].id);
      const seen = entries.filter((e) => e.isIntersecting).sort((x, y) => x.boundingClientRect.top - y.boundingClientRect.top)[0];
      if (seen) setCurrent(seen.target.id);
    }, { rootMargin: "-80px 0px -60% 0px" });
    els.forEach((e) => io.observe(e));
    const end = () => { if (atEnd()) setCurrent(els[els.length - 1].id); };
    sc.addEventListener("scroll", end, { passive: true });
    return () => { io.disconnect(); sc.removeEventListener("scroll", end); };
  }, [ids]);
  return (
    <nav aria-label="Contents" className="hidden lg:block">
      <div className="sticky top-24">
        <div className="font-term text-[10px] uppercase tracking-[0.18em] text-dim mb-3">Contents</div>
        <ol className="space-y-0.5 border-l border-rim">
          {sections.map((s, i) => {
            const on = s.id === current;
            return (
              <li key={s.id}>
                <a href={`#${s.id}`} aria-current={on ? "location" : undefined}
                   className={`-ml-px flex items-baseline gap-2.5 border-l-2 pl-3 py-1 text-[12.5px] transition-colors ${on ? "border-current text-bright" : "border-transparent text-ghost hover:text-pale"}`}>
                  <span className={`font-term text-[11px] tabular-nums ${on ? a.text : "text-dim"}`} style={on ? a.style : undefined}>{String(i + 1).padStart(2, "0")}</span>
                  {s.title}
                </a>
              </li>
            );
          })}
        </ol>
      </div>
    </nav>
  );
}

/** A quiet owner-only prompt in place of an empty section. */
export function OwnerPrompt({ children, href, cta }: { children: React.ReactNode; href: string; cta: string }) {
  return (
    <p className="rounded-lg border border-dashed border-rim px-4 py-3 text-[12.5px] text-ghost" data-owner-prompt>
      {children} <Link href={href} className="text-info hover:underline">{cta}</Link>
    </p>
  );
}

/* ── Work ───────────────────────────────────────────────────────────────────── */

const KIND: Record<string, string> = { ip: "IP block", repo: "Repo", design: "Shared design" };

export function Work({ identity, own }: { identity: ProfileData["identity"]; own: boolean }) {
  const pinned = identity.pinned.length || !own ? identity.pinned : identity.work.slice(0, MAX_PINNED);
  const repos = identity.work.filter((w) => w.kind === "repo" && !pinned.some((p) => p.ref === w.ref));
  return (
    <div className="space-y-6">
      {pinned.length > 0 && (
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {pinned.map((w) => (
            <li key={w.ref}>
              <Link href={w.href} className="group block h-full rounded-xl border border-rim bg-pit p-4 hover:border-phosphor/50 transition-colors">
                <div className="font-term text-[10px] uppercase tracking-[0.14em] text-dim">{KIND[w.kind] ?? "Design"}</div>
                <div className="mt-1 font-mono text-[13px] text-info group-hover:underline break-all">{w.title}</div>
                {w.detail && <p className="mt-1.5 text-[12px] text-ghost line-clamp-2">{w.detail}</p>}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {repos.length > 0 && (
        <div>
          <div className="font-term text-[10px] uppercase tracking-[0.14em] text-dim mb-2">{pinned.length ? "More repos" : "All repos"} · {repos.length}</div>
          <ul className="divide-y divide-rim/60 border-y border-rim/60">
            {repos.map((w) => (
              <li key={w.ref} className="flex items-baseline gap-4 py-2.5">
                <Link href={w.href} className="font-mono text-[12.5px] text-info hover:underline break-all shrink-0 max-w-[45%]">{w.title}</Link>
                <span className="text-[12px] text-ghost truncate">{w.detail}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
export const hasWork = (identity: ProfileData["identity"]) => identity.pinned.length > 0 || identity.work.length > 0;

/* ── Activity ───────────────────────────────────────────────────────────────── */

// Build a 53-week x 7-day grid ending today, Sunday-aligned, for the heatmap.
function buildHeatmapWeeks(activity: Record<string, number>) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(today);
  start.setDate(start.getDate() - 364);
  start.setDate(start.getDate() - start.getDay());
  const weeks: { date: Date; key: string; count: number }[][] = [];
  const cursor = new Date(start);
  let week: { date: Date; key: string; count: number }[] = [];
  while (cursor <= today) {
    const key = cursor.toISOString().slice(0, 10);
    week.push({ date: new Date(cursor), key, count: activity[key] || 0 });
    if (cursor.getDay() === 6) { weeks.push(week); week = []; }
    cursor.setDate(cursor.getDate() + 1);
  }
  if (week.length) weeks.push(week);
  return weeks;
}

function levelForCount(count: number) {
  if (count <= 0) return "bg-rim/60";
  if (count === 1) return "bg-phosphor/30";
  if (count === 2) return "bg-phosphor/60";
  return "bg-phosphor";
}

export function Activity({ data }: { data: ProfileData }) {
  const weeks = buildHeatmapWeeks(data.activity);
  const months = monthTotals(data.activity);
  const busiest = Math.max(1, ...months.map((m) => m.count));
  const monthLabels: { index: number; label: string }[] = [];
  let lastMonth = -1;
  weeks.forEach((w, i) => { const m = w[0].date.getMonth(); if (m !== lastMonth) { monthLabels.push({ index: i, label: MONTH_NAMES[m] }); lastMonth = m; } });
  return (
    <div className="rounded-xl border border-rim bg-pit p-5 overflow-x-auto">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4 text-[12px]">
        <span className="text-ghost"><span className="font-serif text-[22px] text-bright mr-1.5">{data.totalSubmissions}</span>submissions in the past year</span>
        <span className="font-term text-[11px] uppercase text-dim">Active {data.totalActiveDays} d · Max streak {data.maxStreak} d</span>
      </div>
      <div className="inline-block min-w-full">
        <div className="relative h-4 mb-1">
          {monthLabels.map((m) => <span key={m.index} className="absolute text-[9px] text-dim" style={{ left: `${m.index * 13}px` }}>{m.label}</span>)}
        </div>
        <div className="flex gap-[3px]">
          {weeks.map((week, wi) => (
            <div key={wi} className="flex flex-col gap-[3px]">
              {week.map((day, di) => (
                <div key={di} title={`${day.key}: ${day.count} submission${day.count === 1 ? "" : "s"}`}
                     className={`w-[10px] h-[10px] rounded-[2px] sig-boot ${levelForCount(day.count)}`} style={{ animationDelay: `${wi * 12}ms` }} />
              ))}
            </div>
          ))}
        </div>
      </div>
      <ol className="mt-5 grid grid-cols-6 sm:grid-cols-12 gap-1.5 font-term text-[11px]" aria-label="Submissions per month">
        {months.map((m, i) => (
          <li key={m.key} title={`${m.key}: ${m.count} submission${m.count === 1 ? "" : "s"}`} className="flex flex-col items-center gap-1">
            <span className="relative w-full h-8 rounded-sm bg-rim/40 overflow-hidden">
              <span className={`absolute inset-x-0 bottom-0 ${m.count ? "bg-phosphor/70" : ""}`} style={{ height: `${(m.count / busiest) * 100}%` }} />
            </span>
            <span className={i === 11 ? "text-phosphor" : "text-dim"}>{m.label}</span>
            <span className="text-ghost tabular-nums">{m.count}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ── Problem solving ────────────────────────────────────────────────────────── */

// lib/profile.ts folds beginner/intermediate/advanced into Easy/Medium/Hard
const DIFF_ORDER = ["Easy", "Medium", "Hard", "Expert"];
const DIFF_COLOR: Record<string, { ring: string; text: string; bg: string }> = {
  Easy: { ring: "rgb(var(--bf-phosphor))", text: "text-phosphor", bg: "bg-phosphor" },
  Medium: { ring: "rgb(var(--bf-info))", text: "text-info", bg: "bg-info" },
  Hard: { ring: "rgb(var(--bf-warn))", text: "text-warn", bg: "bg-warn" },
  Expert: { ring: "rgb(var(--bf-danger))", text: "text-danger", bg: "bg-danger" },
};
const OTHER_COLOR = { ring: "rgb(var(--bf-ghost))", text: "text-ghost", bg: "bg-ghost" };
const diffColor = (d: string) => DIFF_COLOR[d] ?? OTHER_COLOR;

export function Solving({ data, own }: { data: ProfileData; own: boolean }) {
  // Known bands first, then any tier the mapping doesn't know, so the ring always sums to totalSolved
  const diffs = [...DIFF_ORDER, ...Object.keys(data.totalByDifficulty).filter((d) => !DIFF_ORDER.includes(d))];
  const C = 2 * Math.PI * 52;
  let acc = 0;
  return (
    <div className="grid grid-cols-1 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-4">
      <div className="rounded-xl border border-rim bg-pit p-5 flex items-center gap-6">
        <div className="relative w-32 h-32 shrink-0">
          <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90" aria-hidden>
            <circle cx="60" cy="60" r="52" fill="none" className="stroke-rim" strokeWidth="10" />
            {diffs.map((d) => {
              const frac = data.totalProblems > 0 ? (data.solvedByDifficulty[d] || 0) / data.totalProblems : 0;
              const dash = frac * C; const off = acc; acc += dash;
              return <circle key={d} cx="60" cy="60" r="52" fill="none" stroke={diffColor(d).ring} strokeWidth="10"
                             strokeDasharray={`${dash} ${C - dash}`} strokeDashoffset={-off} strokeLinecap="round" />;
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-serif text-2xl text-bright">{data.totalSolved}</span>
            <span className="text-[9px] text-dim uppercase tracking-wider">/ {data.totalProblems} solved</span>
          </div>
        </div>
        <table className="flex-1 text-[12px]">
          <caption className="sr-only">Solved by difficulty</caption>
          <tbody>
            {diffs.map((d) => {
              const s = data.solvedByDifficulty[d] || 0, t = data.totalByDifficulty[d] || 0;
              return (
                <tr key={d}>
                  <th scope="row" className="py-1 pr-3 text-left font-normal"><span className={`inline-flex items-center gap-2 ${diffColor(d).text}`}><span className={`w-2 h-2 rounded-full ${diffColor(d).bg}`} />{d}</span></th>
                  <td className="py-1 text-right font-mono tabular-nums text-bright">{s}<span className="text-dim">/{t}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="rounded-xl border border-rim bg-pit p-5">
        <div className="font-term text-[10px] uppercase tracking-[0.14em] text-dim mb-2">Recent accepted</div>
        {data.recentAC.length === 0 ? (
          <PixelEmpty compact title="No solves yet">{own ? "Solve a problem in the Arena to see it here." : "Nothing accepted yet."}</PixelEmpty>
        ) : (
          <ul>
            {data.recentAC.map((s, i) => (
              <li key={i}>
                <Link href={s.href} className="flex items-baseline gap-3 px-2 -mx-2 py-1.5 rounded-md hover:bg-void/60 transition-colors group">
                  <span className="w-14 shrink-0 font-term text-[11px] uppercase text-dim tabular-nums">
                    {new Date(s.submittedAt).toLocaleDateString("en-US", { month: "short", day: "2-digit" })}
                  </span>
                  <span className="text-[12.5px] text-pale group-hover:text-bright transition-colors truncate">{s.title}</span>
                  <span aria-hidden className="flex-1 min-w-4 border-b border-dotted border-rim translate-y-[-3px]" />
                  <span className={`shrink-0 font-term text-[11px] uppercase ${diffColor(s.difficulty).text}`}>{s.difficulty}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/* ── Certificates and skills ────────────────────────────────────────────────── */

/** A track as a disk scan: one cell per problem, solved cells lit. */
function ScanCells({ solved, total, label }: { solved: number; total: number; label: string }) {
  return (
    <div role="img" aria-label={`${label}: ${solved} of ${total} solved`} className="flex flex-wrap gap-[3px] mt-1.5">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`w-[9px] h-[9px] rounded-[1px] sig-boot ${i < solved ? "bg-phosphor" : "bg-rim/70"}`}
              style={{ animationDelay: `${Math.min(i, 40) * 15}ms` }} />
      ))}
    </div>
  );
}

const LEVEL_RANK: Record<string, number> = { Foundation: 0, Practitioner: 1, Advanced: 2 };
export const hasCredentials = (data: ProfileData, own: boolean) =>
  own || data.tracks.some((t) => t.certificateId) || data.skills.length > 0 || data.credentials.length > 0;

export function Credentials({ data, own }: { data: ProfileData; own: boolean }) {
  const [ids, setIds] = useState<Record<string, string | null>>(() => Object.fromEntries(data.tracks.map((t) => [t.id, t.certificateId])));
  const [error, setError] = useState<string | null>(null);
  const celebrate = useCelebrate();
  const tracks = own ? data.tracks : data.tracks.filter((t) => ids[t.id]);

  const claim = async (track: string) => {
    setError(null);
    const res = await fetch("/api/certificates", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ track }) });
    const json = await res.json().catch(() => ({}));
    if (res.ok) { setIds((m) => ({ ...m, [track]: json.id })); celebrate({ kind: "badge", label: "Certificate" }); }
    else setError(json.error ?? "Couldn't claim the certificate.");
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
      {tracks.length > 0 && (
        <div className="rounded-xl border border-rim bg-pit p-5">
          <div className="font-term text-[10px] uppercase tracking-[0.14em] text-dim">Certificates</div>
          {own && <p className="text-[11.5px] text-ghost mt-1">Solve every problem in a track to earn one. Claimed certificates have their own public link.</p>}
          <ul className="space-y-3.5 mt-3">
            {tracks.map((t) => {
              const id = ids[t.id];
              return (
                <li key={t.id} className="flex items-center gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className={`text-[12.5px] ${id ? "text-phosphor" : "text-bright"}`}>{id ? "★ " : ""}{t.name}</span>
                      {own && <span className="text-[10.5px] text-ghost font-mono shrink-0">{t.solved}/{t.total}</span>}
                    </div>
                    {own && (t.total <= 60
                      ? <ScanCells solved={t.solved} total={t.total} label={`${t.name} progress`} />
                      : <PixelBar value={t.solved} max={t.total} label={`${t.name} progress`} height={6} className="mt-1.5" />)}
                  </div>
                  {id ? <Link href={`/c/${id}`} className="text-[11px] px-3 py-1.5 rounded-lg border border-phosphor/40 text-phosphor hover:bg-phosphor/10 shrink-0">View</Link>
                    : own && t.complete ? <button onClick={() => claim(t.id)} className="text-[11px] px-3 py-1.5 rounded-lg bg-phosphor text-void font-semibold shrink-0">Claim</button>
                    : null}
                </li>
              );
            })}
          </ul>
          {error && <p className="text-[11px] text-danger mt-3">{error}</p>}
        </div>
      )}
      {(own || data.skills.length > 0 || data.credentials.length > 0) && (
        <div className="rounded-xl border border-rim bg-pit p-5">
          <div className="flex items-baseline justify-between gap-3">
            <div className="font-term text-[10px] uppercase tracking-[0.14em] text-dim">Verified skills</div>
            {own && <Link href="/skills" className="text-[11px] text-info hover:underline">Skills and assessments →</Link>}
          </div>
          {own && <p className="text-[11.5px] text-ghost mt-1">Levels from graded problems and timed assessments. Signed credentials can be checked by anyone.</p>}
          {data.skills.length > 0 ? (
            <ul className="flex flex-wrap gap-2 mt-3">
              {data.skills.map((s) => (
                <li key={s.id} className="text-[11.5px] px-2.5 py-1 rounded-full border border-phosphor/40 text-phosphor">
                  {s.name}: {s.assessed && (!s.level || LEVEL_RANK[s.assessed] >= LEVEL_RANK[s.level]) ? `${s.assessed}, assessed` : s.level}
                </li>
              ))}
            </ul>
          ) : own ? <p className="text-[12px] text-ghost mt-3">No skill levels yet. Solve graded problems, or take an assessment.</p> : null}
          {data.credentials.length > 0 && (
            <ul className="mt-4 space-y-1.5">
              {data.credentials.map((c) => (
                <li key={c.id} className="text-[12px]">
                  <Link href={`/verify/${c.id}`} className="text-info hover:underline">✓ {c.name}</Link>
                  <span className="text-dim ml-2">signed credential</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

/* ── Badges ─────────────────────────────────────────────────────────────────── */

export function Badges({ badges }: { badges: ProfileData["badges"] }) {
  // Earned first, then the next few to aim for; the whole catalogue lives on /achievements.
  const earned = badges.filter((b) => b.earned);
  const shown = [...earned, ...badges.filter((b) => !b.earned && b.description !== "???").slice(0, earned.length ? 4 : 8)];
  return (
    <div className="space-y-3">
      <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {shown.map((b) => (
          <li key={b.id} title={b.description}
              onMouseEnter={b.earned ? (e) => { if (matchMedia("(hover: hover) and (pointer: fine)").matches) signal.glint(e.currentTarget); } : undefined}
              className={`rounded-xl border p-3.5 ${b.earned ? "border-phosphor/40 bg-phosphor/[0.06]" : "border-rim border-dashed"}`}>
            <PixelIcon name={ACHIEVEMENT_BY_ID.get(b.id)?.icon ?? badgeIcon(b.id)} size={24} className={b.earned ? "" : "grayscale opacity-40"} />
            <div className={`mt-2 text-[12px] font-semibold ${b.earned ? "text-phosphor" : "text-ghost"}`}>{b.label}</div>
            <div className="text-[10.5px] text-dim leading-snug mt-0.5">{b.description}</div>
            <span className="sr-only">{b.earned ? "Earned" : "Not earned yet"}</span>
          </li>
        ))}
      </ul>
      <Link href="/achievements" className="inline-block text-[12px] text-info hover:underline">All {badges.length} achievements →</Link>
    </div>
  );
}
