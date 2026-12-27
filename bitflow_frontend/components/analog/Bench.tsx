"use client";
/**
 * components/analog/Bench.tsx — a circuit of /analog to work on: the silicon, where transistors are pulled into shape (Silicon.tsx), the scope beside it (Scope.tsx), and below them the
 * drawing, the numbers of the chosen transistor and all sizes as sliders. The simulator runs in this page (hooks/useSpice.ts); a checked answer is worked out again by the same one on our server.
 */
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import Drawing from "@/components/analog/Drawing";
import Scope from "@/components/analog/Scope";
import { unitOf } from "@/components/analog/unit";
import { BUTTON, FOCUS } from "@/components/fab/canvas";
import { useSpice } from "@/hooks/useSpice";
import { SHEET, STRIPE, circuitById, met, sizesOf, startOf, type Fet, type Knob, type Sizes } from "@/lib/analog/circuits";
import { STAGE } from "@/lib/fab/draw";

const Silicon = dynamic(() => import("@/components/analog/Silicon"), { ssr: false });
const FIRST: Record<string, string> = { mirror: "M2", clock: "N3", amplifier: "M2", converter: "N1", comparator: "M1", reference: "R2" }, WIDE = (r: number) => (r > 1.5 ? [0.045, 0.09, 0.575, 0.9] : [0.1, 0.1, 0.9, 0.88]) as [number, number, number, number];
const store = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* it just isn't kept */ } } };
const NAME: Record<string, string> = { N: "the lower transistors", P: "the upper transistors" }, nameOf = (k: Knob) => `${k.what === "w" ? "Width" : k.what === "l" ? "Length" : k.what === "r" ? "Resistance" : "Bias current"}${k.what === "i" ? "" : ` of ${k.of.length === 2 && k.of[0].length === 1 ? "all ten" : k.of.map((o) => NAME[o] ?? o).join(", ").replace(/, (?=[^,]*$)/, " and ")}`}`;

export default function Bench({ id, signedIn, done, xp }: { id: string; signedIn: boolean; done: boolean; xp: number }) {
  const circuit = circuitById(id)!, first = useMemo(() => startOf(circuit), [circuit]), [sizes, setSizes] = useState<Sizes>(first), [picked, setPicked] = useState(FIRST[id]), [open, setOpen] = useState(false), [flat, setFlat] = useState(false), [ready, setReady] = useState(false), [hints, setHints] = useState(0);
  const [verdict, setVerdict] = useState<{ right: boolean; say: string; xp: number } | null>(null), [checking, setChecking] = useState(false), [solvedOnce, setSolvedOnce] = useState(done), touched = useRef(false);
  useEffect(() => { try { const kept = sizesOf(circuit, JSON.parse(store.get(`bf-analog-${id}`) ?? "null")); if (kept) setSizes(kept); } catch { /* start afresh */ } }, [circuit, id]);
  const ask = useMemo(() => ({ circuit: id, sizes }), [id, sizes]), { solved, failed } = useSpice(ask), result = solved?.ask.circuit === id ? solved.result : null, all = !!result && circuit.goals.every((g) => met(g, result.values[g.key])), fet = result?.fets[picked];
  const size = (k: string, v: number) => { if (!touched.current) { touched.current = true; navigator.sendBeacon?.("/api/core/event?name=analog-sized"); } setVerdict(null); setSizes((s) => { const n = { ...s, [k]: v }; store.set(`bf-analog-${id}`, JSON.stringify(n)); return n; }); };
  const again = () => { setSizes(first); store.set(`bf-analog-${id}`, "null"); setVerdict(null); };
  const check = async () => { setChecking(true); try { const r = await fetch("/api/analog/check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, sizes }) }), d = await r.json(); if (!r.ok) setVerdict({ right: false, say: d.error ?? "That didn't work. Please try again.", xp: 0 }); else { setVerdict(d); if (d.right) setSolvedOnce(true); } } catch { setVerdict({ right: false, say: "We couldn't reach the server. Your sizes are kept here, so just try again.", xp: 0 }); } finally { setChecking(false); } };
  return (
    <div>
      <div className="relative overflow-hidden rounded-2xl" style={{ background: STAGE }}>
        {!flat && <Silicon circuit={circuit} sizes={sizes} result={result} picked={picked} onPick={setPicked} onSize={size} open={open} region={WIDE} onReady={() => setReady(true)} onFail={() => setFlat(true)} className={`relative aspect-square w-full transition-opacity duration-700 sm:aspect-[4/3] lg:aspect-[2/1] ${ready ? "opacity-100" : "opacity-0"}`} />}
        <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 z-[5] hidden w-[46%] bg-[linear-gradient(270deg,rgba(7,11,14,.98)_0%,rgba(7,11,14,.94)_74%,rgba(7,11,14,0)_100%)] lg:block" />
        <div className={`z-10 p-5 sm:p-7 ${flat ? "" : "lg:absolute lg:inset-y-0 lg:right-0 lg:flex lg:w-[39%] lg:flex-col lg:justify-center"}`}><Scope circuit={circuit} result={result} /></div>
        {!flat && <p className={`pointer-events-none px-5 pb-5 text-small text-[#8b98ab] sm:px-7 lg:absolute lg:bottom-5 lg:left-7 lg:z-10 lg:p-0`}>Pull at a handle, or pick another transistor. Drag the chip to turn it.</p>}
      </div>
      {failed && <p role="alert" className="mt-4 text-body text-danger">{failed} Please load the page again.</p>}

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {signedIn ? <button type="button" disabled={checking || !result} onClick={check} className={`rounded-md px-4 py-1.5 text-body font-semibold transition-colors disabled:opacity-50 ${all ? "bg-phosphor text-void hover:bg-phosphor-glow" : "bg-shaft text-bright ring-1 ring-rim hover:ring-ghost"} ${FOCUS}`}>{checking ? "Checking…" : "Check my answer"}</button> : <span className="mr-2 text-small text-pale">{all ? "Every goal is met. " : ""}<Link href={`/login?next=${encodeURIComponent(`/analog/${id}`)}`} className={`underline decoration-rim underline-offset-4 hover:text-bright hover:decoration-phosphor ${FOCUS}`}>Sign in</Link> to have your answer checked.</span>}
        {!flat && picked[0] !== "R" && <button type="button" className={BUTTON} aria-pressed={open} onClick={() => setOpen(!open)}>Cut {picked} open</button>}
        <button type="button" className={BUTTON} onClick={again}>Start over</button>
        {hints < circuit.hints.length && <button type="button" className={BUTTON} onClick={() => setHints(hints + 1)}>{hints ? "Another hint" : "A hint"}</button>}
        <p className="ml-auto text-small tabular-nums text-ghost">{solvedOnce ? <span className="text-phosphor">Solved</span> : `${xp} XP`}{result && <span className="ml-4">{result.values.area.toFixed(1)} µm² of {id === "reference" ? "silicon" : "transistors"}</span>}</p>
      </div>
      {verdict && <div role="status" className={`mt-4 max-w-[72ch] rounded-xl border px-5 py-4 ${verdict.right ? "border-phosphor/50 bg-phosphor/5" : "border-rim bg-shaft"}`}><p className="text-body font-semibold text-bright">{verdict.right ? "That's it" : "Not yet"}</p><p className="mt-1 text-body text-pretty text-pale">{verdict.say}</p>{verdict.xp > 0 && <p className="mt-1.5 text-body font-semibold text-phosphor">+{verdict.xp} XP</p>}</div>}
      {hints > 0 && <ul className="mt-5 max-w-[72ch] space-y-2 text-body text-pretty text-pale">{circuit.hints.slice(0, hints).map((h) => <li key={h}>{h}</li>)}</ul>}

      <div className="mt-14 grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section aria-labelledby="drawing"><h2 id="drawing" className="mb-5 text-lead font-semibold text-bright">The same circuit, drawn</h2><Drawing circuit={circuit} result={result} picked={picked} onPick={setPicked} /></section>
        <div className="space-y-11">
          <section aria-labelledby="sizes"><h2 id="sizes" className="mb-5 text-lead font-semibold text-bright">All sizes</h2>
            <div className="space-y-4">{circuit.knobs.map((k) => { const at = Math.round((1000 * Math.log(sizes[k.key] / k.lo)) / Math.log(k.hi / k.lo)); return (
              <label key={k.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4"><span className="text-body text-pale">{nameOf(k)}</span><span className="text-body font-semibold tabular-nums text-bright">{sizes[k.key].toFixed(2)} <span className="text-small font-normal text-ghost">{unitOf(k)}</span></span><input type="range" min={0} max={1000} value={at} aria-valuetext={`${sizes[k.key]} ${unitOf(k)}`} onChange={(e) => size(k.key, Math.round(k.lo * (k.hi / k.lo) ** (Number(e.target.value) / 1000) * 100) / 100)} className={`col-span-2 mt-1.5 w-full accent-phosphor ${FOCUS}`} /></label>); })}</div></section>
          {!result?.swing && <section aria-labelledby="fet"><h2 id="fet" className="mb-3 text-lead font-semibold text-bright">What {picked} is doing</h2>{picked[0] === "R" ? <p className="max-w-[58ch] text-body text-pretty text-pale">{ofPoly(sizes[picked.toLowerCase()])}</p> : fet ? <Doing f={fet} /> : <p className="text-body text-ghost">…</p>}</section>}
        </div>
      </div>
    </div>
  );
}

/** What a resistor of so many kΩ is on a chip. */
const ofPoly = (k: number) => `It's ${Math.round((k * 1e3 * STRIPE) / SHEET)} µm of poly, ${STRIPE} µm wide, folded so that it fits. Each square of it has ${Math.round(SHEET)} Ω. Heat raises that a little too, by about 5% for 100 °C, and the simulator counts that in.`;
const amps = (a: number) => (a >= 1e-6 ? `${(a * 1e6).toFixed(2)} µA` : `${(a * 1e9).toFixed(1)} nA`), ohms = (o: number) => (o >= 1e6 ? `${(o / 1e6).toFixed(2)} MΩ` : `${(o / 1e3).toFixed(0)} kΩ`);
/** A transistor's numbers, and the sentence an engineer would say about them. */
function Doing({ f }: { f: Fet }) {
  const spare = f.vds - f.vdsat, on = f.vgs - f.vth;
  return (
    <>
      <p className="max-w-[58ch] text-body text-pretty text-pale">{spare < 0 ? `It's squeezed: it needs ${f.vdsat.toFixed(2)} V to hold its current, and gets only ${f.vds.toFixed(2)} V.` : `It holds its current. It needs ${f.vdsat.toFixed(2)} V for that and gets ${f.vds.toFixed(2)} V.`} {on < 0.03 ? "Its gate is hardly open, which is slow, but gets the most out of each µA." : on > 0.35 ? "Its gate is wide open, which is quick, but costs voltage." : ""}</p>
      <dl className="mt-4 grid max-w-[560px] grid-cols-2 gap-x-10 text-body tabular-nums">{([["Current", amps(f.id)], ["Gate above threshold", `${(on * 1000).toFixed(0)} mV`], ["Transconductance gm", `${(f.gm * 1e6).toFixed(0)} µS`], ["gm / I", `${(f.gm / f.id).toFixed(1)} per V`], ["Output resistance", ohms(1 / f.gds)], ["Gain on its own", `${(f.gm / f.gds).toFixed(0)}×`]] as const).map(([a, b]) => <div key={a} className="flex items-baseline justify-between gap-3 border-b border-rim/50 py-2"><dt className="text-small text-ghost">{a}</dt><dd className="text-bright">{b}</dd></div>)}</dl>
    </>
  );
}
