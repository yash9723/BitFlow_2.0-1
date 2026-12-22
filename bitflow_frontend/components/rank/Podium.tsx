"use client";
/**
 * components/rank/Podium.tsx — the top three, each standing on a chip package and wired to it: gold, silver and copper,
 * the three metals real chips are bonded with. The packages rise from the board 3rd, 2nd, 1st; then the bond wires
 * land. Heights follow the real rank, so two people sharing a place stand level, and one or two people get a podium of
 * their own size. With reduced motion it just fades in. Read in order: 1st, 2nd, 3rd (CSS puts 1st in the middle).
 */
import { useEffect, useRef } from "react";
import UserFace from "@/components/UserFace";
import UserLink from "@/components/UserLink";
import CountUp from "@/components/rank/CountUp";
import Moved from "@/components/rank/Moved";
import { EASE_OUT } from "@/lib/rank/motion";
import { ordinal } from "@/lib/leagues";
import type { RankRow } from "@/components/rank/RankBoard";

const METAL = [
  { name: "gold", wire: "#f3c65b", hi: "#ffe9a8", lo: "#8a5f12", h: 148 },
  { name: "silver", wire: "#cfd6de", hi: "#ffffff", lo: "#6d757e", h: 108 },
  { name: "copper", wire: "#d98a57", hi: "#ffcaa6", lo: "#7a3f1c", h: 78 },
] as const;
const RISE_MS = 420, STEP_MS = 100, WIRE_MS = 220;
const ORDER = ["order-2", "order-1", "order-3"];
const FACE = 60;

/** Bond wires from the die's edge down to the package's pads, three a side, in a 160 x 44 box. */
const WIRES = [[50, 20, 26], [50, 30, 14], [50, 38, 32], [110, 20, 134], [110, 30, 146], [110, 38, 128]]
  .map(([x, y, to]) => `M${x} ${y}C${(x * 2 + to) / 3} ${y - 22} ${to} ${y - 12} ${to} 42`);

export default function Podium({ rows, unit = "XP" }: { rows: RankRow[]; unit?: string }) {
  const list = useRef<HTMLOListElement>(null);
  const who = rows.map((r) => `${r.key}:${r.rank}`).join("|");

  useEffect(() => {
    const items = [...(list.current?.children ?? [])] as HTMLElement[];
    const quiet = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const running: Animation[] = [];
    items.forEach((li, i) => {
      const delay = (items.length - 1 - i) * STEP_MS;
      const up = li.querySelector<HTMLElement>("[data-rise]");
      if (up) running.push(up.animate(quiet ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: "translateY(102%)" }, { transform: "none" }],
        { duration: quiet ? 200 : RISE_MS, delay: quiet ? 0 : delay, easing: EASE_OUT, fill: "backwards" }));
      if (!quiet) li.querySelectorAll<SVGPathElement>("[data-wire]").forEach((w, k) => running.push(w.animate(
        [{ transform: "scale(0.2, 0)", opacity: 0 }, { transform: "none", opacity: 1 }],
        { duration: WIRE_MS, delay: delay + RISE_MS - 60 + (k % 3) * 25, easing: EASE_OUT, fill: "backwards" })));
    });
    return () => running.forEach((a) => a.cancel());
  }, [who]);

  return (
    <ol ref={list} aria-label="Top three" className="flex items-end justify-center gap-2 overflow-hidden px-1 pt-2 sm:gap-5">
      {rows.map((r, i) => {
        const m = METAL[Math.min(2, r.rank - 1)];
        return (
          <li key={r.key} data-key={r.key} data-rank={r.rank} className={`min-w-0 flex-1 max-w-[208px] overflow-hidden ${rows.length > 1 ? ORDER[i] : ""}`}>
            <div data-rise>
              <div className="px-1 text-center">
                <p className="truncate text-[15px] font-semibold text-bright">
                  {r.profile && !r.you ? <UserLink username={r.name} className="hover:underline" /> : r.name}
                </p>
                <p className="flex h-5 items-center justify-center gap-2 text-[13px] text-ghost">
                  {r.you && <span>you</span>}{r.move !== null && r.move !== 0 && <Moved move={r.move} className="" />}
                </p>
              </div>
              <div className="relative mt-2">
                <svg viewBox="0 0 160 44" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-x-0 bottom-0 z-[1] h-[50px] w-full overflow-visible">
                  {WIRES.map((d, k) => (
                    <path key={d} data-wire d={d} fill="none" stroke={m.wire} strokeWidth="1.6" strokeLinecap="round" vectorEffect="non-scaling-stroke"
                          style={{ transformBox: "fill-box", transformOrigin: k < 3 ? "100% 0" : "0 0" }} />
                  ))}
                </svg>
                <div className="relative z-[2] mx-auto w-fit rounded-[5px] p-[3px] shadow-[0_10px_18px_-8px_rgba(0,0,0,.7)]"
                     style={{ background: `linear-gradient(135deg, ${m.hi}, ${m.wire} 45%, ${m.lo})` }}>
                  {r.avatar || r.photo
                    ? <UserFace photo={r.photo} avatar={r.avatar} seed={r.name} size={FACE} className="block" />
                    : <span aria-hidden="true" className="block rounded-[3px] bg-[#14161a]" style={{ width: FACE, height: FACE }} />}
                </div>
                {/* the package's top, seen from slightly above */}
                <div aria-hidden="true" className="-mt-[14px] h-[26px] [clip-path:polygon(9%_0,91%_0,100%_100%,0_100%)] bg-[linear-gradient(180deg,#3a3e46,#25282e)]">
                  <div className="mx-auto flex h-full w-[78%] items-end justify-between pb-[5px]">
                    {Array.from({ length: 12 }, (_, k) => <i key={k} className="h-[4px] w-[5%] rounded-[1px]" style={{ background: m.wire, opacity: 0.85 }} />)}
                  </div>
                </div>
              </div>
              <div className="relative flex flex-col items-center justify-center bg-[linear-gradient(180deg,#1b1d22,#0e1013)] text-white" style={{ height: m.h }}>
                <span aria-hidden="true" className="absolute left-2.5 top-2.5 h-2 w-2 rounded-full bg-black/50 shadow-[inset_0_1px_1px_rgba(255,255,255,.18)]" />
                <span className="font-serif text-[34px] leading-none" style={{ color: m.wire }}>{ordinal(r.rank)}</span>
                <span className="mt-1.5 text-[14px] text-white/85"><CountUp to={r.value} from={0} delay={(rows.length - 1 - i) * STEP_MS} /> {unit}</span>
                {r.note && m.h > 80 && <span className="mt-0.5 text-[12px] text-white/60">{r.note}</span>}
              </div>
              <div aria-hidden="true" className="flex justify-between px-[7%]">
                {Array.from({ length: 7 }, (_, k) => <i key={k} className="h-3 w-[7%] rounded-b-[1px]" style={{ background: `linear-gradient(90deg, ${m.lo}, ${m.hi} 40%, ${m.wire} 60%, ${m.lo})` }} />)}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
