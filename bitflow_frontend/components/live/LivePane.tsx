"use client";
/** components/live/LivePane.tsx — the live chip in the Sandbox, in the testbench's place: it follows the design being typed beside it. Up to 1,000 cells and no clock (components/live/LiveLab.tsx is the visitors' page). */
import LiveChip from "@/components/live/LiveChip";
import { useLiveChip } from "@/hooks/useLiveChip";
import { MOST_CELLS } from "@/lib/live/code";

export default function LivePane({ design, where, onLayOut }: { design: string; /** The file and line of a line of `design`. */ where: (line: number) => string; onLayOut: () => void }) {
  const live = useLiveChip(design, { most: MOST_CELLS });
  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-y-auto bg-void p-3 font-ui">
      <div className="min-h-[300px] flex-1"><LiveChip live={live} /></div>
      <p role="status" className={`text-small ${live.problem ? "text-danger" : "text-ghost"}`}>
        {live.problem ? <>{live.problem.line && `${where(live.problem.line)}: `}{live.problem.text}</> : live.busy && live.chip ? "Laying it out…" : <>Laid out in your browser, by simplified rules. For the layout checked against the factory&apos;s rules, <button type="button" onClick={onLayOut} className="text-pale underline underline-offset-4 hover:text-bright">press Lay out</button>.</>}
      </p>
    </div>
  );
}
