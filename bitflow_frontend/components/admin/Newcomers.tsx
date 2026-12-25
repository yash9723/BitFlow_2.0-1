"use client";
/** components/admin/Newcomers.tsx — where newcomers stop (lib/newcomers.ts): each step they got to, and the biggest drop between two. Totals only. */
import { useCallback, useEffect, useState } from "react";
import type { Step } from "@/lib/newcomers";
import { Card, Failed, Loading, Segmented, getJson, pct } from "./ui";

const SPANS = [["7", "7 days"], ["30", "30 days"], ["90", "90 days"]] as const;

export default function Newcomers() {
  const [span, setSpan] = useState<(typeof SPANS)[number][0]>("30"), [steps, setSteps] = useState<Step[] | null>(null), [error, setError] = useState<string | null>(null);
  const load = useCallback(() => { setError(null); setSteps(null); getJson<{ steps: Step[] }>(`/api/admin/newcomers?days=${span}`).then((r) => setSteps(r.steps)).catch((e: Error) => setError(e.message)); }, [span]);
  useEffect(load, [load]);
  const all = steps?.[0].people ?? 0;
  // the last step isn't one after another: people come back whether or not they've solved something
  const drops = steps && all ? steps.slice(1, 4).map((s, i) => ({ from: steps[i], to: s, lost: steps[i].people - s.people })).sort((a, b) => b.lost - a.lost)[0] : null;
  return (
    <Card title="Where newcomers stop" subtitle="Accounts made in this time, and how far they've got. Staff aren't counted. Runs in the Sandbox stay in people's browsers, so a visit that only did that isn't seen here."
          action={<Segmented label="Accounts made in the last" value={span} options={SPANS} onChange={setSpan} />}>
      {error ? <Failed message={error} retry={load} /> : !steps ? <Loading what="newcomers" /> : all === 0 ? <p className="text-[12px] text-dim">Nobody made an account in this time.</p> : (
        <>
          <ol className="space-y-2">
            {steps.map((s) => (
              <li key={s.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 text-[12.5px] sm:grid-cols-[220px_minmax(0,1fr)_90px]">
                <span className="text-pale">{s.label}</span>
                <span aria-hidden className="order-last col-span-2 h-3 overflow-hidden rounded-sm bg-void sm:order-none sm:col-span-1"><span className="block h-full rounded-sm bg-info/60" style={{ width: `${(s.people / all) * 100}%` }} /></span>
                <span className="text-right tabular-nums text-bright">{s.people} <span className="text-dim">{pct(s.people / all)}</span></span>
              </li>
            ))}
          </ol>
          {drops && drops.lost > 0 && <p className="mt-4 text-[12.5px] text-pale">The biggest drop: {drops.lost} of {drops.from.people} stopped between “{drops.from.label}” and “{drops.to.label}”.</p>}
        </>
      )}
    </Card>
  );
}
