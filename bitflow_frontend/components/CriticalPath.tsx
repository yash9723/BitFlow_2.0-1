/** The critical path, as a cell-by-cell schematic and a pin-by-pin table: an OpenSTA report_checks path from
 *  synthesis (api/routes/asic.py parse_path, the ASIC panel) or after layout (layout/flow.py path_from_report). */
import { pathCells, slowestCell } from "@/lib/asic-path";

export interface Stage { pin: string; cell: string; edge: "rise" | "fall"; delay: number; arrival: number; net: string | null }
export interface Path {
  startpoint: string | null; startKind: string | null; endpoint: string | null; endKind: string | null;
  stages: Stage[]; arrival: number | null; slack: number | null; met: boolean;
}

export function PathTable({ path }: { path: Path }) {
  const longest = Math.max(...path.stages.map((s) => s.delay), 0.001);
  return (
    <div className="overflow-auto border border-rim rounded">
      <table className="w-full font-mono text-[11px]">
        <thead className="text-dim text-[9px] uppercase tracking-widest">
          <tr className="border-b border-rim">
            <th className="text-left px-2 py-1">Pin</th><th className="text-left px-2">Cell</th><th className="text-left px-2">Net</th>
            <th className="text-right px-2">Delay ns</th><th className="text-right px-2">Arrival ns</th><th className="w-1/4 px-2" />
          </tr>
        </thead>
        <tbody>
          {path.stages.map((s, i) => (
            <tr key={i} className="border-b border-rim/40 last:border-0">
              <td className="px-2 py-0.5 text-pale whitespace-nowrap">{s.pin} <span className="text-dim">{s.edge === "rise" ? "↑" : "↓"}</span></td>
              <td className="px-2 text-ghost whitespace-nowrap">{s.cell}</td>
              <td className="px-2 text-ghost whitespace-nowrap">{s.net ?? ""}</td>
              <td className="px-2 text-right text-pale">{s.delay.toFixed(3)}</td>
              <td className="px-2 text-right text-bright">{s.arrival.toFixed(3)}</td>
              <td className="px-2"><div className="h-1.5 rounded bg-phosphor/60" style={{ width: `${(100 * s.delay) / longest}%` }} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const short = (s: string, n = 12) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

/** The critical path as a schematic: one box per cell, shaded by the time it costs; the slowest in amber. */
export function PathSchematic({ path }: { path: Path }) {
  const cells = pathCells(path.stages);
  const slow = slowestCell(cells);
  const max = Math.max(...cells.map((c) => c.delay), 0.001);
  const W = 104, H = 46, GAP = 46, Y = 22;
  const width = cells.length * W + (cells.length - 1) * GAP + 8;
  return (
    <div className="overflow-x-auto border border-rim rounded bg-void/60">
      <svg width={width} height={H + 44} viewBox={`0 0 ${width} ${H + 44}`} role="img"
           aria-label={`Critical path through ${cells.length} cells, ${path.arrival?.toFixed(3)} ns`} className="font-mono">
        {cells.map((c, i) => {
          const x = 4 + i * (W + GAP);
          const reg = /^(df|dl|sdf|edf)/.test(c.cell);
          const hot = i === slow && c.delay > 0;
          const prevNet = i > 0 ? cells[i - 1].net : null;
          return (
            <g key={i}>
              {i > 0 && (
                <>
                  <line x1={x - GAP} y1={Y + H / 2} x2={x} y2={Y + H / 2} className="stroke-phosphor/50" strokeWidth={1.5} />
                  <polygon points={`${x - 6},${Y + H / 2 - 4} ${x},${Y + H / 2} ${x - 6},${Y + H / 2 + 4}`} className="fill-phosphor/50" />
                  {prevNet && (
                    <text x={x - GAP / 2} y={Y + H / 2 - 6} textAnchor="middle" fontSize={8} className="fill-ghost">
                      <title>{prevNet}</title>{short(prevNet, 9)}
                    </text>
                  )}
                </>
              )}
              <rect x={x} y={Y} width={W} height={H} rx={c.port ? 12 : 2}
                    className={hot ? "fill-warn/20 stroke-warn" : "fill-phosphor stroke-phosphor/60"}
                    style={hot ? undefined : { fillOpacity: 0.06 + 0.3 * (c.delay / max) }} strokeWidth={hot ? 2 : 1}>
                <title>{`${c.instance} (${c.cell}) pins ${c.pins.join(", ")}: ${c.delay.toFixed(3)} ns, arrives at ${c.arrival.toFixed(3)} ns`}</title>
              </rect>
              {reg && <polyline points={`${x},${Y + H - 12} ${x + 7},${Y + H - 7} ${x},${Y + H - 2}`} fill="none" className="stroke-phosphor/70" />}
              <text x={x + W / 2} y={Y + 14} textAnchor="middle" fontSize={8} className="fill-dim">{short(c.instance)}</text>
              <text x={x + W / 2} y={Y + 28} textAnchor="middle" fontSize={11} fontWeight={700} className={hot ? "fill-warn" : "fill-bright"}>{short(c.cell, 13)}</text>
              <text x={x + W / 2} y={Y + 40} textAnchor="middle" fontSize={9} className="fill-pale">{c.delay.toFixed(3)} ns</text>
              <text x={x + W / 2} y={Y + H + 14} textAnchor="middle" fontSize={8} className="fill-ghost">@ {c.arrival.toFixed(3)}</text>
            </g>
          );
        })}
        <text x={4} y={12} fontSize={9} className="fill-dim">START {path.startpoint}</text>
        <text x={width - 4} y={12} fontSize={9} textAnchor="end" className="fill-dim">END {path.endpoint}</text>
      </svg>
    </div>
  );
}
