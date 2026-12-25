"use client";
/**
 * components/catch/CatchLab.tsx — Catch the AI (/catch): set the inputs of each cycle, watch the AI's design answer at once, and point at the output
 * that isn't what it was asked for (rules: lib/catch/game.ts). The AI's design runs in this browser; only the pointing goes to /api/catch.
 * The test, the tries and what's been found stay in this browser's storage.
 */
import { useEffect, useMemo, useState } from "react";
import { MOST, TRIES, play, signed, type Catch, type Claim, type Port, type Rows } from "@/lib/catch/game";
import type { Found } from "@/lib/catch/list";
import { compile } from "@/lib/core/compile";
import { unpackNet } from "@/lib/sumo/robot";

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-phosphor";
const BUTTON = `rounded-md border border-rim px-3 py-1.5 text-small text-pale transition-colors hover:border-ghost hover:text-bright disabled:opacity-40 ${FOCUS}`;
type Tried = Claim & { near: boolean };
interface Saved { rows?: Rows; tried?: Tried[]; found?: Found & { cycles: number }; xp?: number }
const key = (id: number) => `catch:${id}`;
const load = (n: number): Saved => { try { return JSON.parse(localStorage.getItem(key(n)) ?? "{}"); } catch { return {}; } };
export const wasFound = (n: number) => !!load(n).found;

/** One bit over a cycle, as a wave: the line, and the edge from the cycle before it. */
const Bit = ({ on, was }: { on: number; was: number | undefined }) => (
  <svg aria-hidden viewBox="0 0 44 28" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" fill="none" stroke="currentColor" strokeWidth={2} vectorEffect="non-scaling-stroke"><path d={`${was !== undefined && was !== on ? `M0 ${was ? 6 : 22}V${on ? 6 : 22}` : `M0 ${on ? 6 : 22}`}H44`} vectorEffect="non-scaling-stroke" /></svg>
);

export default function CatchLab({ c, newest }: { c: Catch; newest: boolean }) {
  const sim = useMemo(() => compile(unpackNet(c.net)), [c.net]), word = c.clocked ? "cycle" : "case", Word = c.clocked ? "Cycle" : "Case";
  const [rows, setRows] = useState<Rows>(c.test), [pick, setPick] = useState<Claim | null>(null), [tried, setTried] = useState<Tried[]>([]), [found, setFound] = useState<Saved["found"]>(), [xp, setXp] = useState(0), [say, setSay] = useState<{ tone: "ok" | "miss" | "error"; text: string } | null>(null), [busy, setBusy] = useState(false), [neg, setNeg] = useState(false), [shown, setShown] = useState<Found | null>(null), [ready, setReady] = useState(false);
  const out = useMemo(() => play(sim, c, rows), [sim, c, rows]), left = TRIES - tried.length, over = !found && left <= 0, wide = [...c.inputs, ...c.outputs].some(([, w]) => w >= 8), told = found ?? shown;

  useEffect(() => { const s = load(c.n); if (s.rows?.length) setRows(s.rows); setTried(s.tried ?? []); setFound(s.found); setXp(s.xp ?? 0); setReady(true); }, [c.n]);
  // Not before the saved state is in: the first render would write an empty one over it.
  useEffect(() => { if (ready) try { localStorage.setItem(key(c.n), JSON.stringify({ rows, tried, found, xp } satisfies Saved)); } catch { /* storage is off: the game still works */ } }, [ready, c.n, rows, tried, found, xp]);

  const change = (next: Rows) => { setRows(next); setPick(null); setSay(null); };
  const set = (t: number, i: number, v: number) => change(rows.map((r, k) => (k === t ? r.map((x, j) => (j === i ? v : x)) : r)));
  const num = (v: number, w: number) => String(neg && w >= 8 ? signed(v, w) : v).replace("-", "−");
  const typed = (text: string, w: number) => { const v = parseInt(text.replace("−", "-"), 10); return Number.isNaN(v) ? 0 : ((v % 2 ** w) + 2 ** w) % 2 ** w; };

  const accuse = async () => {
    if (!pick) return; setBusy(true); setSay(null);
    const r = await fetch("/api/catch", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ n: c.n, rows, claim: pick }) }).then(async (x) => ({ ok: x.ok, d: await x.json() })).catch(() => null); setBusy(false);
    if (!r?.ok) return setSay({ tone: "error", text: r?.d?.error ?? "The server didn't answer. Try again in a moment." });
    const [name, w] = c.outputs[pick.output];
    if (r.d.right) { setFound({ ...r.d, cycles: c.clocked ? pick.cycle + 1 : 1 }); setXp(r.d.xp); return setSay({ tone: "ok", text: `Caught it. ${name} has to be ${num(r.d.should, w)} there.` }); }
    setTried([...tried, { ...pick, near: r.d.near }]);
    setSay({ tone: "miss", text: `No, ${name} is right there. ${r.d.near ? "But something else in this test isn't." : "And so is everything else in this test, so you need another one."}` });
  };
  const reveal = async () => { const r = await fetch("/api/catch", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ n: c.n, show: true }) }).then((x) => (x.ok ? x.json() : null)).catch(() => null); if (!r) return setSay({ tone: "error", text: "The server didn't answer. Try again in a moment." }); setShown(r); setRows(r.rows); setPick(r.claim); setSay(null); };

  const lines = c.code.split("\n");
  return (
    <div className="grid gap-x-10 gap-y-12 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="min-w-0 space-y-9">
        <section aria-labelledby="asked"><h2 id="asked" className="text-lead font-semibold text-bright">What it was asked</h2><p className="mt-3 max-w-[64ch] whitespace-pre-line text-body text-pretty text-pale">{c.ask}</p></section>
        <section aria-labelledby="wrote"><h2 id="wrote" className="text-lead font-semibold text-bright">What it wrote</h2>
          <pre tabIndex={0} aria-label="The AI's Verilog" className={`no-ligatures mt-3 max-h-[620px] overflow-auto rounded-xl border border-rim bg-pit py-3 font-mono text-[12px] leading-[1.65] text-pale ${FOCUS}`}><code>{lines.map((l, i) => { const bad = told && i + 1 >= told.lines[0] && i + 1 <= told.lines[1]; return <span key={i} className={`block whitespace-pre pr-4 ${bad ? "bg-danger/20 text-bright" : ""}`}><span aria-hidden className="mr-4 inline-block w-9 select-none text-right text-ghost">{i + 1}</span>{l || " "}</span>; })}</code></pre>
          <p className="mt-3 text-small text-ghost">Word for word from {c.model}, a small model that runs on a laptop, on {c.asked}. It builds, and it passes the obvious test.</p>
        </section>
      </div>

      <section aria-labelledby="test" className="min-w-0">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
          <h2 id="test" className="text-lead font-semibold text-bright">Your test</h2>
          <p className="text-small text-ghost">{found ? `Caught in ${found.cycles} ${found.cycles === 1 ? word : `${word}s`}` : over ? "No tries left" : `${left} of ${TRIES} tries left`}</p>
        </div>
        <p className="mt-2 max-w-[66ch] text-body text-pretty text-pale">Set the inputs. The outputs are what its design really does. When one of them isn&apos;t what was asked for, press it.</p>
        <div className="mt-5 overflow-x-auto rounded-xl border border-rim bg-pit/40 pb-3" tabIndex={0} role="region" aria-label={`The test, ${word} by ${word}`}>
          <table className="border-separate border-spacing-0 text-small">
            <thead><tr><th scope="col" className="sticky left-0 z-10 bg-pit px-4 py-2 text-left font-normal text-ghost">{Word}</th>{rows.map((_, t) => <th key={t} scope="col" className="min-w-[46px] py-2 text-center font-mono font-normal text-ghost">{t + 1}</th>)}</tr></thead>
            <tbody>
              {c.inputs.map(([name, w], i) => (
                <tr key={name}><th scope="row" className="sticky left-0 z-10 bg-pit px-4 text-left font-mono font-normal text-pale">{name}</th>
                  {rows.map((r, t) => <td key={t} className="h-9 border-l border-rim/40 p-0">{w === 1
                    ? <button type="button" aria-pressed={!!r[i]} aria-label={`${name} in ${word} ${t + 1}`} disabled={!!found} onClick={() => set(t, i, r[i] ? 0 : 1)} className={`relative block h-9 w-full text-info hover:bg-info/10 ${FOCUS}`}><Bit on={r[i]} was={c.clocked ? rows[t - 1]?.[i] : undefined} /></button>
                    : <input aria-label={`${name} in ${word} ${t + 1}`} disabled={!!found} inputMode="numeric" key={`${r[i]}:${neg}`} defaultValue={num(r[i], w)} onFocus={(e) => e.target.select()} onBlur={(e) => { const v = typed(e.target.value, w); if (v !== r[i]) set(t, i, v); else e.target.value = num(r[i], w); }} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} className={`block h-9 w-full min-w-[46px] bg-transparent text-center font-mono text-info hover:bg-info/10 ${FOCUS}`} />}</td>)}
                </tr>
              ))}
              <tr aria-hidden><td className="sticky left-0 h-3 bg-pit" /><td colSpan={rows.length} className="h-3" /></tr>
              {c.outputs.map(([name, w], o) => (
                <tr key={name}><th scope="row" className="sticky left-0 z-10 bg-pit px-4 text-left font-mono font-normal text-bright">{name}</th>
                  {out.map((r, t) => { const on = pick?.cycle === t && pick.output === o, bad = on && told, was = tried.some((x) => x.cycle === t && x.output === o) && say?.tone === "miss" && on; return (
                    <td key={t} className="h-9 border-l border-rim/40 p-0"><button type="button" aria-pressed={on} aria-label={`${name} in ${word} ${t + 1} is ${num(r[o], w)}`} disabled={!!found || over} onClick={() => { setPick(on ? null : { cycle: t, output: o }); setSay(null); }} className={`relative block h-9 w-full min-w-[46px] text-center font-mono transition-colors ${bad ? "bg-danger/30 text-bright" : was ? "text-ghost" : on ? "bg-warn/25 text-bright" : "text-bright hover:bg-bright/10"} ${FOCUS}`}>{w === 1 ? <Bit on={r[o]} was={c.clocked ? out[t - 1]?.[o] : undefined} /> : num(r[o], w)}</button></td>
                  ); })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={BUTTON} disabled={rows.length >= MOST || !!found} onClick={() => change([...rows, c.inputs.map(() => 0)])}>Add a {word}</button>
          <button type="button" className={BUTTON} disabled={rows.length <= 1 || !!found} onClick={() => change(rows.slice(0, -1))}>Remove the last</button>
          <button type="button" className={BUTTON} disabled={!!found} onClick={() => change(c.test)}>The test it passed</button>
          <button type="button" className={BUTTON} disabled={!!found} onClick={() => change(rows.map((r) => r.map(() => 0)))}>All zero</button>
          {wide && <button type="button" aria-pressed={neg} className={BUTTON} onClick={() => setNeg(!neg)}>{neg ? "Show as 0 to 255" : "Show as signed"}</button>}
        </div>

        <div className="mt-6 min-h-[92px]">
          {pick && !told && !over && <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-lg border border-warn/50 px-4 py-3"><p className="text-body text-bright">{Word} {pick.cycle + 1}: <span className="font-mono">{c.outputs[pick.output][0]}</span> is <span className="font-mono">{num(out[pick.cycle][pick.output], c.outputs[pick.output][1])}</span>.</p><button type="button" disabled={busy} onClick={accuse} className={`rounded-md bg-phosphor px-4 py-2 text-body font-semibold text-void disabled:opacity-50 ${FOCUS}`}>{busy ? "Checking…" : "That's wrong"}</button></div>}
          <p role="status" className={`mt-3 text-body ${say?.tone === "ok" ? "text-phosphor" : say?.tone === "miss" ? "text-warn" : "text-danger"}`}>{say?.text}</p>
          {told && <div className="mt-3 rounded-xl border border-phosphor/40 p-5">
            <h3 className="text-lead font-semibold text-bright">What went wrong</h3>
            <p className="mt-2 max-w-[66ch] text-body text-pretty text-pale">{told.why}</p>
            {found && <p className="mt-3 text-small text-ghost">You needed {found.cycles} {found.cycles === 1 ? word : `${word}s`}{found.cycles > found.par ? `. It can be done in ${found.par}.` : ". We don't know a shorter way."}{xp > 0 && ` +${xp} XP.`}</p>}
          </div>}
          {over && !shown && <p className="mt-3 text-body text-pretty text-pale">{newest ? "That was your last try. The answer comes out when the next one does." : <>That was your last try. <button type="button" onClick={reveal} className={`text-pale underline decoration-rim underline-offset-4 hover:text-bright ${FOCUS}`}>Show me what went wrong</button></>}</p>}
        </div>
      </section>
    </div>
  );
}
