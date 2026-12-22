"use client";
/**
 * components/rank/RankBoard.tsx — a ranking whose rows travel. Used by the leaderboard and leagues.
 *
 *   rows         already in the server's order; `key` identifies someone between visits
 *   zones        lines between rows (promotion, demotion), as "after how many rows"
 *   storageKey   set it to remember the order last seen, and to replay what changed on the next visit
 *   epoch        what's being counted (a week's Monday, or "" for all time): only like is compared with like
 *
 * Two kinds of movement, both planned in lib/rank/motion.ts and played with the browser's own animations:
 *   - the first showing plays what changed since your last visit, your row passing the people you overtook ("Show me"
 *     scrolls to your place and plays it again);
 *   - later changes to `rows` (another period, fresh numbers) slide everyone to their new place at once.
 * The list itself is always in its real order: a move is an offset that ends at nothing, so skipping, scrolling away or
 * reduced motion (which only fades) can't leave a wrong ranking on screen. Your own row sticks to the edge of the
 * window while its place is out of view; there it only counts through the places instead of travelling.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import UserFace from "@/components/UserFace";
import UserLink from "@/components/UserLink";
import CountUp from "@/components/rank/CountUp";
import Moved from "@/components/rank/Moved";
import { ordinal } from "@/lib/leagues";
import { EASE_MOVE, EASE_OUT, GAP, HOLD_MS, ROW, leadMs, movedSentence, parseSnapshot, planMoves, rowCode, slotTop, snapshot, travel, type Snapshot } from "@/lib/rank/motion";
import type { Movement } from "@/lib/rank/standings";

export interface RankRow {
  key: string; rank: number; name: string; value: number; you: boolean;
  /** Set when the name links to a profile. */
  profile: boolean;
  avatar: string | null; photo: string | null;
  move: Movement | null;
  /** A second, quieter number ("12 solved"). */
  note?: string;
  /** Somewhere to go from this row ("Race it"). */
  link?: { href: string; text: string };
  tone?: "up" | "down" | null;
}
export interface Zone { after: number; label: string; tone: "up" | "down" }

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const TONE = { up: "bg-[color-mix(in_srgb,rgb(var(--bf-phosphor))_5%,rgb(var(--bf-pit)))]", down: "bg-[color-mix(in_srgb,rgb(var(--bf-warn))_5%,rgb(var(--bf-pit)))]" } as const;
const YOU = "bg-[color-mix(in_srgb,rgb(var(--bf-phosphor))_14%,rgb(var(--bf-pit)))]";

export default function RankBoard({ rows, zones = [], storageKey = null, epoch = "", label, unit = "XP", ordinals = false, offset = 0, all }: {
  rows: RankRow[]; zones?: Zone[]; storageKey?: string | null; epoch?: string; label: string; unit?: string;
  /** "4th" instead of "4". */
  ordinals?: boolean;
  /** The board starts after this many people shown elsewhere (the podium); `all` is then everyone, podium first. */
  offset?: number; all?: RankRow[];
}) {
  const list = useRef<HTMLOListElement>(null);
  const seen = useRef<Snapshot | null>(null);
  const running = useRef<Animation[]>([]);
  const [from, setFrom] = useState<{ values: Record<string, number>; rank?: number; ms?: number; go: boolean }>({ values: {}, go: false });
  const [ready, setReady] = useState(false);       // the server's HTML waits, unseen, for the order you last saw
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const [said, setSaid] = useState<{ text: string; before: Snapshot } | null>(null);
  const gaps = zones.map((z) => z.after).filter((n) => n > 0 && n < rows.length);
  const everyone = all ?? rows;

  // React's development double-run must look like a first showing again.
  useIsoLayoutEffect(() => { setReady(true); return () => { seen.current = null; }; }, []);

  /** Put every row where it stood in `before`, held there; the function returned lets them go. */
  const hold = (before: Snapshot, now: Snapshot, lead: boolean): (() => void) => {
    const ol = list.current!, items = [...ol.children] as HTMLLIElement[], quiet = still();
    running.current.forEach((a) => a.cancel());
    running.current = [];
    setFrom({ values: before.values, ...(lead && before.you && before.you === now.you ? { rank: before.rank, ms: leadMs(before.rank - now.rank) } : {}), go: false });
    let mine: (() => void) | null = null;
    // Slots count from the top of the whole ranking; the podium's people sit above this list.
    planMoves(before.order, now.order, now.you, lead).slice(offset).forEach((m, i) => {
      const el = items[i], dy = top(m.from) - top(m.to);
      if (!el || (!m.entering && dy === 0)) return;
      const a = el.animate(quiet || m.entering ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: `translateY(${dy}px)` }, { transform: "none" }],
        { duration: m.duration, delay: quiet ? 0 : m.delay, easing: m.lead ? EASE_MOVE : EASE_OUT, fill: "backwards" });
      a.pause();
      if (m.lead && !quiet) {                      // your row passes over the others
        el.dataset.lead = "";
        a.onfinish = a.oncancel = () => { delete el.dataset.lead; };
      }
      if (rows[i].you && !m.entering && !quiet) mine = () => {
        // Stuck to the window's edge, away from its own place? Then it doesn't fly there from the old one.
        const at = el.getBoundingClientRect().top - dy, own = ol.getBoundingClientRect().top + top(m.to);
        const stuck = Math.abs(at - own) > 2;
        (a.effect as KeyframeEffect).setKeyframes([{ transform: stuck ? "none" : `translateY(${dy}px)` }, { transform: "none" }]);
      };
      running.current.push(a);
    });
    return () => { mine?.(); running.current.forEach((a) => a.play()); setFrom((f) => ({ ...f, go: true })); };
  };
  const top = (slot: number) => (slot < offset ? -ROW * 0.6 : slotTop(slot - offset, gaps));

  useIsoLayoutEffect(() => {
    const ol = list.current;
    if (!ol) return;
    const now = snapshot(everyone, epoch), first = seen.current === null;
    let before = seen.current;
    if (first && storageKey) { try { before = parseSnapshot(localStorage.getItem(storageKey), epoch); } catch { /* storage is off */ } }
    seen.current = now;
    clearTimeout(timer.current);
    const save = () => { if (storageKey) try { localStorage.setItem(storageKey, JSON.stringify(now)); } catch { /* storage is off */ } };

    const text = first ? movedSentence(before, now, ordinal) : null;
    setSaid(text && before ? { text, before } : null);
    if (!before?.order.length) { save(); setFrom({ values: {}, go: true }); return; }
    const play = hold(before, now, first), go = () => { play(); save(); };
    if (!first || !running.current.length) { go(); return; }
    // The first showing waits until the board is on screen, and a moment longer to take in the old order.
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); timer.current = setTimeout(go, still() ? 0 : HOLD_MS); } }, { rootMargin: "0px 0px -15% 0px" });
    io.observe(ol);
    return () => { io.disconnect(); clearTimeout(timer.current); };
    // Rows are a new array for each answer from the server; that is exactly when to move.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, storageKey]);

  /** "Show me": go to your place and climb again. */
  const showMe = () => {
    const ol = list.current, me = rows.findIndex((r) => r.you);
    if (!ol || !said || !seen.current || me < 0) return;
    clearTimeout(timer.current);
    // Your own row may be stuck to the window's edge, so aim at the one beside its place.
    (ol.children[me + 1] ?? ol.children[me - 1] ?? ol).scrollIntoView({ block: "center", behavior: still() ? "auto" : "smooth" });
    const play = hold(said.before, seen.current, true);
    timer.current = setTimeout(play, still() ? 0 : 750);
  };

  return (
    <div className={ready ? "transition-opacity duration-200" : "rank-wait"}>
      {said && (
        <p className="mb-3 text-[14px] text-pale">
          <span role="status">{said.text}</span>{" "}
          {rows.some((r) => r.you) && <button type="button" onClick={showMe} className="text-info hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor">Show me</button>}
        </p>
      )}
      <div className="relative">
        {zones.filter((z) => z.after > 0 && z.after < rows.length).map((z) => (
          <div key={z.label} aria-hidden="true" className={`pointer-events-none absolute inset-x-0 flex items-center gap-3 ${z.tone === "up" ? "text-phosphor" : "text-warn"}`}
               style={{ top: slotTop(z.after, gaps) - GAP, height: GAP }}>
            <span className="h-px flex-1 bg-current opacity-40" />
            <span className="flex items-center gap-1.5 text-[12px]">
              <svg viewBox="0 0 12 12" width="10" height="10" fill="currentColor"><path d={z.tone === "up" ? "M6 2 11 9H1z" : "M6 10 1 3h10z"} /></svg>
              {z.label}
            </span>
            <span className="h-px w-6 bg-current opacity-40" />
          </div>
        ))}
        <ol ref={list} aria-label={label} start={rows[0]?.rank} className="relative list-none">
          {rows.map((r, i) => (
            <li key={r.key} data-key={r.key} data-rank={r.rank}
                style={{ height: ROW, marginTop: gaps.includes(i) ? GAP : 0 }}
                className={`relative flex items-center gap-3 px-3 sm:gap-4 sm:px-4 border-x border-t border-rim/70
                  ${i === 0 || gaps.includes(i) ? "rounded-t-lg" : ""} ${i === rows.length - 1 || gaps.includes(i + 1) ? "rounded-b-lg border-b" : ""}
                  ${r.you ? `${YOU} sticky top-14 bottom-0 z-[1] data-[lead]:z-[2] data-[lead]:shadow-[0_10px_24px_-10px_rgba(0,0,0,.65)]` : r.tone ? TONE[r.tone] : "bg-pit"}`}>
              <span className={`w-9 shrink-0 text-[14px] tabular-nums ${r.rank <= 3 ? "font-semibold text-bright" : "text-ghost"}`}>
                {r.you ? <CountUp to={r.rank} from={from.rank} ms={from.ms} go={from.go} format={ordinals ? ordinal : String} ease={travel} /> : ordinals ? ordinal(r.rank) : r.rank}
              </span>
              <Moved move={r.move} />
              {r.avatar || r.photo
                ? <UserFace photo={r.photo} avatar={r.avatar} seed={r.name} size={32} />
                : <span aria-hidden="true" className="h-8 w-8 shrink-0 rounded-[3px] border border-dashed border-muted" />}
              <span className="flex min-w-0 flex-1 items-baseline gap-1.5 text-[15px]">
                <span className="truncate">
                  {r.profile && !r.you ? <UserLink username={r.name} className="text-pale hover:text-bright hover:underline" />
                    : <span className={r.you ? "font-semibold text-bright" : "text-ghost"}>{r.name}</span>}
                </span>
                {r.you && <span className="shrink-0 text-[13px] text-ghost">(you)</span>}
              </span>
              {r.link && <Link href={r.link.href} aria-label={`${r.link.text}: ${r.name}`} className="shrink-0 text-[13px] text-info hover:underline">{r.link.text}</Link>}
              {r.note && <span className="hidden shrink-0 text-[13px] text-dim tabular-nums sm:block">{r.note}</span>}
              <span className="shrink-0 text-right text-[15px] text-bright">
                <CountUp to={r.value} from={from.values[rowCode(r.key)]} go={from.go} /> <span className="text-[12px] text-dim">{unit}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
