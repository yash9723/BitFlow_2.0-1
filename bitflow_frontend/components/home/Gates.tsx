"use client";
/**
 * components/home/Gates.tsx — the gates the line became: one row for each bit of `out`, further right the later they settle. Wires
 * carrying a 1 at the picked pixel are lit. The counters behind x, y and t aren't drawn, and the page says so.
 */
import { useMemo } from "react";
import { useLine, useStill } from "@/components/home/line";
import type { Bit } from "@/lib/gate-sim";
import { circuitOf, readLine, type Circuit, type LineGate } from "@/lib/home/line";

const GW = 22, GH = 16, COL = 46, SLOT = 20, LEFT = 78, RIGHT = 74;
const SHAPE: Record<LineGate["type"], string> = {
  AND: `M0 0H11A8 8 0 0 1 11 16H0Z`, OR: `M0 0Q14 0 20 8Q14 16 0 16Q5 8 0 0Z`, XOR: `M3 0Q15 0 20 8Q15 16 3 16Q8 8 3 0ZM-1 0Q4 8 -1 16`, NOT: `M2 1L16 8L2 15ZM16 8a2 2 0 1 0 4 0a2 2 0 1 0 -4 0`,
};
interface Spot { x: number; y: number }

/** Where every gate goes, and where each wire starts. */
function place(c: Circuit) {
  const level = new Map<Bit, number>(), spot = new Map<Bit, Spot>(), taken = new Map<string, number>(); let deepest = 0;
  for (const g of c.gates) { const l = Math.max(...g.in.map((b) => level.get(b) ?? 0)) + 1; level.set(g.out, l); deepest = Math.max(deepest, l); const k = `${g.bit} ${l}`; taken.set(k, (taken.get(k) ?? 0) + 1); }
  // A row is as tall as its busiest place, and no shorter than the three inputs it starts from.
  const rows = Array.from({ length: 8 }, (_, b) => Math.max(3, ...Array.from({ length: deepest }, (_, l) => taken.get(`${b} ${l + 1}`) ?? 0))), top = rows.map((_, b) => 14 + rows.slice(0, b).reduce((a, r) => a + r * SLOT + 14, 0));
  const used = new Map<string, number>(), gates = c.gates.map((g) => { const l = level.get(g.out)!, k = `${g.bit} ${l}`, n = used.get(k) ?? 0, of = taken.get(k)!; used.set(k, n + 1); const row = Math.min(7, g.bit), s = { x: LEFT + (l - 1) * COL + 26, y: top[row] + (n + 0.5 + (rows[row] - of) / 2) * SLOT - GH / 2 }; spot.set(g.out, { x: s.x + GW, y: s.y + GH / 2 }); return { g, ...s }; });
  ([["x", c.x], ["y", c.y], ["t", c.t]] as const).forEach(([, bits], k) => bits.forEach((b, i) => spot.set(b, { x: LEFT, y: top[i] + (k + 0.5 + (rows[i] - 3) / 2) * SLOT })));
  return { gates, spot, top, rows, width: LEFT + deepest * COL + 26 + RIGHT, height: top[7] + rows[7] * SLOT + 14, reads: new Set(c.gates.flatMap((g) => g.in).concat(c.d)) };
}

export default function Gates() {
  const { line, pick } = useLine(), still = useStill(), t = still?.t ?? 0;
  const c = useMemo(() => { const r = readLine(line); return r.ok ? circuitOf(r.expr) : null; }, [line]), p = useMemo(() => c && place(c), [c]);
  if (!c || !p) return null;
  const on = new Map<Bit, number>([["0", 0], ["1", 1]]); for (const [bits, v] of [[c.x, pick.x], [c.y, pick.y], [c.t, t]] as [Bit[], number][]) bits.forEach((b, i) => on.set(b, v >> i & 1));
  for (const g of c.gates) { const [a, b] = g.in.map((i) => on.get(i)!); on.set(g.out, g.type === "NOT" ? a ^ 1 : g.type === "AND" ? a & b : g.type === "OR" ? a | b : a ^ b); }
  const wire = (from: Bit, x: number, y: number) => { const s = p.spot.get(from); if (!s) return null; const lit = on.get(from), m = Math.max(s.x + 6, x - 10); return <path key={`${from} ${x} ${y}`} d={`M${s.x} ${s.y}H${m}V${y}H${x}`} fill="none" stroke={lit ? "rgb(var(--bf-phosphor))" : "rgb(var(--bf-muted))"} strokeWidth={lit ? 1.6 : 1} />; };
  const end = p.width - RIGHT + 4, answer = c.d.reduce<number>((a, b, i) => a | on.get(b)! << i, 0);
  // Unlit wires first, so a lit one is never hidden.
  const wires = [...p.gates.flatMap(({ g, x, y }) => g.in.map((b, k) => ({ b, el: wire(b, x + 2, y + (g.in.length === 1 ? 8 : k ? 12 : 4)) }))), ...c.d.map((b, i) => ({ b, el: wire(b, end, p.top[i] + p.rows[i] * SLOT / 2) }))].sort((a, b) => on.get(a.b)! - on.get(b.b)!);
  return (
    <div>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Drawing of the gates">
        <svg viewBox={`0 0 ${p.width} ${p.height}`} style={{ minWidth: Math.min(p.width, 860) }} className="block w-full font-mono" role="img" aria-label={`${c.gates.length} gates. At x ${pick.x}, y ${pick.y}, t ${t} the answer is ${answer}.`}>
          {wires.map((w) => w.el)}
          {([["x", c.x], ["y", c.y], ["t", c.t]] as const).flatMap(([n, bits]) => bits.map((b, i) => p.reads.has(b) && <text key={`${n}${i}`} x={LEFT - 8} y={p.spot.get(b)!.y + 4} textAnchor="end" fontSize={11} fill={on.get(b) ? "rgb(var(--bf-bright))" : "rgb(var(--bf-dim))"}>{n}[{i}] {on.get(b)}</text>))}
          {p.gates.map(({ g, x, y }) => <path key={g.out} transform={`translate(${x} ${y})`} d={SHAPE[g.type]} fill={on.get(g.out) ? "rgb(var(--bf-phosphor))" : "rgb(var(--bf-shaft))"} stroke={on.get(g.out) ? "rgb(var(--bf-phosphor))" : "rgb(var(--bf-dim))"} strokeWidth={1.2}><title>{g.type}, bit {g.bit}</title></path>)}
          {c.d.map((b, i) => <text key={i} x={end + 6} y={p.top[i] + p.rows[i] * SLOT / 2 + 4} fontSize={12} fill={on.get(b) ? "rgb(var(--bf-phosphor))" : "rgb(var(--bf-dim))"}>out[{i}] {on.get(b)}</text>)}
        </svg>
      </div>
    </div>
  );
}
