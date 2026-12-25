/** components/guide/TaskSteps.tsx — a guide task's steps with their code, commands and pictures, and what can go wrong. In a chapter (app/guide/[chapter]) and in the PDF (app/guide/print). */
import CopyCode from "@/components/guide/CopyCode";
import Rich from "@/components/guide/Rich";
import SHOTS from "@/content/guide/shots.json";
import { shotOf, type Task } from "@/lib/guide/types";

export default function TaskSteps({ chapter, task: t }: { chapter: string; task: Task }) {
  const sizes = SHOTS as Record<string, number[]>;
  return (<>
        <ol className="mt-8 space-y-9">
          {t.steps.map((s, i) => { const src = shotOf(chapter, t.id, i), size = sizes[src]; return (
            <li key={i} className="grid grid-cols-[28px_minmax(0,1fr)] gap-x-3">
              <span aria-hidden className="grid h-7 w-7 place-items-center rounded-full border border-rim text-[14px] tabular-nums text-ghost">{i + 1}</span>
              <div className="min-w-0">
                <p className="max-w-[62ch] text-[16px] leading-relaxed text-pale"><Rich text={s.say} /></p>
                {s.get && <p className="mt-3"><a href={`https://bitflowvlsi.com/downloads/${s.get}`} className="font-mono text-[14px] text-info underline underline-offset-2">{s.get}</a></p>}
                {s.code && <div className="mt-3 max-w-[62ch]"><CopyCode code={s.code} /></div>}
                {s.file?.[1] && <div className="mt-3 max-w-[62ch]"><CopyCode code={s.file[1]} title={s.file[0]} /></div>}
                {s.run && <div className="mt-3 max-w-[62ch]"><CopyCode code={s.run} title="In a terminal" /></div>}
                {s.prints && <div className="mt-3 max-w-[62ch]"><p className="mb-1.5 text-[14px] text-ghost">It answers something like this:</p><pre tabIndex={0} aria-label="What it answers" className="overflow-x-auto rounded-lg border border-rim/60 p-3 font-mono text-[13px] leading-relaxed text-ghost">{s.prints}</pre></div>}
                {s.shot && size && <img src={src} width={size[0]} height={size[1]} loading="lazy" alt="" className="mt-4 h-auto w-full max-w-[720px] rounded-lg border border-rim" />}{/* eslint-disable-line @next/next/no-img-element */}
              </div>
            </li>); })}
        </ol>
        {t.trouble && <div className="mt-10"><h3 className="text-[18px] font-semibold text-bright">If something goes wrong</h3>
          <dl className="mt-3 max-w-[66ch] space-y-4 text-[16px] leading-relaxed">{t.trouble.map((x) => <div key={x.q}><dt className="text-bright"><Rich text={x.q} /></dt><dd className="mt-1 text-pale"><Rich text={x.a} /></dd></div>)}</dl></div>}
  </>);
}
