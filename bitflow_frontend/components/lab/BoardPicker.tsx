"use client";
/**
 * components/lab/BoardPicker.tsx — the strip of boards above the Board Lab's stage: a small picture and a name each (pictures: tools/board/thumbs.mjs).
 */
import { useEffect, useRef } from "react";
import { VIEWS, type ViewId } from "@/lib/lab/boards3d";

export function BoardPicker({ view, onPick }: { view: ViewId; onPick(id: ViewId): void }) {
  const strip = useRef<HTMLDivElement>(null);
  // Keep the chosen board in sight without moving the page.
  useEffect(() => { const s = strip.current, t = s?.querySelector<HTMLElement>("[aria-checked=true]"); if (s && t) s.scrollTo({ left: t.offsetLeft - (s.clientWidth - t.offsetWidth) / 2, behavior: "auto" }); }, [view]);
  return (
    <div ref={strip} role="radiogroup" aria-label="Board to show" className="relative flex gap-1.5 overflow-x-auto px-3 py-2 border-b border-rim [scrollbar-width:thin]">
      {VIEWS.map((v) => (
        <button key={v.id} role="radio" aria-checked={view === v.id} data-board={v.id} title={v.about} onClick={() => onPick(v.id)}
                className={`group shrink-0 w-[92px] overflow-hidden rounded-md border text-left ${view === v.id ? "border-phosphor/70" : "border-rim hover:border-ghost/60"}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/lab/boards/${v.id}.webp`} width={360} height={225} alt="" loading="lazy" decoding="async" className={`block w-full aspect-[8/5] object-cover bg-void transition-opacity ${view === v.id ? "" : "opacity-75 group-hover:opacity-100"}`} />
          <span className={`block truncate px-1.5 py-1 font-mono text-[10px] ${view === v.id ? "bg-phosphor/10 text-phosphor" : "text-ghost group-hover:text-bright"}`}>{v.name}</span>
        </button>
      ))}
    </div>
  );
}
