"use client";
/**
 * components/analog/Scope.tsx — what a circuit of /analog does, as a curve that follows every change, with the goal drawn into the same picture: a band to stay in, a mask to stay above, a beat
 * to keep. Earlier tries glow on for a while, as on an old screen, so one sees which way one is going. Below it each goal has a scale of its own.
 */
import { useEffect, useMemo, useRef } from "react";
import { TURN, calm } from "@/components/analog/Silicon";
import { COPY, REACH, met, type Circuit, type Goal, type Result } from "@/lib/analog/circuits";

const W = 560, H = 400, L = 44, R = 12, T = 16, B = 34, INK = "#8b98ab", LINE = "#1b2830", GREEN = "#00e87a";
interface Face { x: [number, number]; y: [number, number]; xs: [number, string][]; ys: number[]; names: [string, string] }
const FACES: Record<string, Face> = {
  mirror: { x: [0, 1.8], y: [0, 20], xs: [[0, "0"], [0.6, "0.6"], [1.2, "1.2"], [1.8, "1.8 V"]], ys: [0, 5, 10, 15, 20], names: ["voltage at the output", "copied current, µA"] },
  clock: { x: [-0.35, 2.75], y: [-0.15, 2.05], xs: [[0, "0"], [1, "1"], [2, "2 ns"]], ys: [0, 0.9, 1.8], names: ["time", "volts"] },
  amplifier: { x: [3, 10], y: [-30, 62], xs: [[3, "1 kHz"], [6, "1 MHz"], [9, "1 GHz"]], ys: [-20, 0, 20, 40, 60], names: ["how fast the signal is", "gain, dB"] },
};
const X = (f: Face, v: number) => L + ((v - f.x[0]) / (f.x[1] - f.x[0])) * (W - L - R), Y = (f: Face, v: number) => H - B - ((Math.max(f.y[0] - 9, Math.min(f.y[1] + 9, v)) - f.y[0]) / (f.y[1] - f.y[0])) * (H - T - B);

export default function Scope({ circuit, result }: { circuit: Circuit; result: Result | null }) {
  const f = FACES[circuit.id], past = useRef<{ id: string; list: string[] }>({ id: "", list: [] }), dot = useRef<SVGCircleElement>(null), zero = result?.swing ? result.swing.from * 1e9 : 0;
  const line = useMemo(() => { if (!result) return ""; let d = ""; const { x, y } = result; for (let i = 0; i < x.length; i++) { const v = x[i] - zero; if (v < f.x[0] - 0.02 * (f.x[1] - f.x[0]) || v > f.x[1] + 0.02 * (f.x[1] - f.x[0])) continue; d += `${d ? "L" : "M"}${X(f, v).toFixed(1)} ${Y(f, y[i]).toFixed(1)}`; } return d; }, [result, f, zero]);
  if (past.current.id !== circuit.id) past.current = { id: circuit.id, list: [] }; const p = past.current.list; if (line && p[p.length - 1] !== line) { p.push(line); if (p.length > 26) p.shift(); }
  // the dot on a ring's curve is the moment that the wires on the chip show
  useEffect(() => { const s = result?.swing; if (!s) return; let raf = 0; const go = (t: number) => { const at = s.from + (calm() ? 0.3 : (t % TURN) / TURN) * s.period; let i = 1; while (i < s.t.length - 1 && s.t[i] < at) i++; const k = (at - s.t[i - 1]) / (s.t[i] - s.t[i - 1]), v = s.v[0][i - 1] + (s.v[0][i] - s.v[0][i - 1]) * k; dot.current?.setAttribute("cx", String(X(f, at * 1e9 - zero))); dot.current?.setAttribute("cy", String(Y(f, v))); if (!calm()) raf = requestAnimationFrame(go); }; raf = requestAnimationFrame(go); return () => cancelAnimationFrame(raf); }, [result, f, zero]);

  const v = result?.values, goal = (k: string) => circuit.goals.find((g) => g.key === k)!, area = (x0: number, x1: number, y0: number, y1: number, ok: boolean, key: string) => <rect key={key} x={X(f, x0)} y={Y(f, y1)} width={X(f, x1) - X(f, x0)} height={Math.max(1, Y(f, y0) - Y(f, y1))} fill={ok ? "rgba(0,232,122,.13)" : "rgba(255,96,84,.12)"} stroke={ok ? "rgba(0,232,122,.55)" : "rgba(255,96,84,.5)"} strokeWidth="1" className="transition-[fill,stroke] duration-300" />;
  const zones = !v ? null : circuit.id === "mirror" ? area(REACH[0], REACH[1], COPY * (1 - goal("error").at / 100), COPY * (1 + goal("error").at / 100), met(goal("error"), v.error), "band")
    : circuit.id === "clock" ? [1, 2].map((n) => { const g = goal("mhz"), a = (n * 1e3) / (g.at + g.by!), b = (n * 1e3) / (g.at - g.by!); return area(a, b, 0, 1.8, met(g, v.mhz), `beat${n}`); })
    : (() => { const ok = met(goal("gain"), v.gain), far = met(goal("mhz"), v.mhz), x1 = Math.log10(goal("mhz").at * 1e6), y0 = f.y[0]; return [<path key="gain" d={`M${X(f, 3)} ${Y(f, y0)}V${Y(f, 42)}H${X(f, 4.6)}V${Y(f, y0)}Z`} fill={ok ? "rgba(0,232,122,.12)" : "rgba(255,96,84,.13)"} />, <path key="far" d={`M${X(f, 4.6)} ${Y(f, y0)}V${Y(f, 0)}H${X(f, x1)}V${Y(f, y0)}Z`} fill={far ? "rgba(0,232,122,.12)" : "rgba(255,96,84,.13)"} />, <path key="edge" d={`M${X(f, 3)} ${Y(f, 42)}H${X(f, 4.6)}V${Y(f, 0)}H${X(f, x1)}V${Y(f, y0)}`} fill="none" stroke={ok && far ? "rgba(0,232,122,.6)" : "rgba(255,130,118,.65)"} strokeWidth="1.2" />]; })();
  const word = !v ? "" : circuit.goals.map((g) => `${g.name} ${v[g.key].toFixed(g.digits)} ${g.unit}`).join(", ");
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${f.names[1]} against ${f.names[0]}. ${word}`} className="block h-auto w-full overflow-visible">
        {f.ys.map((n) => <g key={n}><path d={`M${L} ${Y(f, n)}H${W - R}`} stroke={n === 0 && circuit.id === "amplifier" ? "#3a4c58" : LINE} /><text x={L - 8} y={Y(f, n) + 4} textAnchor="end" fontSize="12" fill={INK} className="tabular-nums">{n}</text></g>)}
        {f.xs.map(([n, s]) => <g key={n}><path d={`M${X(f, n)} ${T}V${H - B}`} stroke={LINE} /><text x={X(f, n)} y={H - B + 17} textAnchor={n === f.x[0] ? "start" : n === f.x[1] ? "end" : "middle"} fontSize="12" fill={INK} className="tabular-nums">{s}</text></g>)}
        <text x={L} y={8} fontSize="12" fill={INK}>{f.names[1]}</text><text x={(L + W - R) / 2} y={H - 1} textAnchor="middle" fontSize="12" fill={INK}>{f.names[0]}</text>
        <defs><clipPath id="scope-face"><rect x={L} y={T - 6} width={W - L - R} height={H - T - B + 8} /></clipPath></defs>
        <g clipPath="url(#scope-face)">{zones}
          {p.slice(0, -1).map((d, i) => <path key={i} d={d} fill="none" stroke={GREEN} strokeWidth="1.3" opacity={0.04 + 0.2 * (i / p.length) ** 2} />)}
          {line && <><path d={line} fill="none" stroke={GREEN} strokeWidth="11" strokeLinejoin="round" opacity=".12" /><path d={line} fill="none" stroke={GREEN} strokeWidth="5" strokeLinejoin="round" opacity=".25" /><path d={line} fill="none" stroke="#c9ffe2" strokeWidth="2" strokeLinejoin="round" /></>}
          {result?.swing && <circle ref={dot} r="5" fill="#ffffff" stroke={GREEN} strokeWidth="2" />}
          {circuit.id === "amplifier" && v && v.mhz > 0 && <circle cx={X(f, 6 + Math.log10(v.mhz))} cy={Y(f, 0)} r="4.5" fill="#07100c" stroke="#c9ffe2" strokeWidth="2" />}
        </g>
      </svg>
      <dl className="mt-4 grid gap-x-7 gap-y-3.5 sm:grid-cols-2">{circuit.goals.map((g) => <Scale key={g.key} g={g} v={v?.[g.key]} />)}</dl>
    </div>
  );
}

const share = (g: Goal, v: number) => { const [a, b, x] = g.log ? [Math.log(g.lo), Math.log(g.hi), Math.log(Math.max(v, 1e-9))] : [g.lo, g.hi, v]; return Math.min(1, Math.max(0, (x - a) / (b - a))) * 100; };
export const wants = (g: Goal) => `${g.how === "<" ? "below" : g.how === ">" ? "above" : ""} ${g.at}${g.by ? ` ± ${g.by}` : ""}${g.unit === "°" ? "" : " "}${g.unit}`.trim();
function Scale({ g, v }: { g: Goal; v?: number }) {
  const ok = v !== undefined && met(g, v), from = g.how === "<" ? 0 : share(g, g.how === ">" ? g.at : g.at - g.by!), to = g.how === ">" ? 100 : share(g, g.how === "<" ? g.at : g.at + g.by!);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3"><dt className="text-small text-[#aeb8ca]">{g.name}</dt><dd className={`text-body font-semibold tabular-nums transition-colors ${ok ? "text-[#00e87a]" : "text-[#f2f4fb]"}`}>{v === undefined ? "…" : v.toFixed(g.digits)}{g.unit === "°" ? "" : " "}<span className="text-small font-normal text-[#8b98ab]">{g.unit}</span></dd></div>
      <div aria-hidden className="relative mt-1.5 h-[7px] rounded-full bg-[#141f26]"><span className="absolute inset-y-0 rounded-full bg-[#00e87a]/45" style={{ left: `${from}%`, width: `${Math.max(1.6, to - from)}%` }} />{v !== undefined && <span className={`absolute -inset-y-[3px] w-[3px] -translate-x-1/2 rounded-full shadow-[0_0_0_2px_#070b0e] ${ok ? "bg-[#b8ffd9]" : "bg-white"}`} style={{ left: `${share(g, v)}%` }} />}</div>
      <p className="mt-1.5 text-[12px] text-[#8b98ab]">{wants(g)}{ok ? <span className="text-[#00e87a]">, met</span> : ""}</p>
    </div>
  );
}
