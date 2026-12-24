"use client";
/** components/wave/WaveView.tsx — the puzzle as waves: the inputs, y as far as it's known, and the wave of the line being typed. */
import { useEffect, useRef, useState } from "react";
import { CYCLES, type Puzzle } from "@/lib/wave/game";

const LEFT = 46, ROW = 40, PAD = 7, TOP = 18;
interface Lane { name: string; width: number; values: (number | null)[]; colour: string; thick?: boolean; /** Tints under single cycles. */ marks?: (string | null)[] }

export default function WaveView({ p, y, yours }: { p: Puzzle; /** y in the cycles known so far. */ y: number[]; /** The typed line's wave, when it can be read. Left out: no row for it. */ yours?: number[] | null }) {
  const box = useRef<HTMLDivElement>(null), [w, setW] = useState(680);
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); setW(el.clientWidth); return () => ro.disconnect(); }, []);
  const cell = Math.max(14, (w - LEFT - 2) / CYCLES), X = (t: number) => LEFT + t * cell;
  const lanes: Lane[] = [
    ...p.inputs.map((i): Lane => ({ name: i.name, width: i.width, values: i.wave, colour: "rgb(var(--bf-info))" })),
    { name: "y", width: p.width, values: Array.from({ length: CYCLES }, (_, t) => y[t] ?? null), colour: "rgb(var(--bf-phosphor))", thick: true },
    ...(yours === undefined ? [] : [{ name: "yours", width: p.width, values: yours ?? Array(CYCLES).fill(null), colour: "rgb(var(--bf-pale))", marks: yours?.map((v, t) => (t >= y.length ? null : v === y[t] ? "rgb(var(--bf-phosphor) / .16)" : "rgb(var(--bf-danger) / .3)")) }]),
  ];
  const clocked = p.kind === "reg", height = TOP + (lanes.length + +clocked) * ROW + 4;
  /** A one-bit wave, or a bus as boxes with the value in them. Cycles nobody knows yet are left out. */
  const draw = (l: Lane, y0: number) => {
    const hi = y0 + PAD, lo = y0 + ROW - PAD, line = { stroke: l.colour, strokeWidth: l.thick ? 2.4 : 1.7, fill: "none" };
    if (l.width === 1) {
      let d = "", was: number | null = null;
      l.values.forEach((v, t) => { if (v !== null) { const yy = v ? hi : lo; d += was === null ? `M${X(t)} ${yy}` : was !== v ? `L${X(t)} ${yy}` : ""; d += `L${X(t + 1)} ${yy}`; } was = v; });
      return <path d={d} {...line} strokeLinejoin="round" />;
    }
    const runs: { from: number; to: number; v: number }[] = [];
    l.values.forEach((v, t) => { const r = runs[runs.length - 1]; if (v === null) return; if (r && r.to === t && r.v === v) r.to = t + 1; else runs.push({ from: t, to: t + 1, v }); });
    const s = Math.min(5, cell / 5), mid = (hi + lo) / 2;
    return runs.map((r) => <g key={r.from}><path d={`M${X(r.from)} ${mid}L${X(r.from) + s} ${hi}H${X(r.to) - s}L${X(r.to)} ${mid}L${X(r.to) - s} ${lo}H${X(r.from) + s}Z`} {...line} /><text x={(X(r.from) + X(r.to)) / 2} y={mid + 4.5} textAnchor="middle" fontSize={13} fill="currentColor">{r.v}</text></g>);
  };
  return (
    <div ref={box} className="font-mono text-bright">
      <svg width="100%" height={height} role="img" aria-label={`${lanes.filter((l) => l.name !== "yours").map((l) => `${l.name}: ${l.values.map((v) => v ?? "unknown").join(" ")}`).join(". ")}.`}>
        <defs><pattern id="wave-unknown" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="rgb(var(--bf-rim) / .25)" /><rect width="1.6" height="7" fill="rgb(var(--bf-rim))" /></pattern></defs>
        {Array.from({ length: CYCLES + 1 }, (_, t) => <line key={t} x1={X(t)} x2={X(t)} y1={TOP} y2={height - 4} stroke="rgb(var(--bf-rim) / .7)" strokeWidth={t % 4 ? 0.6 : 1.2} />)}
        {Array.from({ length: CYCLES }, (_, t) => <text key={t} x={X(t + 0.5)} y={11} textAnchor="middle" fontSize={10} className="fill-dim">{cell > 19 || t % 2 === 0 ? t : ""}</text>)}
        {clocked && <g><text x={0} y={TOP + ROW / 2 + 4} fontSize={13} className="fill-ghost">clk</text><path d={Array.from({ length: CYCLES }, (_, t) => `${t ? "L" : "M"}${X(t)} ${TOP + ROW - PAD}V${TOP + PAD}H${X(t + 0.5)}V${TOP + ROW - PAD}H${X(t + 1)}`).join("")} stroke="rgb(var(--bf-ghost))" strokeWidth={1.2} fill="none" /></g>}
        {lanes.map((l, i) => {
          const y0 = TOP + (i + +clocked) * ROW;
          return <g key={l.name}>
            {l.marks?.map((c, t) => c && <rect key={t} x={X(t)} y={y0 + 2} width={cell} height={ROW - 4} fill={c} />)}
            {l.name === "y" && y.length < CYCLES && <><rect x={X(y.length)} y={y0 + PAD} width={X(CYCLES) - X(y.length)} height={ROW - 2 * PAD} fill="url(#wave-unknown)" /><text x={(X(y.length) + X(CYCLES)) / 2} y={y0 + ROW / 2 + 5} textAnchor="middle" fontSize={15} className="fill-ghost">?</text></>}
            <text x={0} y={y0 + ROW / 2 + 4} fontSize={l.name === "yours" ? 12 : 14} fill={l.name === "yours" ? "rgb(var(--bf-ghost))" : l.colour}>{l.name}</text>
            {draw(l, y0)}
          </g>;
        })}
      </svg>
    </div>
  );
}
