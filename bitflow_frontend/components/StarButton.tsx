"use client";
/** components/StarButton.tsx — star a repo or an IP block (POST /api/stars, lib/social.ts). Signed out: links to sign in. */
import Link from "next/link";
import { useState } from "react";

export default function StarButton({ kind, refId, starred: initial, count: initialCount, signedIn, next }: {
  kind: "repo" | "ip"; refId: string; starred: boolean; count: number; signedIn: boolean; next: string;
}) {
  const [starred, setStarred] = useState(initial);
  const [count, setCount] = useState(initialCount);
  const [busy, setBusy] = useState(false);
  const cls = `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[11px] font-mono transition-colors ${
    starred ? "border-phosphor/60 text-phosphor bg-phosphor/10" : "border-rim text-pale hover:border-phosphor/50 hover:text-phosphor"}`;
  if (!signedIn) return <Link href={`/login?next=${encodeURIComponent(next)}`} className={cls}>☆ Star · {count}</Link>;
  const toggle = async () => {
    setBusy(true);
    const res = await fetch("/api/stars", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, ref: refId, on: !starred }) });
    const data = await res.json().catch(() => ({}));
    if (res.ok) { setStarred(data.starred); setCount(data.stars); } else window.alert(data.error ?? "Couldn't star.");
    setBusy(false);
  };
  return (
    <button onClick={toggle} disabled={busy} aria-pressed={starred} className={cls}>
      {starred ? "★ Starred" : "☆ Star"} · {count}
    </button>
  );
}
