"use client";
/**
 * components/rank/WeekResult.tsx — the league page's crest, and the ceremony for the week that just ended.
 *
 * The ceremony opens by itself once per finished week (the last one seen is kept in this browser), and again from
 * "Watch it again". Your bar climbs from the bottom of last week's league to where you finished. If that took you over
 * the promotion line, the crest melts and is re-cast in the next tier's metal; if you stayed or moved down it's short
 * and says what to do next. The other bars are anonymous and all alike: they show places, nobody's XP. Skip (or Escape) is always there, the result is in the
 * dialog's name from the start for screen readers, and with reduced motion it opens on the last frame.
 * Only one 3D crest runs at a time: the page's own stops while the ceremony is open.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import CrestStill from "@/components/rank/CrestStill";
import TierCrest from "@/components/rank/TierCrest";
import { EASE_MOVE, passTime } from "@/lib/rank/motion";
import { ordinal, tierName } from "@/lib/leagues";
import { svgToPng } from "@/lib/svg-image";
import type { LastWeek } from "@/lib/leagues-server";

const SEEN = "bitflow_league_seen";
const CLIMB_MS = 1100, HOLD_MS = 250, CAST_MS = 2900;

const place = (l: LastWeek) => `${ordinal(l.rank)} of ${l.of}`;
const headline = (l: LastWeek) => (l.result === "up" ? `Promoted to ${tierName(l.to)}` : l.result === "down" ? `Down to ${tierName(l.to)}` : `You stay in ${tierName(l.to)}`);
function next(l: LastWeek): string {
  if (l.result === "up") return `Your week in ${tierName(l.to)} has started, and everyone is back to zero.`;
  if (l.result === "down") return `One good week takes you back to ${tierName(l.from)}.`;
  if (l.of < 2) return "You were the only one in your league, so nobody could move up.";
  if (!l.up) return `There is nothing above ${tierName(l.to)}. This week everyone is back to zero.`;
  return `${l.up === 1 ? "Only 1st place" : `The top ${l.up}`} moved up. This week everyone is back to zero.`;
}

/** Last week's league as anonymous bars, yours climbing to its place across the line. */
function Climb({ last, go, onDone }: { last: LastWeek; go: boolean; onDone: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(last.rank);
  const done = useRef(onDone); done.current = onDone;
  const h = Math.max(7, Math.min(16, Math.floor(210 / last.of)));

  useEffect(() => {
    const el = box.current;
    if (!el || !go) return;
    const bars = [...el.querySelectorAll<HTMLElement>("[data-bar]")], from = last.of, places = from - last.rank;
    const running: Animation[] = [], timers: ReturnType<typeof setTimeout>[] = [];
    setAt(from);
    bars.forEach((b, i) => {
      const rank = i + 1;
      if (rank === last.rank && places) running.push(b.animate([{ transform: `translateY(${places * h}px)` }, { transform: "none" }], { duration: CLIMB_MS, delay: HOLD_MS, easing: EASE_MOVE, fill: "backwards" }));
      if (rank > last.rank) {
        const t = HOLD_MS + passTime(from, last.rank, rank, CLIMB_MS);
        running.push(b.animate([{ transform: `translateY(${-h}px)` }, { transform: "none" }], { duration: 160, delay: Math.max(0, t - 80), easing: "ease-out", fill: "backwards" }));
        timers.push(setTimeout(() => setAt(rank - 1), t));
      }
    });
    timers.push(setTimeout(() => done.current(), places ? HOLD_MS + CLIMB_MS : HOLD_MS));
    return () => { running.forEach((a) => a.cancel()); timers.forEach(clearTimeout); setAt(last.rank); };
  }, [go, last, h]);

  return (
    <div className="flex items-center gap-4" aria-hidden="true">
      <p className="w-20 shrink-0 text-right font-serif text-[34px] leading-none tabular-nums text-bright">{ordinal(at)}</p>
      <div ref={box} className="relative flex-1">
        {Array.from({ length: last.of }, (_, i) => (
          <div key={i} data-bar className="relative flex items-center" style={{ height: h, zIndex: i + 1 === last.rank ? 1 : 0 }}>
            <span className={`block rounded-[2px] ${i + 1 === last.rank ? "bg-phosphor shadow-[0_3px_8px_-2px_rgba(0,0,0,.8)]" : "bg-rim"}`}
                  style={{ height: h - 3, width: i + 1 === last.rank ? "76%" : "70%" }} />
          </div>
        ))}
        {last.up > 0 && last.up < last.of && (
          <span className="absolute inset-x-0 flex -translate-y-1/2 items-center gap-2 text-[12px] text-phosphor" style={{ top: last.up * h - 2 }}>
            <span className="h-px flex-1 bg-current" />moves up
          </span>
        )}
      </div>
    </div>
  );
}

export default function WeekResult({ tier, last, children }: { tier: number; last: LastWeek | null; children: React.ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null), card = useRef<SVGSVGElement>(null), onward = useRef<HTMLButtonElement>(null);
  const [run, setRun] = useState(0);                       // each showing gets its own crest and climb
  const [stage, setStage] = useState<"closed" | "climb" | "cast" | "done">("closed");
  const [cast, setCast] = useState(false);                 // the new metal is showing
  const [skipped, setSkipped] = useState(false);

  const open = useCallback(() => {
    if (!last) return;
    const quiet = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setRun((n) => n + 1);
    setCast(quiet); setSkipped(quiet);
    setStage(quiet ? "done" : "climb");
    try { localStorage.setItem(SEEN, last.key); } catch { /* storage is off: it will show again */ }
  }, [last]);

  // Shown once its content is in place, so it never opens empty and grows.
  useEffect(() => { if (run && !dialog.current?.open) dialog.current?.showModal(); }, [run]);

  useEffect(() => {
    if (!last) return;
    let seen: string | null = null;
    try { seen = localStorage.getItem(SEEN); } catch { return; }      // can't remember it was shown: leave it to the button
    if (seen === last.key) return;
    const t = setTimeout(open, 350);
    return () => clearTimeout(t);
  }, [last, open]);

  useEffect(() => {
    if (stage !== "cast") return;
    const t = setTimeout(() => { setCast(true); setStage("done"); }, CAST_MS + 200);
    return () => clearTimeout(t);
  }, [stage]);

  const shown = useRef(0);                                 // when the result appeared
  useEffect(() => { if (stage === "done") { shown.current = performance.now(); onward.current?.focus({ preventScroll: true }); } }, [stage]);   // Skip is gone: don't lose the keyboard
  /** This button takes Skip's place, so a click that was meant for Skip mustn't close the result unread. */
  const go = (e: React.MouseEvent) => { if (e.timeStamp > shown.current + 250) dialog.current?.close(); };

  const skip = () => { setSkipped(true); setCast(true); setStage("done"); };
  const save = async () => {
    if (!card.current || !last) return;
    const png = await svgToPng(new XMLSerializer().serializeToString(card.current));
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(png), download: `bitflow-${tierName(last.to).toLowerCase()}-league.png` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  };

  const up = last?.result === "up", told = !up || cast;
  const recent = last && Date.now() - Date.parse(last.week) < 14 * 86_400_000;
  const btn = "rounded-md px-4 py-2 text-[14px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";

  return (
    <>
      <div className="flex flex-col items-center gap-6 sm:flex-row sm:gap-9">
        <TierCrest tier={tier} live={stage === "closed"} className="w-[190px] shrink-0 sm:w-[224px]" />
        <div className="min-w-0 text-center sm:text-left">
          {children}
          {last && (
            <p className="mt-4 text-[13px] text-ghost">
              <span suppressHydrationWarning>{recent ? "Last week" : "Your last league week"}</span>: {place(last)},{" "}
              {last.result === "up" ? `promoted to ${last.tierName}` : last.result === "down" ? `moved down to ${last.tierName}` : `stayed in ${last.tierName}`}.{" "}
              <button type="button" onClick={open} className="text-info hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor">Watch it again</button>
            </p>
          )}
        </div>
      </div>

      {last && (
        <dialog ref={dialog} data-theme="dark" aria-label={`Your league result: ${place(last)}. ${headline(last)}.`}
                onClose={() => setStage("closed")}
                className="m-auto w-[min(520px,calc(100vw-24px))] max-h-[calc(100dvh-24px)] overflow-y-auto rounded-2xl border border-rim bg-[#0b0c10] p-6 text-bright shadow-[0_30px_80px_-20px_rgba(0,0,0,.9)] outline-none backdrop:bg-black/75 sm:p-8">
          {stage !== "closed" && (
            <div key={run}>
              <TierCrest tier={up ? last.from : last.to} controls={false}
                         meltTo={up && stage !== "climb" ? last.to : null} atOnce={skipped} onCast={() => setCast(true)}
                         className="mx-auto w-[min(230px,52vw)]" />
              <div className="mt-2 text-center">
                <h2 key={String(told)} className="rank-say font-serif text-[30px] leading-tight">{told ? headline(last) : `Your week in ${tierName(last.from)}`}</h2>
                <p className="mt-2 text-[15px] text-pale tabular-nums">{place(last)}, {last.xp.toLocaleString("en-US")} XP</p>
              </div>
              <div className="mt-6"><Climb last={last} go={stage === "climb"} onDone={() => setStage(up ? "cast" : "done")} /></div>
              <p className={`mt-6 text-center text-[14px] text-ghost transition-opacity duration-200 ${stage === "done" ? "opacity-100" : "opacity-0"}`}>{next(last)}</p>
              <div className="mt-6 flex min-h-[96px] flex-wrap content-start justify-center gap-2 sm:min-h-0">
                {stage !== "done" ? <button type="button" onClick={skip} className={`${btn} border border-rim text-pale hover:text-bright`}>Skip</button> : (
                  <>
                    <button ref={onward} type="button" onClick={go} className={`${btn} bg-phosphor font-semibold text-black hover:bg-phosphor/85`}>On to this week</button>
                    {last.result !== "down" && <button type="button" onClick={save} className={`${btn} border border-rim text-pale hover:text-bright`}>Save picture</button>}
                    <button type="button" onClick={open} className={`${btn} text-ghost hover:text-bright`}>Replay</button>
                  </>
                )}
              </div>
            </div>
          )}
          {/* the picture "Save picture" makes: no name on it, and system fonts, because a picture can't load the site's */}
          <svg ref={card} xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" className="hidden" aria-hidden="true" fontFamily="Inter, 'Segoe UI', system-ui, sans-serif">
            <rect width="1200" height="630" fill="#0b0c10" />
            <svg x="80" y="115" width="400" height="400"><CrestStill tier={last.to} size={400} /></svg>
            <text x="550" y="262" fontSize="62" fontWeight="700" fill="#ffffff">{last.result === "up" ? "Promoted to" : "Holding"}</text>
            <text x="550" y="338" fontSize="76" fontWeight="700" fill="#00e87a">{tierName(last.to)}</text>
            <text x="550" y="404" fontSize="32" fill="#c9ccda">{place(last)} · {last.xp.toLocaleString("en-US")} XP in a week</text>
            <text x="550" y="506" fontSize="26" fill="#8a8ea3">BitFlow weekly leagues · bitflowvlsi.com</text>
          </svg>
        </dialog>
      )}
    </>
  );
}
