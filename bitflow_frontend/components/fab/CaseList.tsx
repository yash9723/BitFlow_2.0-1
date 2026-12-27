"use client";
/** components/fab/CaseList.tsx — the cases of /fab, with a mark on the ones this browser has solved. */
import Link from "next/link";
import { useEffect, useState } from "react";
import { keyOf } from "@/components/fab/CaseLab";

export default function CaseList({ list, now }: { list: { id: string; n: number; title: string }[]; now?: string }) {
  const [done, setDone] = useState<Set<string>>(new Set());
  useEffect(() => { try { setDone(new Set(list.filter((c) => { const d = JSON.parse(localStorage.getItem(keyOf(c.id)) ?? "null")?.done; return d && !d.shown; }).map((c) => c.id))); } catch { /* none, then */ } }, [list]);
  return (
    <ul className="divide-y divide-rim/60 border-y border-rim/60">
      {list.map((c) => <li key={c.id}><Link href={`/fab/case/${c.id}`} aria-current={c.id === now ? "page" : undefined} className="flex items-baseline gap-4 py-3 text-body text-pale transition-colors hover:text-bright focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor"><span className="w-6 text-right font-mono text-small tabular-nums text-ghost">{c.n}</span><span className={`flex-1 ${c.id === now ? "text-bright" : ""}`}>{c.title}</span>{done.has(c.id) && <span className="text-small text-phosphor">Solved</span>}</Link></li>)}
    </ul>
  );
}
