"use client";
/**
 * components/fab/CaseLab.tsx — one case of /fab: wafers, what they went through, and a list of suspects. Press a machine in the log to mark every wafer that met it. The verdict comes
 * from /api/fab/case. Tries, and what's been solved, stay in this browser.
 */
import { useEffect, useMemo, useState } from "react";
import WaferDisc, { lamps } from "@/components/fab/WaferDisc";
import { SIDE, SPOTS, TRIES, type OpenCase, type Wafer } from "@/lib/fab/case";

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
interface Saved { wrong: { option: string; say: string }[]; done?: { why: string; xp: number; shown?: boolean } }
export const keyOf = (id: string) => `fab-case:${id}`;
const load = (id: string): Saved => { try { return JSON.parse(localStorage.getItem(keyOf(id)) ?? "null") ?? { wrong: [] }; } catch { return { wrong: [] }; } };
/** The machine in a log entry, without the time. */
const machine = (s: string) => s.split(", ")[0];

const WaferMap = ({ w }: { w: Wafer }) => {
  const [shiny, setShiny] = useState(true), dies = useMemo(() => SPOTS.map((p, i) => ({ x: p.x, y: p.y, state: w.map[i] === "1" ? 1 : 0 }) as const), [w]);
  const bad = SPOTS.filter((_, i) => w.map[i] === "1"), s = SIDE - 1.6;
  const flat = <svg viewBox="-102 -102 204 204" role="img" aria-label={`${w.id}: ${bad.length} of ${SPOTS.length} chips are broken`} className="block w-full"><circle r={100} fill="#10181d" stroke="#33424a" strokeWidth={1.5} /><path d={SPOTS.map((p, i) => (w.map[i] === "1" ? "" : `M${p.x - s / 2} ${-p.y - s / 2}h${s}v${s}h${-s}z`)).join("")} fill="#1c6b47" /><path d={bad.map((p) => `M${p.x - s / 2} ${-p.y - s / 2}h${s}v${s}h${-s}z`).join("")} fill="#e5484d" /></svg>;
  return <div className="relative">{flat}{shiny && <WaferDisc dies={dies} side={SIDE} small onFail={() => setShiny(false)} className="absolute left-[-1%] top-[-1%] h-[102%] w-[102%]" />}</div>;
};

export default function CaseLab({ c }: { c: OpenCase }) {
  const [saved, setSaved] = useState<Saved>({ wrong: [] }), [ready, setReady] = useState(false), [pick, setPick] = useState<string | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), [mark, setMark] = useState<string | null>(null);
  useEffect(() => { setSaved(load(c.id)); setReady(true); }, [c.id]);
  useEffect(() => { if (ready) try { localStorage.setItem(keyOf(c.id), JSON.stringify(saved)); } catch { /* storage is off: the case still works */ } }, [ready, saved, c.id]);
  const left = TRIES - saved.wrong.length, over = !saved.done && left <= 0, met = useMemo(() => new Set(mark ? c.wafers.filter((w) => w.did.some((d) => machine(d) === mark)).map((w) => w.id) : []), [c, mark]), plain = c.columns.length === 1 && c.columns[0] === "Place in the box";
  const send = async (body: object) => { setBusy(true); setError(null); const r = await fetch("/api/fab/case", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: c.id, ...body }) }).then(async (x) => ({ ok: x.ok, d: await x.json() })).catch(() => null); setBusy(false); if (!r?.ok) { setError(r?.d?.error ?? "The server didn't answer. Try again in a moment."); return null; } return r.d; };
  const accuse = async () => { if (!pick) return; const d = await send({ option: pick }); if (!d) return; if (d.right) setSaved({ ...saved, done: { why: d.why, xp: d.xp } }); else { setSaved({ ...saved, wrong: [...saved.wrong, { option: pick, say: d.say }] }); setPick(null); } };
  const reveal = async () => { const d = await send({ show: true }); if (d) { setPick(d.answer); setSaved({ ...saved, done: { why: d.why, xp: 0, shown: true } }); } };
  return (
    <div className="grid gap-x-12 gap-y-10 xl:grid-cols-[minmax(0,8fr)_minmax(0,4fr)]">
      <section aria-label="The wafers" className="min-w-0">
        <ul onPointerMove={(e) => { if (e.pointerType !== "mouse") return; const r = e.currentTarget.getBoundingClientRect(); lamps.at = [((e.clientX - r.left) / r.width - 0.5) * 3, (0.5 - (e.clientY - r.top) / r.height) * 3]; lamps.all.forEach((f) => f()); }} className="grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-3 md:grid-cols-4">
          {c.wafers.map((w) => { const on = met.has(w.id); return (
            <li key={w.id} className={`rounded-xl p-2 transition-colors ${on ? "bg-info/15 ring-2 ring-info" : ""}`}>
              <WaferMap w={w} />
              <p className="mt-2 font-mono text-small text-bright">{w.id}</p>
              {!plain && <ul className="mt-1 space-y-0.5">{w.did.map((d, i) => { const m = machine(d); return <li key={i}><button type="button" title={c.columns[i]} aria-pressed={mark === m} aria-label={`${c.columns[i]}: ${d}. Mark every wafer that met ${m}`} onClick={() => setMark(mark === m ? null : m)} className={`rounded text-left text-small transition-colors hover:text-bright ${mark === m ? "text-info" : "text-ghost"} ${FOCUS}`}>{d}</button></li>; })}</ul>}
            </li>); })}
        </ul>
      </section>
      <section aria-labelledby="ask" className="min-w-0">
        <div className="space-y-8 xl:sticky xl:top-24">
          {!plain && <p className="text-small text-pretty text-ghost">{mark ? <>Marked: every wafer that met <span className="text-info">{mark}</span>.</> : "Under each wafer is its log: "}{!mark && c.columns.map((x) => x.toLowerCase()).join(", ")}{!mark && ". Press a machine to mark every wafer that met it."}</p>}
          {c.notes.length > 0 && <div><h2 className="text-body font-semibold text-bright">Notes</h2><ul className="mt-3 space-y-2 text-body text-pretty text-pale">{c.notes.map((x) => <li key={x}>{x}</li>)}</ul></div>}
          <div>
            <h2 id="ask" className="text-lead font-semibold text-bright">{c.question}</h2>
            <fieldset disabled={busy || !!saved.done || over} className="mt-4 space-y-1"><legend className="sr-only">{c.question}</legend>
              {c.options.map((o) => { const no = saved.wrong.find((w) => w.option === o); return <label key={o} className={`flex items-baseline gap-3 rounded-md px-2 py-1.5 text-body transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-phosphor ${no ? "text-ghost line-through decoration-ghost" : pick === o ? "bg-bright/5 text-bright" : "text-pale hover:text-bright"}`}><input type="radio" value={o} name="suspect" checked={pick === o} disabled={!!no} onChange={() => setPick(o)} className="accent-[rgb(var(--bf-phosphor))] outline-none" />{o}</label>; })}
            </fieldset>
            {!saved.done && !over && <div className="mt-4 flex flex-wrap items-center gap-4"><button type="button" disabled={!pick || busy} onClick={accuse} className={`rounded-md bg-phosphor px-4 py-2 text-body font-semibold text-void transition-colors hover:bg-phosphor-glow disabled:opacity-40 ${FOCUS}`}>{busy ? "Checking…" : "That's it"}</button><p className="text-small text-ghost">{left} of {TRIES} tries left</p></div>}
          </div>
          <div aria-live="polite" className="space-y-4">
            {error && <p role="alert" className="text-body text-danger">{error}</p>}
            {!saved.done && saved.wrong.map((w) => <p key={w.option} className="text-body text-pretty text-warn"><span className="font-semibold">Not {w.option}.</span> {w.say}</p>)}
            {over && <button type="button" onClick={reveal} disabled={busy} className={`text-body text-pale underline decoration-rim underline-offset-4 hover:text-bright ${FOCUS}`}>Show me what it was</button>}
            {saved.done && <div className="rounded-xl border border-phosphor/40 p-5"><h2 className="text-lead font-semibold text-bright">{saved.done.shown ? "What it was" : "Solved"}</h2><p className="mt-2 text-body text-pretty text-pale">{saved.done.why}</p>{saved.done.xp > 0 && <p className="mt-3 text-small text-phosphor">+{saved.done.xp} XP</p>}</div>}
          </div>
        </div>
      </section>
    </div>
  );
}
