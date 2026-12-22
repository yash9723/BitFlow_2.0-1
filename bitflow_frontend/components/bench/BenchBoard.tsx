/**
 * components/bench/BenchBoard.tsx — BitFlow Bench's ranking: one row a model, its share of right answers as a point on a
 * scale with the 95% interval around it, so two models that can't be told apart look like it. Server-rendered.
 */
import RemoveRun from "@/components/bench/RemoveRun";
import type { Board } from "@/lib/bench/server";

export default function BenchBoard({ board, staff }: { board: Board; staff: boolean }) {
  const { rows, of, n } = board, cell = "whitespace-nowrap py-3 pl-4 text-right tabular-nums md:pl-6", group = `${cell} hidden md:table-cell`;
  const place = (right: number) => 1 + rows.filter((r) => r.right > right).length;
  return (
    <div className="md:overflow-x-auto">
      <table className="w-full text-[14px]">
        <thead className="border-b border-rim text-[13px] text-ghost">
          <tr>
            <th scope="col" className="w-7 py-2 text-left font-normal"><span className="sr-only">Place</span></th>
            <th scope="col" className="py-2 pr-4 text-left font-normal">Model</th>
            <th scope="col" className="w-[36%] py-2 text-left font-normal"><span className="flex justify-between"><span>0%</span><span className="hidden text-pale sm:inline">Right answers</span><span>100%</span></span></th>
            <th scope="col" className={`${cell} font-normal`}>Of {n}</th>
            {["Write", "Test", "Debug", "Renamed"].map((g) => <th key={g} scope="col" className={`${group} font-normal`}>{g}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-rim/50 align-middle">
              <td className="py-3 align-top text-[15px] tabular-nums text-ghost">{place(r.right)}</td>
              <th scope="row" className="max-w-[150px] py-3 pr-4 text-left font-normal md:max-w-[250px]">
                <span className="block truncate text-[15px] text-bright" title={r.model}>{r.model}</span>
                <span className="block truncate text-[13px] text-ghost">{r.house ? "Run by BitFlow" : `Reported by ${r.by}`}</span>
                {staff && <RemoveRun id={r.id} model={r.model} />}
                <span className="mt-1 block text-[13px] text-pale md:hidden">Write {r.write}/{of.write}, test {r.test}/{of.test}, debug {r.debug}/{of.debug}, renamed {r.twin}/{of.twin}</span>
              </th>
              <td className="py-3">
                <span className="sr-only">{r.percent}%, between {r.range[0]}% and {r.range[1]}%</span>
                <span aria-hidden="true" className="relative block h-5">
                  <span className="absolute inset-x-0 top-1/2 h-px bg-rim" />
                  <span className="bench-range absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-phosphor/30" style={{ left: `${r.range[0]}%`, width: `${r.range[1] - r.range[0]}%`, transformOrigin: `${(100 * (r.percent - r.range[0])) / Math.max(1, r.range[1] - r.range[0])}% 50%` }} />
                  <span className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-phosphor" style={{ left: `${r.percent}%` }} />
                </span>
              </td>
              <td className={`${cell} text-[15px] font-semibold text-bright`}>{r.right}</td>
              {(["write", "test", "debug", "twin"] as const).map((g) => <td key={g} className={group}>{r[g]}<span className="text-ghost">/{of[g]}</span></td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
