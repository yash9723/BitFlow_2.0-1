"use client";
/** components/guide/GuideSearch.tsx — the guide's own search box: the tasks that have every word typed, best first (lib/palette.ts). */
import Link from "next/link";
import { useState } from "react";
import { rank, type PaletteItem } from "@/lib/palette";

export default function GuideSearch({ items }: { items: PaletteItem[] }) {
  const [q, setQ] = useState(""), words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const found = words.length ? rank(items.filter((i) => words.every((w) => `${i.title} ${i.hint} ${i.keywords}`.toLowerCase().includes(w))), q, 8) : [];
  return (
    <div className="mt-6 max-w-xl">
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search the guide" placeholder="What do you want to do?"
        className="w-full rounded-lg border border-rim bg-pit px-4 py-3 text-[16px] text-bright placeholder:text-ghost focus:border-phosphor/60 focus:outline-none" />
      {q.trim() && <ul aria-label="Results" className="mt-2 rounded-lg border border-rim bg-pit py-1">
        {found.map((i) => <li key={i.id}><Link href={i.href!} className="flex items-baseline justify-between gap-4 px-4 py-2 text-bright hover:bg-shaft hover:text-phosphor"><span>{i.title}</span><span className="shrink-0 text-[13px] text-ghost">{i.hint}</span></Link></li>)}
        {!found.length && <li className="px-4 py-2 text-ghost">Nothing about that yet. Try another word, or tell us with the Feedback button.</li>}
      </ul>}
    </div>
  );
}
