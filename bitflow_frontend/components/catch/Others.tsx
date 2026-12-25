"use client";
/** components/catch/Others.tsx — the list of Catch the AI's mistakes so far, with a mark on the ones this browser has found. */
import Link from "next/link";
import { useEffect, useState } from "react";
import { wasFound } from "@/components/catch/CatchLab";

export default function Others({ list, now }: { list: { n: number; title: string }[]; now: number }) {
  const [done, setDone] = useState<Set<number>>(new Set());
  useEffect(() => setDone(new Set(list.filter((x) => wasFound(x.n)).map((x) => x.n))), [list]);
  return (
    <ul className="mt-7 divide-y divide-rim/60 border-y border-rim/60">
      {list.map((x) => (
        <li key={x.n}><Link href={`/catch/${x.n}`} aria-current={x.n === now ? "page" : undefined} className="flex items-baseline gap-4 py-3 text-body text-pale transition-colors hover:text-bright focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor">
          <span className="w-6 text-right font-mono text-small tabular-nums text-ghost">{x.n}</span><span className={`flex-1 first-letter:uppercase ${x.n === now ? "text-bright" : ""}`}>{x.title}</span>{done.has(x.n) && <span className="text-small text-phosphor">Caught</span>}
        </Link></li>
      ))}
    </ul>
  );
}
