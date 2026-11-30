"use client";
/**
 * components/StormView.tsx — a BitStorm sweep's results (lib/storm.ts): a scatter of two measures with the Pareto
 * front marked, a sortable table of every variant, and CSV export. Used live on /storm and on saved /storm/<id> reports.
 */
import { useMemo, useState } from "react";
import { OBJECTIVES, paretoFront, pointLabel, toCsv, type StormPoint } from "@/lib/storm";

const W = 560, H = 300, PAD = { l: 56, r: 16, t: 12, b: 40 };
const fmt = (v: number | null | undefined) => (v == null ? "–" : Number.isInteger(v) ? String(v) : v.toPrecision(4));

export default function StormView({ points, name = "bitstorm" }: { points: StormPoint[]; name?: string }) {
  const usable = (k: string) => points.filter((p) => p.passed && p.serverPassed !== false && p.metrics[k] != null).length >= 2;
  const axes = OBJECTIVES.filter((o) => usable(o.key));
  const [xPick, setX] = useState<string | null>(null), [yPick, setY] = useState<string | null>(null);   // live runs gain axes as they measure
  const has = (k: string | null) => axes.some((o) => o.key === k);
  const xKey = has(xPick) ? xPick! : axes[0]?.key ?? "depth";
  const yKey = has(yPick) ? yPick! : axes[1]?.key ?? xKey;
  const [sort, setSort] = useState<{ key: string; up: boolean } | null>(null);
  const xo = OBJECTIVES.find((o) => o.key === xKey)!, yo = OBJECTIVES.find((o) => o.key === yKey)!;

  const plotted = points.filter((p) => p.passed && p.serverPassed !== false && p.metrics[xKey] != null && p.metrics[yKey] != null);
  const front = useMemo(() => new Set(paretoFront(plotted, xKey === yKey ? [xo] : [xo, yo])), [plotted, xKey, yKey, xo, yo]);

  const params = [...new Set(points.flatMap((p) => Object.keys(p.params)))];
  const metricCols = [...OBJECTIVES.map((o) => o.key), "wnsNs"].filter((k) => points.some((p) => p.metrics[k] != null));
  const label = (k: string) => OBJECTIVES.find((o) => o.key === k)?.label ?? (k === "wnsNs" ? "Slack (ns)" : k);
  const rows = useMemo(() => {
    if (!sort) return points;
    const v = (p: StormPoint) => (sort.key in p.params ? p.params[sort.key] : p.metrics[sort.key]) ?? Infinity;
    return [...points].sort((a, b) => (v(a) - v(b)) * (sort.up ? 1 : -1));
  }, [points, sort]);

  const range = (k: string) => {
    const vs = plotted.map((p) => p.metrics[k]!);
    const lo = Math.min(...vs), hi = Math.max(...vs);
    return lo === hi ? [lo - 1, hi + 1] : [lo - (hi - lo) * 0.05, hi + (hi - lo) * 0.05];
  };
  const ticks = (k: string) => { const vs = plotted.map((p) => p.metrics[k]!); const lo = Math.min(...vs), hi = Math.max(...vs); return lo === hi ? [lo] : [lo, (lo + hi) / 2, hi]; };
  const [x0, x1] = plotted.length ? range(xKey) : [0, 1], [y0, y1] = plotted.length ? range(yKey) : [0, 1];
  const sx = (v: number) => PAD.l + ((v - x0) / (x1 - x0)) * (W - PAD.l - PAD.r);
  const sy = (v: number) => H - PAD.b - ((v - y0) / (y1 - y0)) * (H - PAD.t - PAD.b);
  const stairs = [...front].sort((a, b) => a.metrics[xKey]! - b.metrics[xKey]!).map((p) => `${sx(p.metrics[xKey]!)},${sy(p.metrics[yKey]!)}`).join(" ");

  const download = () => {
    const url = URL.createObjectURL(new Blob([toCsv(points)], { type: "text/csv" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `${name}.csv` });
    a.click();
    URL.revokeObjectURL(url);
  };
  const failed = points.filter((p) => p.passed === false || p.serverPassed === false).length;

  return (
    <div className="space-y-4">
      {axes.length > 0 ? (
        <figure className="border border-rim rounded-xl bg-pit p-4 space-y-2">
          <div className="flex flex-wrap gap-3 text-[12px] text-ghost items-center">
            <label>x <select value={xKey} onChange={(e) => setX(e.target.value)} className="bg-void border border-rim rounded px-1 py-0.5 text-bright">{axes.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}</select></label>
            <label>y <select value={yKey} onChange={(e) => setY(e.target.value)} className="bg-void border border-rim rounded px-1 py-0.5 text-bright">{axes.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}</select></label>
            <span>{front.size} on the front · {plotted.length} plotted{failed ? ` · ${failed} failed (not plotted)` : ""}</span>
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={`${yo.label} against ${xo.label}; the Pareto front is highlighted`}>
            <line x1={PAD.l} y1={H - PAD.b} x2={W - PAD.r} y2={H - PAD.b} className="stroke-rim" />
            <line x1={PAD.l} y1={PAD.t} x2={PAD.l} y2={H - PAD.b} className="stroke-rim" />
            {ticks(xKey).map((v, i) => <text key={i} x={sx(v)} y={H - PAD.b + 14} textAnchor="middle" className="fill-dim text-[10px]">{fmt(+v.toPrecision(3))}</text>)}
            {ticks(yKey).map((v, i) => <text key={i} x={PAD.l - 6} y={sy(v) + 3} textAnchor="end" className="fill-dim text-[10px]">{fmt(+v.toPrecision(3))}</text>)}
            <text x={(PAD.l + W - PAD.r) / 2} y={H - 6} textAnchor="middle" className="fill-ghost text-[11px]">{xo.label} {xo.minimize ? "(lower is better)" : "(higher is better)"}</text>
            <text x={12} y={(PAD.t + H - PAD.b) / 2} textAnchor="middle" transform={`rotate(-90 12 ${(PAD.t + H - PAD.b) / 2})`} className="fill-ghost text-[11px]">{yo.label}</text>
            {front.size > 1 && <polyline points={stairs} fill="none" className="stroke-phosphor/50" strokeDasharray="4 3" />}
            {plotted.map((p, i) => (
              <circle key={i} cx={sx(p.metrics[xKey]!)} cy={sy(p.metrics[yKey]!)} r={front.has(p) ? 5 : 3.5} className={front.has(p) ? "fill-phosphor" : "fill-dim"}>
                <title>{`${pointLabel(p)}: ${xo.label} ${fmt(p.metrics[xKey])}, ${yo.label} ${fmt(p.metrics[yKey])}${front.has(p) ? " (on the front)" : ""}`}</title>
              </circle>
            ))}
          </svg>
        </figure>
      ) : (
        <p className="text-[12px] text-ghost">Nothing to plot yet: a chart needs two passing variants with the same measures.</p>
      )}

      <div className="overflow-x-auto border border-rim rounded-xl">
        <table className="w-full text-[12px] font-mono">
          <thead className="text-ghost text-left">
            <tr>
              <th className="px-2 py-1.5 font-normal"><span className="sr-only">On the front</span></th>
              {points.some((p) => p.variant) && <th className="px-2 py-1.5 font-normal">Architecture</th>}
              {[...params, ...metricCols].map((k) => (
                <th key={k} className="px-2 py-1.5 font-normal whitespace-nowrap" aria-sort={sort?.key === k ? (sort.up ? "ascending" : "descending") : "none"}>
                  <button type="button" className="hover:text-bright" onClick={() => setSort({ key: k, up: sort?.key === k ? !sort.up : true })}>
                    {params.includes(k) ? k : label(k)}{sort?.key === k ? (sort.up ? " ↑" : " ↓") : ""}
                  </button>
                </th>
              ))}
              <th className="px-2 py-1.5 font-normal">Tests</th>
              <th className="px-2 py-1.5 font-normal">Note</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p, i) => (
              <tr key={i} className="border-t border-rim/60">
                <td className="px-2 py-1 text-phosphor">{front.has(p) ? "★" : ""}</td>
                {points.some((q) => q.variant) && <td className="px-2 py-1">{p.variant}</td>}
                {params.map((k) => <td key={k} className="px-2 py-1">{p.params[k]}</td>)}
                {metricCols.map((k) => <td key={k} className="px-2 py-1">{fmt(p.metrics[k])}</td>)}
                <td className={`px-2 py-1 ${p.passed === false || p.serverPassed === false ? "text-danger" : p.passed ? "text-phosphor" : "text-dim"}`}>
                  {p.passed == null ? "–" : p.passed ? "pass" : "fail"}{p.serverPassed != null ? ` · server ${p.serverPassed ? "pass" : "fail"}` : ""}
                </td>
                <td className="px-2 py-1 text-ghost font-sans">{p.note ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" onClick={download} className="text-[12px] text-ghost hover:text-bright underline underline-offset-2">Download CSV</button>
    </div>
  );
}
