"use client";
/**
 * components/wave/WaveLab.tsx — /wave: today's puzzle. Your line's wave is drawn as you type; a try sends the line to the server,
 * which says how far it got. Tries, what y is known to be, and the streak live in this browser.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Countdown from "@/components/rank/Countdown";
import { CYCLES, MAX_CHARS, PRICES, TRIES, XP, againstPar, read, result, shareText, solves, wave, type Puzzle, type Try } from "@/lib/wave/game";
import WaveView from "./WaveView";

interface Saved { tries: Try[]; y: number[] }
const KEY = (n: number) => `bitflow_wave:${n}`, STREAK = "bitflow_wave_streak";
const load = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) ?? "null"); } catch { return null; } };
const save = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage is off: this visit only */ } };
const gatesText = (n: number) => `${n} gate${n === 1 ? "" : "s"}`;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** One try as sixteen squares: right, the first wrong one, and what wasn't reached. */
function Squares({ t }: { t: Try }) {
  return <span role="img" aria-label={solves(t) ? "right in every cycle" : `right for ${t.right} of ${CYCLES} cycles`} className="grid flex-1 grid-cols-[repeat(16,minmax(0,1fr))] gap-[3px]">
    {Array.from({ length: CYCLES }, (_, i) => <span key={i} className={`flex h-5 items-center justify-center rounded-[3px] text-[11px] font-bold leading-none ${i < t.right ? "bg-phosphor text-void" : i === t.right ? "bg-danger text-void" : "bg-rim/60"}`}>{i < t.right ? "" : i === t.right ? "×" : ""}</span>)}
  </span>;
}

export default function WaveLab({ p, current, yesterday, next, signedIn }: { p: Puzzle; /** Today's number. */ current: number; yesterday: { n: number; answer: string } | null; /** When the next one comes out. */ next: string; signedIn: boolean }) {
  const [line, setLine] = useState(""), [state, setState] = useState<Saved>({ tries: [], y: p.shown }), [busy, setBusy] = useState(false), [note, setNote] = useState<string | null>(null), [xp, setXp] = useState(0), [streak, setStreak] = useState(0), [copied, setCopied] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const s = load<Saved>(KEY(p.n)); if (s?.tries?.length) { setState({ tries: s.tries, y: s.y.length > p.shown.length ? s.y : p.shown }); setLine(s.tries[s.tries.length - 1].text); }
    const k = load<{ last: number; days: number }>(STREAK); if (k && k.last >= current - 1) setStreak(k.days);
  }, [p, current]);

  const parsed = useMemo(() => (line.trim() ? read(line, p) : null), [line, p]), yours = useMemo(() => (parsed?.ok ? wave(parsed.expr, p) : null), [parsed, p]);
  const won = result(state.tries), left = TRIES - state.tries.length, over = left <= 0;
  const clash = yours ? state.y.findIndex((v, t) => v !== yours[t]) : -1, same = (t: Try) => t.text.replace(/\s/g, "") === line.replace(/\s/g, ""), used = !!parsed?.ok && state.tries.some(same);
  /** What the last try found, in words: the squares alone say it in colour. */
  const last = state.tries[state.tries.length - 1], found = last && (solves(last) ? "Right in every cycle." : `Right for ${last.right} cycles. In cycle ${last.right}, y is really ${state.y[last.right]}.`);

  const go = useCallback(async (e: React.FormEvent) => {
    e.preventDefault(); if (busy || over || !parsed?.ok || clash >= 0 || used) return;
    setBusy(true); setNote(null);
    try {
      const r = await fetch("/api/wave", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ n: p.n, line }) }).then(async (x) => ({ ok: x.ok, body: await x.json().catch(() => ({})) })).catch(() => null);
      if (!r?.ok || !r.body.ok) { setNote(r?.body?.error ?? "No answer. Check your connection; that try wasn't used."); return; }
      const first = !result(state.tries), tries = [...state.tries, { text: line.trim(), right: r.body.right, gates: r.body.gates }], s = { tries, y: r.body.y.length > state.y.length ? r.body.y : state.y };
      setState(s); save(KEY(p.n), s); if (r.body.xp) setXp(r.body.xp);
      if (first && result(tries) && p.n === current) { const k = load<{ last: number; days: number }>(STREAK), days = k && k.last === current - 1 ? k.days + 1 : k?.last === current ? k.days : 1; save(STREAK, { last: current, days }); setStreak(days); }
      // The button turns off until the line changes: put a keyboard back in the box. Not on a phone, where that would cover the result.
      if (window.matchMedia("(pointer: fine)").matches) input.current?.focus({ preventScroll: true });
    } finally { setBusy(false); }
  }, [busy, over, parsed, clash, used, p, line, state, current]);

  /** The keys under the box: for phones, where these signs are three taps away. */
  const put = (s: string) => { const el = input.current; if (!el) return; const a = el.selectionStart ?? line.length, b = el.selectionEnd ?? a, text = line.slice(0, a) + s + line.slice(b); if (text.length > MAX_CHARS) return; setLine(text); requestAnimationFrame(() => { el.focus({ preventScroll: true }); el.setSelectionRange(a + s.length, a + s.length); }); };
  const bus = p.inputs.some((i) => i.width > 1) || p.width > 1, names = [...p.inputs.map((i) => i.name), ...(p.kind === "reg" ? ["y"] : [])], keys = [...names, "~", "&", "|", "^", "==", "?", ":", "(", ")", ...(bus ? ["+", "-", ">", "<", "[", "]", "0", "1", "2"] : [])];
  const share = async () => {
    const text = shareText(p, state.tries, `${location.origin}/wave${p.n === current ? "" : `/${p.n}`}`);
    try { if (navigator.share && window.matchMedia("(pointer: coarse)").matches) { await navigator.share({ text }); return; } await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* they closed the share sheet */ }
  };
  const btn = "rounded-md border border-rim px-3.5 py-2 text-[14px] text-pale transition-colors hover:border-ghost hover:text-bright focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor", main = "rounded-md bg-phosphor px-4 py-2 text-[14px] font-semibold text-void transition-colors hover:bg-phosphor/85 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";

  return (
    <>
      <p className="mt-3 max-w-[66ch] text-[15px] text-pale">
        {p.kind === "wire" ? <>Which circuit turns {names.join(" and ").replace(/ and (?=.* and )/g, ", ")} into <b className="text-phosphor">y</b>? Write it as one line of Verilog. Here y is a wire: it depends only on the inputs in the same cycle.</>
          : <>Which circuit makes <b className="text-phosphor">y</b>? Write it as one line of Verilog. Here y is a register: it starts at 0, and at every rising edge it takes the value of your line. Your line can use y itself.</>}
      </p>

      <section aria-label="The waves" className="mt-6 rounded-xl border border-rim bg-pit/40 p-3 sm:p-5">
        <WaveView p={p} y={state.y} yours={yours} />
      </section>

      <form onSubmit={go} className="mt-5">
        <label htmlFor="wave-line" className="sr-only">Your line of Verilog</label>
        <div className="flex items-center gap-2 rounded-lg border border-rim bg-pit px-3 focus-within:border-phosphor">
          <span aria-hidden="true" className="whitespace-nowrap font-mono text-[15px] text-ghost [font-variant-ligatures:none]">{p.kind === "wire" ? "assign y =" : "y <="}</span>
          <input id="wave-line" ref={input} value={line} onChange={(e) => { setLine(e.target.value); setNote(null); }} maxLength={MAX_CHARS + 20} disabled={over} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder={over ? "" : names.slice(0, 2).join(" & ") || "y"}
                 aria-describedby="wave-says" className="min-w-0 flex-1 bg-transparent py-3 font-mono text-[16px] text-bright [font-variant-ligatures:none] placeholder:text-dim focus:outline-none" />
          <span aria-hidden="true" className="font-mono text-[15px] text-ghost">;</span>
        </div>
        {!over && <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Signs to insert">{keys.map((k) => <button key={k} type="button" onClick={() => put(k)} className="min-h-9 min-w-9 rounded-md border border-rim px-2 font-mono text-[15px] text-pale [font-variant-ligatures:none] hover:border-ghost hover:text-bright focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor">{k}</button>)}</div>}
        <p id="wave-says" className="mt-2 min-h-[1.4rem] text-[14px] text-ghost" aria-live="polite">
          {note ? <span className="text-danger">{note}</span> : over ? found : !parsed ? "Your wave appears under y as you type." : !parsed.ok ? parsed.error : used ? (same(last) ? found : "You've tried this one.") : clash >= 0 ? `${gatesText(parsed.gates)}. It's wrong in cycle ${clash}, which you can already see, so it would only waste a try.` : `${gatesText(parsed.gates)}. It fits everything you can see.`}
        </p>
        {!over && <div className="mt-2 flex flex-wrap items-center gap-3">
          <button type="submit" className={main} disabled={busy || !parsed?.ok || clash >= 0 || used}>{busy ? "Running…" : won ? "Try a lighter one" : "Run it"}</button>
          <span className="text-[14px] text-ghost">Try {state.tries.length + 1} of {TRIES}. Par is {gatesText(p.par)}.</span>
        </div>}
      </form>

      {state.tries.length > 0 && <ol aria-label="Your tries" className="mt-6 space-y-2.5">
        {state.tries.map((t, i) => <li key={i} className="flex flex-wrap items-center gap-x-4 gap-y-1"><Squares t={t} /><span className="w-full truncate font-mono text-[13px] text-pale [font-variant-ligatures:none] sm:w-56">{t.text} <span className="text-ghost">· {gatesText(t.gates)}</span></span></li>)}
      </ol>}

      <div role="status">
        {(won || over) && <section className={`mt-6 rounded-xl border p-5 ${won ? "border-phosphor/40 bg-phosphor/5" : "border-rim bg-pit/40"}`}>
          <h2 className="font-serif text-[22px] text-bright">{won ? `Solved in ${won.at}, with ${gatesText(won.gates)}: ${againstPar(won.gates, p.par)}` : "Out of tries"}</h2>
          <p className="mt-1 text-[14px] text-pale">
            {won ? won.gates > p.par ? over ? `It can be done with ${p.par}.` : `It can be done with ${p.par}. Your other tries can go into a lighter one.` : won.gates < p.par ? "That's lighter than anything we found. Well done." : "We don't know a lighter one." : p.n < current ? "Have a look at the answer below." : "The answer is here tomorrow."}
            {xp > 0 && <> <b className="text-phosphor">+{xp} XP.</b></>}{won && !signedIn && p.n === current && <> <Link href="/login?next=/wave" className="text-info hover:underline">Sign in</Link> to earn {XP} XP for a day&apos;s wave.</>}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-4"><button type="button" className={btn} onClick={share}>{copied ? "Copied" : "Share the squares"}</button>{p.n === current ? <span className="text-[14px] text-ghost">Next wave in <Countdown to={next} />{streak > 1 && <>. {streak} days in a row</>}</span> : <Link href="/wave" className="text-[14px] text-info hover:underline">Today&apos;s wave</Link>}</div>
        </section>}
      </div>

      <section className="mt-12 grid gap-x-12 gap-y-8 text-[14px] text-pale sm:grid-cols-2">
        <div>
          <h2 className="font-serif text-[20px] text-bright">How it works</h2>
          <ul className="mt-2 space-y-2">
            <li>A try runs like a testbench: until its first wrong cycle. Then you see what y really was there.</li>
            <li>Six tries. Get all sixteen cycles right, with as few gates as you can.</li>
            <li>Mondays are easy and Sundays are hard. From Thursday, y can remember.</li>
          </ul>
          {yesterday && <details className="mt-5"><summary className="cursor-pointer text-info">{p.n === yesterday.n ? "This wave's answer" : "Yesterday's answer"}</summary><p className="mt-2"><code className="font-mono text-bright [font-variant-ligatures:none]">{yesterday.answer}</code> <Link href={`/wave/${yesterday.n}`} className="ml-2 text-info hover:underline">{p.n === yesterday.n ? "" : "Play it"}</Link></p></details>}
          {p.n > 1 && <p className="mt-4"><Link href={`/wave/${p.n - 1}`} className="text-info hover:underline">The wave of {day(new Date(Date.parse(p.day) - 86_400_000).toISOString())}</Link></p>}
        </div>
        <div>
          <h2 className="font-serif text-[20px] text-bright">What a gate costs</h2>
          <table className="mt-2 w-full"><tbody>{PRICES.map(([op, price]) => <tr key={op} className="border-b border-rim/50"><th scope="row" className="py-1.5 pr-4 text-left font-mono text-[13px] font-normal text-bright [font-variant-ligatures:none]">{op}</th><td className="py-1.5">{price}</td></tr>)}</tbody></table>
        </div>
      </section>
    </>
  );
}
