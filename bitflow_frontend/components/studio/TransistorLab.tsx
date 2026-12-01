"use client";
/**
 * components/studio/TransistorLab.tsx — size the transistors of an inverter, NAND or NOR and watch what changes: its
 * voltage transfer curve, its output switching a load, and the numbers (threshold, noise margins, delays, energy, area).
 * Simulated in the browser by lib/analog. In a challenge (lib/studio/transistor-challenges.ts) the gate and load are
 * fixed, the targets are shown live, and Check sends the widths to the server, which grades again and awards XP.
 * `compact` drops the challenges, for the Academy chapter that embeds it.
 */
import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { GATE_NAMES, type GateKind } from "@/lib/analog/gates";
import { measure, transfer, transient } from "@/lib/analog/solve";
import {
  EDGE_PS, L, TECH, TRANSISTOR_CHALLENGES, W_MAX, W_MIN, gradeMeasured, gradeTransistor, loadFf, sizesOf, transistorChallengeById,
  type TransistorChallenge, type TransistorGrade, type Widths,
} from "@/lib/studio/transistor-challenges";
import { useCelebrate } from "@/components/pixel/CelebrationProvider";

const ON = "#00e87a", BUS = "#5aa9e6", WARN = "#ffb547", LINE = "#6b6f85", INK = "#c8cad6";
const chip = (on: boolean) => `rounded border px-2 py-0.5 font-mono text-[11px] ${on ? "border-phosphor/50 bg-phosphor/10 text-phosphor" : "border-rim text-ghost hover:text-bright"}`;
const ps = (x: number) => (Number.isFinite(x) ? `${x.toFixed(1)} ps` : "—");

export default function TransistorLab({ solved = [], initial, compact = false }: { solved?: string[]; initial?: string; compact?: boolean }) {
  const [chId, setChId] = useState<string | null>(initial && transistorChallengeById(initial) ? initial : null);
  const ch = chId ? transistorChallengeById(chId)! : null;
  const [free, setFree] = useState<{ gate: GateKind; load: number }>({ gate: "inv", load: 20 });
  const [w, setW] = useState<Widths>(ch?.start ?? { wn: 0.42, wp: 0.42 });
  const gate = ch?.gate ?? free.gate;

  const choose = (id: string | null) => {
    setChId(id);
    const c = id ? transistorChallengeById(id) : null;
    if (c) setW(c.start);
    try { const u = new URL(location.href); if (id) u.searchParams.set("c", id); else u.searchParams.delete("c"); history.replaceState(null, "", u); } catch { /* no URL to keep */ }
  };

  // the simulation, a beat behind the sliders so dragging stays smooth
  const dw = useDeferredValue(w), dg = useDeferredValue(gate), dfree = useDeferredValue(free.load);
  const sim = useMemo(() => {
    const z = sizesOf(dw);
    const load = ch ? loadFf(ch, z) : dfree;
    return { load, m: measure(dg, z, TECH, load, EDGE_PS), vtc: transfer(dg, z, TECH, 91), wave: transient(dg, z, TECH, load, EDGE_PS, undefined, 600) };
  }, [dw, dg, dfree, ch]);
  const grade = ch ? gradeMeasured(ch, dw, sim.m) : null;
  const m = sim.m;

  return (
    <div className="space-y-4">
      {!compact && <ChallengePicker current={chId} solved={solved} onChoose={choose} />}
      {ch && <ChallengeBar key={ch.id} ch={ch} widths={w} grade={grade} solved={solved.includes(ch.id)} onLoad={setW} />}

      <div className="rounded-xl border border-rim/70 bg-pit/60 p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {(["inv", "nand2", "nor2"] as GateKind[]).map((g) => (
            <button key={g} type="button" disabled={!!ch} aria-pressed={gate === g} onClick={() => setFree((f) => ({ ...f, gate: g }))}
                    className={`${chip(gate === g)} disabled:cursor-not-allowed ${ch && gate !== g ? "opacity-40" : ""}`}>{GATE_NAMES[g]}</button>
          ))}
          <span className="ml-auto font-mono text-[11px] text-dim">{TECH.name} · VDD {TECH.vdd} V · L = {L} µm · input edges {EDGE_PS} ps</span>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Slider label="NMOS width" unit="µm" value={w.wn} min={W_MIN} max={3} step={0.01} onChange={(wn) => setW((x) => ({ ...x, wn }))} />
          <Slider label="PMOS width" unit="µm" value={w.wp} min={W_MIN} max={W_MAX} step={0.01} onChange={(wp) => setW((x) => ({ ...x, wp }))} />
          {ch ? (
            <div className="font-mono text-[12px] text-ghost">Load<div className="mt-1 text-pale">{ch.load === "fo4" ? `4 copies of itself = ${sim.load.toFixed(1)} fF` : `${ch.load} fF`}</div></div>
          ) : (
            <Slider label="Load" unit="fF" value={free.load} min={1} max={100} step={1} onChange={(load) => setFree((f) => ({ ...f, load }))} />
          )}
        </div>
        <p className="font-mono text-[11px] text-dim">P/N width ratio {(w.wp / w.wn).toFixed(2)} · electrons are {(TECH.kn / TECH.kp).toFixed(1)}× as mobile as holes, so {(TECH.kn / TECH.kp).toFixed(1)} balances the two</p>

        <div className="grid gap-4 md:grid-cols-2">
          <TransferPlot vin={sim.vtc.vin} vout={sim.vtc.vout} vm={m.vm} vil={m.vil} vih={m.vih} />
          <WavePlot t={sim.wave.t} vin={sim.wave.vin} vout={sim.wave.vout} />
        </div>

        <dl className="grid grid-cols-2 gap-2 font-mono text-[12px] sm:grid-cols-4">
          {([
            ["Switching threshold", `${m.vm.toFixed(3)} V`], ["Noise margins (low / high)", `${m.nml.toFixed(2)} / ${m.nmh.toFixed(2)} V`],
            ["Falling delay", ps(m.tpHL)], ["Rising delay", ps(m.tpLH)],
            ["Fall / rise time", `${ps(m.tFall)} / ${ps(m.tRise)}`], ["Energy per cycle", `${m.energyFj.toFixed(1)} fJ`],
            ["Transistor area", `${m.areaUm2.toFixed(3)} µm²`], ["Input capacitance", `${m.cinFf.toFixed(2)} fF`],
          ] as const).map(([k, v]) => (
            <div key={k} className="rounded border border-rim/40 px-2 py-1"><dt className="text-[11px] text-dim">{k}</dt><dd className="tabular-nums text-pale">{v}</dd></div>
          ))}
        </dl>
        <p className="text-[12px] text-dim">
          A square-law model: real 130 nm transistors are slower and leak, so trust the trends more than the picoseconds.
          {!compact && <> The same physics is explained in the <Link href="/academy/cmos-transistors" className="text-info hover:underline">CMOS at transistor level</Link> chapter.</>}
        </p>
      </div>
    </div>
  );
}

function Slider({ label, unit, value, min, max, step, onChange }: { label: string; unit: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v / step) * step));
  return (
    <label className="block font-mono text-[12px] text-ghost">
      <span className="flex items-baseline justify-between gap-2">{label}
        <input type="number" value={value} min={min} max={max} step={step} aria-label={`${label} in ${unit}`}
               onChange={(e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) onChange(+clamp(v).toFixed(2)); }}
               className="w-20 rounded border border-rim/60 bg-void px-1.5 py-0.5 text-right text-bright tabular-nums" />
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} className="mt-1 block w-full accent-[#00e87a]" aria-label={label} />
      <span className="text-[10px] text-dim">{unit}</span>
    </label>
  );
}

function TransferPlot({ vin, vout, vm, vil, vih }: { vin: number[]; vout: number[]; vm: number; vil: number; vih: number }) {
  const V = TECH.vdd, X = (v: number) => 34 + (v / V) * 250, Y = (v: number) => 196 - (v / V) * 180;
  return (
    <figure className="space-y-1">
      <svg viewBox="0 0 300 226" className="h-auto w-full" role="img" aria-label={`Transfer curve: switches at ${vm.toFixed(2)} volts`}>
        <rect x={X(vil)} y={Y(V)} width={Math.max(0, X(vih) - X(vil))} height={Y(0) - Y(V)} fill={WARN} opacity={0.08} />
        <line x1={X(0)} y1={Y(0)} x2={X(V)} y2={Y(0)} stroke={LINE} /><line x1={X(0)} y1={Y(0)} x2={X(0)} y2={Y(V)} stroke={LINE} />
        <line x1={X(0)} y1={Y(0)} x2={X(V)} y2={Y(V)} stroke={LINE} strokeDasharray="3 4" />
        {[0, 0.6, 1.2, 1.8].map((v) => <g key={v}><text x={X(v)} y={Y(0) + 12} textAnchor="middle" fontSize={9} fill={INK}>{v}</text><text x={X(0) - 5} y={Y(v) + 3} textAnchor="end" fontSize={9} fill={INK}>{v}</text></g>)}
        <text x={X(V / 2)} y={222} textAnchor="middle" fontSize={9} fill={INK}>input (V)</text>
        <polyline points={vin.map((x, i) => `${X(x)},${Y(vout[i])}`).join(" ")} fill="none" stroke={BUS} strokeWidth={2} />
        <circle cx={X(vm)} cy={Y(vm)} r={4.5} fill={ON} stroke="#111218" />
        <text x={X(vm) + 7} y={Y(vm) - 6} fontSize={9} fill={ON}>VM {vm.toFixed(2)} V</text>
      </svg>
      <figcaption className="font-mono text-[11px] text-dim">Output against input. The shaded band is where the gain is steeper than −1: inputs there don&apos;t count as a clean 0 or 1.</figcaption>
    </figure>
  );
}

function WavePlot({ t, vin, vout }: { t: number[]; vin: number[]; vout: number[] }) {
  const V = TECH.vdd, T = t[t.length - 1] || 1, X = (x: number) => 30 + (x / T) * 262, Y = (v: number) => 196 - (v / V) * 180;
  return (
    <figure className="space-y-1">
      <svg viewBox="0 0 300 226" className="h-auto w-full" role="img" aria-label="The output switching when the input rises and falls">
        <line x1={X(0)} y1={Y(0)} x2={X(T)} y2={Y(0)} stroke={LINE} /><line x1={X(0)} y1={Y(V / 2)} x2={X(T)} y2={Y(V / 2)} stroke={LINE} strokeDasharray="2 4" />
        <polyline points={t.map((x, i) => `${X(x)},${Y(vin[i])}`).join(" ")} fill="none" stroke={LINE} strokeWidth={1.5} />
        <polyline points={t.map((x, i) => `${X(x)},${Y(vout[i])}`).join(" ")} fill="none" stroke={ON} strokeWidth={2} />
        <text x={X(0)} y={Y(V) - 4} fontSize={9} fill={INK}>input (grey) and output (green)</text>
        <text x={X(T)} y={222} textAnchor="end" fontSize={9} fill={INK}>{T.toFixed(0)} ps</text>
        <text x={X(0)} y={222} fontSize={9} fill={INK}>0</text>
      </svg>
      <figcaption className="font-mono text-[11px] text-dim">The input rises, then falls. Delay is measured where each edge crosses the dotted half-supply line.</figcaption>
    </figure>
  );
}

function ChallengePicker({ current, solved, onChoose }: { current: string | null; solved: string[]; onChoose: (id: string | null) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Mode">
      <button type="button" className={chip(current === null)} aria-pressed={current === null} onClick={() => onChoose(null)}>Free lab</button>
      {TRANSISTOR_CHALLENGES.map((c) => (
        <button key={c.id} type="button" className={chip(current === c.id)} aria-pressed={current === c.id} onClick={() => onChoose(c.id)}>
          {solved.includes(c.id) ? "✓ " : ""}{c.title}
        </button>
      ))}
    </div>
  );
}

function ChallengeBar({ ch, widths, grade, solved, onLoad }: { ch: TransistorChallenge; widths: Widths; grade: TransistorGrade | null; solved: boolean; onLoad: (w: Widths) => void }) {
  const [hint, setHint] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [done, setDone] = useState(solved);
  const celebrate = useCelebrate();
  const check = async () => {
    setNote(null);
    if (!gradeTransistor(ch, widths).ok) { setNote("Not yet: see the targets above."); return; }
    setBusy(true);
    try {
      const res = await fetch(`/api/studio/transistors/${ch.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ widths }) });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) setNote("signin");
      else if (!res.ok) setNote(data.error ?? `The server couldn't check it (${res.status}).`);
      else if (!data.grade?.ok) setNote("The server's check didn't pass. Nudge the widths and try again.");
      else {
        setDone(true);
        if (data.xpAwarded) celebrate({ kind: "win" }, { kind: "xp", xp: data.xpAwarded });
        setNote(data.xpAwarded ? `Passed. +${data.xpAwarded} XP` : "Passed. You had already solved this one, so no more XP.");
      }
    } catch {
      setNote("Couldn't reach the server, so no XP this time.");
    } finally {
      setBusy(false);
    }
  };
  const loadSaved = async () => {
    const data = await fetch(`/api/progress/lessons?kind=challenge&slug=${ch.id}`).then((r) => r.json()).catch(() => ({}));
    try { if (data.draft) onLoad(JSON.parse(data.draft)); } catch { /* nothing usable saved */ }
  };
  return (
    <div className="space-y-3 rounded-xl border border-phosphor/30 bg-phosphor/5 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-[15px] font-semibold text-bright">{ch.title}</h2>
        <span className="font-mono text-[11px] text-dim">{ch.level} · {ch.xp} XP{done ? " · ✓ solved" : ""}</span>
      </div>
      <p className="max-w-3xl text-[13px] text-pale">{ch.statement}</p>
      {grade && (
        <ul className="space-y-0.5 font-mono text-[12px]" aria-live="polite">
          {grade.targets.map((t) => (
            <li key={t.label} className="flex flex-wrap gap-x-2">
              <span className={t.pass ? "text-phosphor" : "text-warn"} aria-hidden>{t.pass ? "[ok]" : "[  ]"}</span>
              <span className="text-pale">{t.label}:</span><span className="tabular-nums text-bright">{t.value}</span><span className="text-dim">target {t.goal}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
        <button onClick={check} disabled={busy} className="rounded border border-phosphor/50 bg-phosphor/20 px-3 py-1 text-phosphor hover:text-bright disabled:opacity-50">{busy ? "Checking…" : "Check my sizes"}</button>
        <button onClick={() => setHint((h) => !h)} className="rounded border border-rim/60 px-2 py-1 text-ghost hover:text-bright">{hint ? "Hide hint" : "Hint"}</button>
        <button onClick={() => onLoad(ch.start)} className="rounded border border-rim/60 px-2 py-1 text-ghost hover:text-bright">Start over</button>
        {done && <button onClick={loadSaved} className="rounded border border-rim/60 px-2 py-1 text-ghost hover:text-bright">Load my solution</button>}
      </div>
      {hint && <p className="text-[12px] text-ghost">{ch.hint}</p>}
      {note === "signin" ? <p role="status" className="font-mono text-[12px] text-warn">It passes. <Link href="/login" className="underline">Sign in</Link> to earn the XP.</p>
        : note && <p role="status" className="font-mono text-[12px] text-pale">{note}</p>}
    </div>
  );
}
