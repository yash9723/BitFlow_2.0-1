"use client";
/**
 * components/core/RaceTrack.tsx — two CPUs running the same program side by side, slowed down enough to watch. What
 * moves is the program's real memory traffic (worked out here with the software CPU): each word of data memory is a
 * pixel, and the bright trail is where the program is reading and writing. Each side's pace is its CPU's average over
 * the whole program, from the cycles and clock it was measured at.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Screen, { type ScreenHandle } from "@/components/core/Screen";
import { DATA_WORDS, Machine, PartsCore } from "@/lib/core/machine";
import { finish, type RaceProgram } from "@/lib/core/race";
import type { Racer } from "@/lib/core/league-server";

const COLOURS = ["#11151a", "#1d4ed8", "#0e7490", "#0f766e", "#15803d", "#4d7c0f", "#a16207", "#b45309", "#be123c", "#9d174d", "#7e22ce", "#4338ca", "#475569", "#7dd3fc", "#e0f2fe", "#ffffff"];
const TRAIL = 216, SHOW_MS = 7000;
const num = (v: number, digits = 1) => v.toLocaleString("en-US", { maximumFractionDigits: digits });

/** Which word each instruction touches (-1: none), and what a store leaves there. */
function traffic(words: number[]) {
  const m = new Machine(words, new PartsCore()), at: number[] = [], left: (number | null)[] = [];
  while (!m.waiting && at.length < 200_000) {
    m.step();
    const r = m.core.last, load = (r.word & 0x7f) === 0x03, there = (load || r.we) && r.addr >>> 12 === 0;
    at.push(there ? r.addr >>> 2 : -1); left.push(there && r.we ? r.wdata : null);
  }
  return { at, left };
}
const hue = (v: number) => (v === 0 ? 0 : 1 + (((v ^ (v >>> 5) ^ (v >>> 11) ^ (v >>> 19)) >>> 0) % 12));

export default function RaceTrack({ a, b, programs }: { a: Racer; b: Racer; programs: RaceProgram[] }) {
  const [id, setId] = useState(programs[programs.length - 1].id), [state, setState] = useState<"ready" | "running" | "done">("ready");
  const screenA = useRef<ScreenHandle>(null), screenB = useRef<ScreenHandle>(null), barA = useRef<HTMLDivElement>(null), barB = useRef<HTMLDivElement>(null), raf = useRef(0);
  const program = programs.find((p) => p.id === id)!, run = useMemo(() => traffic(finish(program.src)), [program]);
  const timeA = a.cycles[id] / a.mhz, timeB = b.cycles[id] / b.mhz, slow = Math.max(timeA, timeB), quick = Math.min(timeA, timeB);
  const winner = timeA === timeB ? null : timeA < timeB ? a : b;

  const start = useCallback(() => {
    cancelAnimationFrame(raf.current);
    const sides = [{ screen: screenA, bar: barA, time: timeA }, { screen: screenB, bar: barB, time: timeB }].map((s) => ({ ...s, data: new Int32Array(DATA_WORDS), done: 0 }));
    const all = run.at.length;
    const draw = (s: (typeof sides)[number], upto: number) => {
      for (; s.done < upto; s.done++) { const v = run.left[s.done]; if (v !== null) s.data[run.at[s.done]] = v; }
      const pixels = Uint8Array.from(s.data, hue);
      if (upto < all) for (let i = Math.max(0, upto - TRAIL); i < upto; i++) if (run.at[i] >= 0) { const age = (upto - i) / TRAIL; pixels[run.at[i]] = age < 0.15 ? 15 : age < 0.5 ? 14 : 13; }
      s.screen.current?.draw(pixels, COLOURS);
      if (s.bar.current) s.bar.current.style.transform = `scaleX(${upto / all})`;
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { sides.forEach((s) => draw(s, all)); setState("done"); return; }
    setState("running");
    const t0 = performance.now(), step = (now: number) => {
      const far = sides.map((s) => Math.min(1, Math.max(0, now - t0) / (SHOW_MS * (s.time / slow))));
      sides.forEach((s, i) => draw(s, Math.floor(far[i] * all)));
      if (Math.min(...far) < 1) raf.current = requestAnimationFrame(step); else setState("done");
    };
    raf.current = requestAnimationFrame(step);
  }, [run, timeA, timeB, slow]);
  useEffect(() => { start(); return () => cancelAnimationFrame(raf.current); }, [start]);

  const side = (r: Racer, time: number, screen: React.RefObject<ScreenHandle>, bar: React.RefObject<HTMLDivElement>) => (
    <section aria-label={r.name} className="min-w-0">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="truncate font-serif text-[20px]">{r.name}{r.you && <span className="text-[14px] font-normal text-ghost"> (you)</span>}</h2>
        <p className={`shrink-0 text-[15px] tabular-nums ${state === "done" && winner === r ? "font-semibold text-phosphor" : "text-pale"}`}>{num(time, time < 100 ? 1 : 0)} µs</p>
      </div>
      <div data-theme="dark" className="mt-3 rounded-xl bg-[#14171c] p-3 shadow-[0_18px_40px_-20px_rgba(0,0,0,.8)]">
        <Screen ref={screen} label={`Data memory of ${r.name} while it runs ${program.name}`} />
        <div aria-hidden="true" className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10"><div ref={bar} className={`h-full w-full origin-left ${winner === r ? "bg-[#00e87a]" : "bg-[#4db8ff]"}`} style={{ transform: "scaleX(0)" }} /></div>
      </div>
      <dl className="mt-4 text-[14px]">
        {[["Clock", `${num(r.mhz)} MHz`], ["Cycles", num(r.cycles[id], 0)], ["Cycles an instruction", num(r.cycles[id] / run.at.length, 2)], ["Area", `${num(r.areaUm2, 0)} µm²`]].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3 border-b border-rim/50 py-2"><dt className="text-ghost">{k}</dt><dd className="tabular-nums text-bright">{v}</dd></div>
        ))}
      </dl>
    </section>
  );

  return (
    <>
      <div className="mt-6 flex flex-wrap items-center gap-1.5" role="group" aria-label="Program">
        {programs.map((p) => (
          <button key={p.id} type="button" aria-pressed={p.id === id} onClick={() => setId(p.id)}
                  className={`rounded-md px-3 py-1.5 text-[14px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor ${p.id === id ? "bg-phosphor/15 text-phosphor" : "text-ghost hover:text-bright"}`}>{p.name}</button>
        ))}
      </div>
      <p className="mt-3 max-w-[70ch] text-[14px] text-ghost">{program.about} Shown about {num(Number(((SHOW_MS * 1000) / slow).toPrecision(1)), 0)} times slower than life. Every pixel is a word of memory; white is where the program is now.</p>
      <div className="mt-7 grid gap-8 sm:grid-cols-2 lg:gap-12">{side(a, timeA, screenA, barA)}{side(b, timeB, screenB, barB)}</div>
      <div className="mt-8 flex flex-wrap items-center gap-4">
        <button type="button" onClick={start} className="rounded-md bg-phosphor px-4 py-2 text-[14px] font-semibold text-void hover:bg-phosphor/85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor">Race again</button>
        <p role="status" className="text-[15px] text-pale">
          {state === "done" && (winner ? <><span className="font-semibold text-bright">{winner.name}</span> wins: {num((slow / quick - 1) * 100, slow / quick < 1.1 ? 1 : 0)}% faster on {program.name}.</> : "A dead heat.")}
        </p>
      </div>
    </>
  );
}
