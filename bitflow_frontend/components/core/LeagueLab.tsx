"use client";
/**
 * components/core/LeagueLab.tsx — /core/league: the three boards, the season's programs, BitFlow's own CPUs as marks to
 * beat, and the box where a CPU is entered. Rows and podium are the site's shared ranking (components/rank).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Countdown from "@/components/rank/Countdown";
import Podium from "@/components/rank/Podium";
import RankBoard, { type RankRow, type Zone } from "@/components/rank/RankBoard";
import { CPU_SLUG } from "@/lib/core/machine";
import { BOARDS, type BoardId } from "@/lib/core/season";
import type { Entered, League } from "@/lib/core/league-server";
import { ordinal } from "@/lib/leagues";

const shown = (id: BoardId, v: number) => (id === "area" ? Math.round(v) : v >= 100 ? Math.round(v) : Math.round(v * 10) / 10);
const num = (v: number, digits = 1) => v.toLocaleString("en-US", { maximumFractionDigits: digits });
/** "1 cycle an instruction", "1.89 cycles an instruction" */
const pace = (cycles: number, steps: number) => { const n = num(cycles / steps, 2); return `${n} cycle${n === "1" ? "" : "s"} an instruction`; };
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
const DRAFT = "bitflow_core_entry";

export default function LeagueLab({ first }: { first: League }) {
  const [data, setData] = useState(first), [board, setBoard] = useState<BoardId>("time");
  const [mine, setMine] = useState<{ signedIn: boolean; code: string | null } | null>(null);
  const [code, setCode] = useState(""), [sending, setSending] = useState(false), [result, setResult] = useState<Entered | { ok: false; stage: null; message: string } | null>(null);
  const answer = useRef<HTMLDivElement>(null);
  const about = BOARDS.find((b) => b.id === board)!, rows = data.boards[board];

  useEffect(() => {
    fetch("/api/core/parts").then((r) => (r.ok ? r.json() : null)).catch(() => null).then((r: { signedIn: boolean; parts: Record<string, string> } | null) => {
      setMine({ signedIn: !!r?.signedIn, code: r?.parts?.[CPU_SLUG] ?? null });
      let draft: string | null = null;
      try { draft = localStorage.getItem(DRAFT); } catch { /* storage is off */ }
      setCode((c) => c || draft || r?.parts?.[CPU_SLUG] || "");
    });
  }, []);
  const edit = (v: string) => { setCode(v); try { localStorage.setItem(DRAFT, v); } catch { /* storage is off */ } };

  const { podium, rest, everyone, zones } = useMemo(() => {
    const best = data.house.find((h) => h.id === "house-pipeline")!;
    const everyone: RankRow[] = rows.map((r) => ({
      key: r.key, rank: r.rank, name: r.name, you: r.you, profile: r.profile, avatar: r.avatar, photo: r.photo, move: null, value: shown(board, r.value),
      note: `${num(r.mhz)} MHz, ${pace(r.total, data.steps)}`, link: { href: `/core/race/${r.you ? best.id : data.mine[0]?.id ?? best.id}/${r.key}`, text: "Race" },
    }));
    // BitFlow's CPUs are lines across the board, not places on it.
    const zones: Zone[] = data.house.map((h) => ({ after: rows.filter((r) => r.value < h[board]).length - 3, label: `Ahead of the ${h.name}`, tone: "up" as const }))
      .filter((z, i, all) => z.after > 0 && all.findIndex((o) => o.after === z.after) === i);
    return { everyone, podium: everyone.slice(0, 3).map((r, i) => ({ ...r, note: `${num(rows[i].mhz)} MHz` })), rest: everyone.slice(3), zones };
  }, [rows, board, data]);

  const enter = useCallback(async () => {
    setSending(true); setResult(null);
    const r = await fetch("/api/core/league", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) }).then(async (x) => ({ ok: x.ok, body: await x.json().catch(() => ({})) })).catch(() => null);
    const out: typeof result = r?.ok ? r.body as Entered : { ok: false, stage: null, message: r?.body?.error ?? "No answer. Check your connection and try again." };
    setResult(out); setSending(false);
    if (out?.ok) { const d = await fetch("/api/core/league").then((x) => (x.ok ? x.json() : null)).catch(() => null); if (d) setData(d); }
    requestAnimationFrame(() => answer.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  }, [code]);

  const btn = "rounded-md border border-rim px-3.5 py-2 text-[14px] text-pale transition-colors hover:text-bright hover:border-ghost disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor";
  const go = "rounded-md bg-phosphor px-4 py-2 text-[14px] font-semibold text-void transition-colors hover:bg-phosphor/85 disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
  const cell = "whitespace-nowrap py-2.5 pl-6 text-right tabular-nums";
  const counts = data.programs.filter(Boolean).length, last = data.programs[counts - 1]!;

  return (
    <>
      <p className="mt-4 text-[15px] text-pale">
        Season {data.season.id}, week {data.season.week} of {data.programs.length}.{" "}
        {data.season.nextAt ? <>{counts === 1 ? `${last.name} counts now` : `${counts} programs count now`}; the next one joins in <Countdown to={data.season.nextAt} className="font-semibold" />.</> : "Every program counts now."}
      </p>

      <section aria-label="Boards" className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div role="group" aria-label="Board" className="flex flex-wrap gap-1.5">
            {BOARDS.map((b) => (
              <button key={b.id} type="button" aria-pressed={board === b.id} onClick={() => setBoard(b.id)}
                      className={`rounded-md px-3.5 py-1.5 text-[15px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor ${board === b.id ? "bg-phosphor/15 text-phosphor" : "text-ghost hover:text-bright"}`}>
                {b.name}
              </button>
            ))}
          </div>
          <a href="#enter" className={go}>Enter your CPU</a>
        </div>
        <p className="mt-3 text-[14px] text-ghost">{about.about} Less is better.</p>
        {everyone.length ? (
          <div className="mt-8">
            <Podium rows={podium} unit={about.unit} />
            {rest.length > 0 && <div className="mt-8"><RankBoard rows={rest} all={everyone} offset={podium.length} zones={zones} unit={about.unit} label={`${about.name}, places from ${rest[0].rank}`} storageKey={`bitflow_rank_core_${board}`} epoch={`${data.season.id}.${counts}`} /></div>}
          </div>
        ) : (
          <p className="mt-8 rounded-xl border border-dashed border-rim p-8 text-[15px] text-pale">Nobody has entered a CPU this season yet. The first correct one takes all three boards.</p>
        )}
      </section>

      <section aria-labelledby="house" className="mt-14">
        <h2 id="house" className="font-serif text-[22px]">CPUs to beat</h2>
        <p className="mt-1 text-[14px] text-ghost">BitFlow&apos;s own designs, measured the same way as yours. They hold no places.</p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] text-[14px]">
            <thead className="border-b border-rim text-[13px] text-ghost">
              <tr><th scope="col" className="py-2 pr-4 text-left font-normal">CPU</th><th scope="col" className={`${cell} font-normal`}>Clock</th><th scope="col" className={`${cell} font-normal`}>Cycles an instruction</th><th scope="col" className={`${cell} font-normal`}>Time</th><th scope="col" className={`${cell} font-normal`}>Area</th></tr>
            </thead>
            <tbody>
              {data.house.map((h) => (
                <tr key={h.id} className="border-b border-rim/50">
                  <th scope="row" className="py-2.5 pr-4 text-left font-normal"><span className="text-bright">{h.name}</span><span className="hidden text-[13px] text-ghost sm:block">{h.about}</span></th>
                  <td className={cell}>{num(h.mhz)} MHz</td><td className={cell}>{num(h.total / data.steps, 2)}</td><td className={cell}>{num(h.time, h.time < 100 ? 1 : 0)} µs</td><td className={cell}>{num(h.area, 0)} µm²</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[14px]"><Link href="/core/race/house-single/house-pipeline" className="text-info hover:underline">Watch two of them race</Link></p>
      </section>

      <section aria-labelledby="enter" className="mt-14">
        <h2 id="enter" className="scroll-mt-20 font-serif text-[22px]">Enter your CPU</h2>
        <p className="mt-1 max-w-[70ch] text-[14px] text-ghost">
          A Verilog module called <code className="text-pale">rv_cpu</code> with the ports of <Link href={`/problems/${CPU_SLUG}`} className="text-info hover:underline">the last RISC-V step</Link>. One cycle an instruction, five, or a pipeline:
          anything goes, as long as registers and memory change in program order. Its gates run 16 test programs made up for you, then the season&apos;s. Only you can see your code.
        </p>
        {mine && !mine.signedIn ? <Link href="/login?next=/core/league" className={`${go} mt-4 inline-block`}>Sign in to enter</Link> : (
          <>
            <label htmlFor="cpu-code" className="sr-only">Verilog for rv_cpu and every module it uses</label>
            <textarea id="cpu-code" value={code} onChange={(e) => edit(e.target.value)} spellCheck={false} autoCapitalize="off" autoCorrect="off" placeholder="Paste rv_cpu and every module it uses"
                      className="mt-4 block h-[340px] w-full resize-y rounded-lg border border-rim bg-pit p-4 font-mono text-[13px] [font-variant-ligatures:none] leading-[1.6] text-pale focus:border-phosphor focus:outline-none" />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button type="button" className={go} disabled={sending || !code.trim()} onClick={enter}>{sending ? "Racing…" : "Enter it"}</button>
              {mine?.code && mine.code !== code && <button type="button" className={btn} onClick={() => edit(mine.code!)}>Use my solution to step 6</button>}
              {sending && <span className="text-[14px] text-ghost">Synthesising, testing and timing it. About twenty seconds.</span>}
            </div>
            <div ref={answer} role="status" className="mt-4 text-[15px]">
              {result && !result.ok && <p className="max-w-[80ch] whitespace-pre-wrap break-words rounded-lg border border-danger/40 bg-danger/5 p-4 text-pale"><span className="font-semibold text-danger">Not entered.</span> {result.message}</p>}
              {result?.ok && (
                <div className="rounded-lg border border-phosphor/40 bg-phosphor/5 p-4">
                  <p className="text-[17px] font-semibold text-bright">{result.again ? "You've already entered this one." : "It's right, and it's in."}</p>
                  <p className="mt-1 text-pale">
                    {num(result.measured.mhz)} MHz and {num(result.measured.areaUm2, 0)} µm². {BOARDS.map((b) => `${ordinal(result.ranks[b.id])} on ${b.name}`).join(", ")}, of {result.entrants}.
                  </p>
                  <p className="mt-2"><Link href={`/core/race/house-pipeline/${result.id}`} className="text-info hover:underline">Race it against the BitFlow pipeline</Link></p>
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {data.mine.length > 0 && (
        <section aria-labelledby="mine" className="mt-14">
          <h2 id="mine" className="font-serif text-[22px]">Your entries</h2>
          <p className="mt-1 text-[14px] text-ghost">Each board takes your best one, so a small CPU and a fast CPU can both count.</p>
          <ul className="mt-3">
            {data.mine.map((e, i) => (
              <li key={e.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-rim/50 py-2.5 text-[14px]">
                <span className="text-pale">{new Date(e.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}</span>
                <span className="tabular-nums text-ghost">{num(e.mhz)} MHz, {pace(e.total, data.steps)}, <span className="text-bright">{num(e.time, e.time < 100 ? 1 : 0)} µs</span>, {num(e.area, 0)} µm²</span>
                <Link href={`/core/race/${data.mine[i + 1]?.id ?? "house-pipeline"}/${e.id}`} className="text-info hover:underline">{data.mine[i + 1] ? "Race it against the one before" : "Race the pipeline"}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="programs" className="mt-14">
        <h2 id="programs" className="font-serif text-[22px]">This season&apos;s programs</h2>
        <ol className="mt-3">
          {data.programs.map((p, i) => (
            <li key={p?.id ?? i} className="flex gap-4 border-b border-rim/50 py-2.5 text-[14px]">
              <span className="w-16 shrink-0 text-ghost">Week {i + 1}</span>
              {p ? <span><span className="text-bright">{p.name}.</span> <span className="text-ghost">{p.about}</span></span>
                 : <span className="text-ghost">Joins on {day(new Date(Date.parse(data.season.startsAt) + i * 7 * 86_400_000).toISOString())}</span>}
            </li>
          ))}
        </ol>
        <p className="mt-3 max-w-[70ch] text-[14px] text-ghost">The season ends on {day(data.season.endsAt)}. Entries are timed on all eight programs at once, so yours moves with the board every Monday.</p>
      </section>
    </>
  );
}
