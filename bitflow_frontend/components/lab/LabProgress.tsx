"use client";
/** components/lab/LabProgress.tsx — finished-lesson marks on the /lab page (lib/lab/progress.ts). */
import { useEffect, useState } from "react";
import { doneLessons } from "@/lib/lab/progress";
import { LESSONS_SYNCED } from "@/lib/lesson-sync";
import PixelBar from "@/components/pixel/PixelBar";

function useDone() {
  const [done, setDone] = useState<string[]>([]);
  useEffect(() => {
    const refresh = () => setDone(doneLessons());
    refresh();
    window.addEventListener(LESSONS_SYNCED, refresh);   // the account's progress arrives a moment later
    return () => window.removeEventListener(LESSONS_SYNCED, refresh);
  }, []);
  return done;
}

export function LabDone({ slug }: { slug: string }) {
  return useDone().includes(slug) ? <span className="font-mono text-[10px] text-phosphor" aria-label="finished">✓ done</span> : null;
}

export function LabCount({ total }: { total: number }) {
  const n = useDone().length;
  return (
    <div className="space-y-1.5 w-full sm:w-56">
      <div className="flex justify-between font-mono text-[10px] text-dim"><span>Your progress</span><span>{n} / {total}</span></div>
      <PixelBar value={n} max={total} label="Your progress" height={6} />
    </div>
  );
}

/** How much of a stage is done: "2 of 6". */
export function StageCount({ slugs }: { slugs: string[] }) {
  const done = useDone(), n = slugs.filter((s) => done.includes(s)).length;
  return <span className={`font-mono text-[10px] ${n === slugs.length ? "text-phosphor" : "text-dim"}`}>{n === slugs.length ? "✓ all done" : `${n} of ${slugs.length} done`}</span>;
}
