"use client";
/** /notifications — what happened to your work, newest first (GET /api/notifications). Opening it marks everything read. */
import Link from "next/link";
import { useEffect, useState } from "react";
import PixelEmpty from "@/components/pixel/PixelEmpty";
import { NOTIFICATIONS_SEEN } from "@/components/NotificationBell";

interface Item { id: string; kind: string; text: string; href: string | null; read: boolean; createdAt: string }

export default function NotificationsPage() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async (before: string | null) => {
    setBusy(true);
    const d = await fetch(`/api/notifications${before ? `?before=${encodeURIComponent(before)}` : ""}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    setItems((cur) => [...(before ? cur ?? [] : []), ...(d?.items ?? [])]);
    setNext(d?.next ?? null);
    setBusy(false);
    if (!before && d?.unread) {
      await fetch("/api/notifications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ read: "all" }) }).catch(() => {});
      window.dispatchEvent(new Event(NOTIFICATIONS_SEEN));
    }
  };
  useEffect(() => { load(null); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-4">
      <h1 className="font-serif text-3xl">Notifications</h1>
      {items?.length === 0 && <PixelEmpty title="Nothing yet">When someone follows you, stars or forks your repo, or comments on it, it shows up here.</PixelEmpty>}
      <ul className="divide-y divide-rim/50 rounded-lg border border-rim bg-pit">
        {items?.map((n) => {
          const body = (
            <>
              {!n.read && <span aria-label="New" className="w-1.5 h-1.5 rounded-full bg-phosphor shrink-0" />}
              <span className={`flex-1 ${n.read ? "text-pale" : "text-bright"}`}>{n.text}</span>
              <time className="text-[10px] font-mono text-dim shrink-0" dateTime={n.createdAt}>{new Date(n.createdAt).toLocaleDateString()}</time>
            </>
          );
          return (
            <li key={n.id} className="text-[12.5px]">
              {n.href
                ? <Link href={n.href} className="flex items-center gap-2 px-4 py-3 hover:bg-shaft">{body}</Link>
                : <div className="flex items-center gap-2 px-4 py-3">{body}</div>}
            </li>
          );
        })}
      </ul>
      {next && <button onClick={() => load(next)} disabled={busy} className="text-[11px] font-mono text-phosphor hover:underline disabled:opacity-50">Load more</button>}
    </div>
  );
}
