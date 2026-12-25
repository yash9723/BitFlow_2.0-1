"use client";
/**
 * components/bugs/DivideTable.tsx — /famous-bugs/pentium-division: type a division and watch its remainder go through the table, step by step,
 * until it lands in a cell that holds nothing (lib/bugs/srt.ts). It all runs in the browser. On the left the whole table; on the right the one
 * column this divisor uses, with the remainder's row in every step.
 */
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { ROWS, RUNS, columnOf, down, edge } from "@/lib/bugs/draw";
import { KNOWN, divide, reach, whole, type Digit, type Division } from "@/lib/bugs/srt";

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
const BUTTON = `rounded-md border border-rim px-3 py-1.5 text-small text-pale transition-colors hover:border-ghost hover:text-bright ${FOCUS}`;
const FILL: Record<string, string> = { "2": "rgb(var(--bf-phosphor) / 0.62)", "1": "rgb(var(--bf-phosphor) / 0.26)", "0": "transparent", "-1": "rgb(var(--bf-info) / 0.26)", "-2": "rgb(var(--bf-info) / 0.58)" };
const signed = (q: Digit) => (q > 0 ? `+${q}` : q < 0 ? `−${-q}` : "0");
const row = (P: number) => String(P / 8).replace("-", "−");
const COL = 16, HIGH = 420, STEP = 17, LEFT = 34;            // the table's column, both drawings' height, one step's width, room for the scale

/** Digits, with everything from the first wrong one marked. */
function Digits({ text, against }: { text: string; against: string }) {
  let k = 0; while (k < text.length && text[k] === against[k]) k++;
  return <span className="font-mono text-body tracking-tight text-bright sm:text-lead">{text.slice(0, k)}<span className="text-danger">{text.slice(k)}</span></span>;
}

export default function DivideTable() {
  const [a, setA] = useState(String(KNOWN[0].a)), [b, setB] = useState(String(KNOWN[0].b)), [sum, setSum] = useState<Division>(() => divide(KNOWN[0].a, KNOWN[0].b));
  const [at, setAt] = useState(sum.hole), [running, setRunning] = useState(false), [error, setError] = useState<string | null>(null);
  const id = useId(), timer = useRef<ReturnType<typeof setInterval>>();
  useEffect(() => () => clearInterval(timer.current), []);

  const go = (x: bigint, y: bigint) => {
    const d = divide(x, y), end = d.hole >= 0 ? d.hole : d.steps.length - 1;
    setError(null); setSum(d); clearInterval(timer.current);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setAt(end); return; }
    let k = 0; setAt(0); setRunning(true);
    timer.current = setInterval(() => { setAt(++k); if (k >= end) { clearInterval(timer.current); setRunning(false); } }, end > 20 ? 50 : 90);
  };
  const submit = (e: FormEvent) => { e.preventDefault(); const x = whole(a), y = whole(b); if (typeof x === "string") setError(`The first number: ${x}`); else if (typeof y === "string") setError(`The second number: ${y}`); else go(x, y); };
  const pick = (x: bigint, y: bigint) => { setA(String(x)); setB(String(y)); go(x, y); };
  const roll = () => { const n = () => BigInt(1 + Math.floor(Math.random() * 9_999_999)); pick(n(), n()); };
  const jump = (k: number) => { clearInterval(timer.current); setRunning(false); setAt(Math.max(0, Math.min(sum.steps.length - 1, k))); };

  const wrong = sum.says !== sum.right, bands = useMemo(() => columnOf(sum.D), [sum.D]), here = sum.steps[at], hit = at === sum.hole, past = sum.hole >= 0 && at > sum.hole, wide = LEFT + STEP * sum.steps.length + 6;
  const x = (k: number) => LEFT + STEP * k + STEP / 2, y = (P: number) => (down(P) - 0.5 / ROWS) * HIGH, limit = (sign: 1 | -1) => down((sign * 64 * (Number(sum.b) / 2 ** Math.floor(Math.log2(Number(sum.b))))) / 3) * HIGH;
  const said = hit ? `Step ${at + 1}. The remainder is in row ${row(here.P)}, and the table holds 0 there. It should hold +2.`
    : past ? `Step ${at + 1}. The remainder is out of reach now, and the digits that follow can't put it right.`
    : `Step ${at + 1}. The remainder is in row ${row(here.P)}. The table says ${signed(here.q)}.`;

  return (
    <div className="rounded-xl border border-rim bg-pit/40 p-4 sm:p-7">
      <form onSubmit={submit} className="flex flex-wrap items-end gap-x-3 gap-y-3">
        {([["Divide", a, setA], ["by", b, setB]] as const).map(([name, value, set]) => (
          <label key={name} className="min-w-0 flex-1 basis-[150px] text-small text-ghost sm:max-w-[230px]">{name}
            <input value={value} onChange={(e) => set(e.target.value)} inputMode="numeric" autoComplete="off" aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined}
                   className={`mt-1 block w-full rounded-md border border-rim bg-void px-3 py-2 font-mono text-lead text-bright ${FOCUS}`} />
          </label>
        ))}
        <button type="submit" className={`rounded-md bg-phosphor px-5 py-2.5 text-body font-semibold text-void transition-opacity hover:opacity-90 ${FOCUS}`}>Divide</button>
      </form>
      {error && <p id={`${id}-error`} role="alert" className="mt-3 text-small text-danger">{error}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {KNOWN.map((k) => <button key={k.name} type="button" onClick={() => pick(k.a, k.b)} className={BUTTON}>{k.name}</button>)}
        <button type="button" onClick={roll} className={BUTTON}>Two random numbers</button>
      </div>

      <dl className="mt-6 grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-5 gap-y-1 overflow-x-auto">
        <dt className="text-small text-ghost">This chip says</dt><dd><Digits text={sum.says} against={sum.right} /></dd>
        <dt className="text-small text-ghost">It should say</dt><dd className="font-mono text-body tracking-tight text-pale sm:text-lead">{sum.right}</dd>
      </dl>

      <div className="mt-7 grid items-start gap-x-9 gap-y-8 lg:grid-cols-[auto_minmax(0,1fr)]">
        <figure>
          <figcaption className="mb-3 max-w-[296px] text-small lg:min-h-[60px] text-pretty text-ghost">The whole table. Across: 16 columns, for divisors from 1 up to 2. Down: 128 rows, for remainders from 8 to −8.</figcaption>
          <svg viewBox={`0 0 ${LEFT + 16 * COL + 6} ${HIGH}`} role="img" aria-label={`The table's 2,048 cells in five bands, from +2 at the top to −2 at the bottom. This divisor uses the column that starts at ${sum.D / 16}.`} className="block h-auto w-full max-w-[296px]">
            <g transform={`translate(${LEFT} 0)`}>
              {RUNS.map((r) => <rect key={`${r.D}:${r.from}`} x={(r.D - 16) * COL} y={down(r.to + 1) * HIGH} width={COL - 1} height={((r.to - r.from + 1) / ROWS) * HIGH} fill={FILL[r.q]} opacity={r.D === sum.D ? 1 : 0.5} />)}
              {([1, -1] as const).map((s) => <path key={s} d={edge(COL, HIGH, s)} fill="none" stroke="rgb(var(--bf-ghost))" strokeDasharray="3 3" />)}
              <rect x={(sum.D - 16) * COL - 1.5} y={0.75} width={COL + 2} height={HIGH - 1.5} fill="none" stroke="rgb(var(--bf-bright))" strokeWidth={1.5} />
              <circle cx={(sum.D - 16) * COL + COL / 2 - 0.5} cy={y(here.P)} r={5} fill={hit || past ? "rgb(var(--bf-danger))" : "rgb(var(--bf-bright))"} stroke="rgb(var(--bf-void))" strokeWidth={2} />
            </g>
            <Scale />
          </svg>
        </figure>
        <figure className="order-first min-w-0 lg:order-none">
          <figcaption className="mb-3 max-w-[60ch] text-small lg:min-h-[60px] text-pretty text-ghost">The column this divisor uses, once for every step. The dashed line is as far as a remainder can get, so the bright band has to reach it. It stops one row short.</figcaption>
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="The remainder, step by step">
            <svg viewBox={`0 0 ${wide} ${HIGH}`} width={wide} height={HIGH} role="img" aria-label={sum.hole >= 0 ? `Step ${sum.hole + 1} lands in row ${row(sum.steps[sum.hole].P)}, where the table holds 0 and should hold +2.` : "Every step lands in a cell that holds the right digit."} className="block h-auto min-w-[560px] max-w-full">
              {bands.map((r) => <rect key={r.from} x={LEFT} y={down(r.to + 1) * HIGH} width={STEP * sum.steps.length} height={((r.to - r.from + 1) / ROWS) * HIGH} fill={FILL[r.q]} opacity={0.75} />)}
              {bands.filter((r) => r.q || (r.from <= 0 && r.to >= 0)).map((r) => <text key={r.from} x={wide - 12} y={((down(r.to + 1) + down(r.from)) / 2) * HIGH + 4} textAnchor="end" className="fill-pale font-mono text-[12px]">{signed(r.q)}</text>)}
              {([1, -1] as const).map((s) => <line key={s} x1={LEFT} x2={LEFT + STEP * sum.steps.length} y1={limit(s)} y2={limit(s)} stroke="rgb(var(--bf-pale))" strokeDasharray="5 4" />)}
              <rect x={x(at) - STEP / 2} width={STEP} y={0} height={HIGH} fill="rgb(var(--bf-bright) / 0.07)" />
              <polyline fill="none" stroke="rgb(var(--bf-bright) / 0.45)" points={sum.steps.slice(0, at + 1).map((s, k) => `${x(k)},${y(s.P)}`).join(" ")} />
              {sum.steps.slice(0, at + 1).map((s, k) => { const bad = sum.hole >= 0 && k >= sum.hole; return <circle key={k} cx={x(k)} cy={y(s.P)} r={k === sum.hole ? 6 : 3.5} fill={bad ? "rgb(var(--bf-danger))" : "rgb(var(--bf-bright))"} stroke={k === sum.hole ? "rgb(var(--bf-bright))" : "none"} strokeWidth={1.5} />; })}
              <CloseUp D={sum.D} x={Math.min(wide - 336, x((sum.hole >= 0 ? sum.hole : 8) + 3))} hit={hit} from={[x(sum.hole >= 0 ? sum.hole : 0), y(gapOf(sum.D))]} />
              <Scale />
            </svg>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <button type="button" className={BUTTON} onClick={() => jump(at - 1)} disabled={at === 0} aria-label="One step back">←</button>
            <input type="range" min={1} max={sum.steps.length} value={at + 1} onChange={(e) => jump(Number(e.target.value) - 1)} aria-label="Step" aria-valuetext={said} className={`h-1 min-w-0 flex-1 accent-[rgb(var(--bf-phosphor))] ${FOCUS}`} />
            <button type="button" className={BUTTON} onClick={() => jump(at + 1)} disabled={at === sum.steps.length - 1} aria-label="One step on">→</button>
          </div>
          <p aria-live={running ? "off" : "polite"} className={`mt-3 min-h-[3rem] max-w-[62ch] text-body text-pretty ${hit ? "text-bright" : "text-pale"}`}>{said}{!running && at === sum.steps.length - 1 && !wrong && " It got this one right, as it nearly always does."}</p>
        </figure>
      </div>
    </div>
  );
}

/** The highest row a remainder can be looked up in: the one this table leaves empty. */
const gapOf = (D: number) => Math.ceil(reach(D)) - 1;
/** Three rows at the edge of the +2 band, big enough to read. */
function CloseUp({ D, x, hit, from }: { D: number; x: number; hit: boolean; from: [number, number] }) {
  const G = gapOf(D), rows: [number, string, string, string][] = [[G + 1, "0", "no remainder gets this far", "fill-ghost"], [G, "0", "and it should be +2", "fill-danger"], [G - 1, "+2", "", "fill-pale"]], h = 27, w = 312;
  return (
    <g>
      <path d={`M${from[0]} ${from[1] - 7}L${x + 10} ${3 * h + 5}`} stroke="rgb(var(--bf-ghost) / 0.6)" />
      <rect x={x} y={4} width={w} height={3 * h} rx={6} fill="rgb(var(--bf-void))" stroke="rgb(var(--bf-ghost) / 0.6)" />
      {rows.map(([P, holds, why, tone], i) => (
        <g key={P}>
          {i > 0 && <rect x={x + 1} y={4 + i * h} width={w - 2} height={h - (i === 2 ? 1 : 0)} fill={i === 1 ? `rgb(var(--bf-danger) / ${hit ? 0.3 : 0.13})` : FILL["2"]} />}
          <text x={x + 62} y={4 + i * h + 18} textAnchor="end" className={`font-mono text-[13px] ${i === 2 ? "fill-bright" : "fill-pale"}`}>{row(P)}</text>
          <text x={x + 102} y={4 + i * h + 18} textAnchor="end" className={`font-mono text-[13px] ${i === 1 ? "fill-danger" : "fill-bright"}`}>{holds}</text>
          <text x={x + 116} y={4 + i * h + 18} className={`text-[13px] ${tone}`}>{why}</text>
        </g>
      ))}
    </g>
  );
}
const Scale = () => <>{[8, 4, 0, -4, -8].map((v) => <text key={v} x={LEFT - 8} y={v === 8 ? 11 : v === -8 ? HIGH - 3 : (1 - (v + 8) / 16) * HIGH + 4} textAnchor="end" className="fill-ghost font-mono text-[11px]">{String(v).replace("-", "−")}</text>)}</>;
