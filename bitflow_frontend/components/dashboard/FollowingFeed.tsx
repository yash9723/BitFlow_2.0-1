"use client";
/** Dashboard panel: what the people you follow published, newest first (GET /api/feed, lib/social-server.ts). */
import Link from "next/link";
import UserLink from "@/components/UserLink";
import { useEffect, useState } from "react";
import Avatar from "@/components/Avatar";
import { activityText } from "@/lib/social";

interface Item { id: string; kind: string; title: string; href: string; createdAt: string; actor: { username: string; avatar: string | null } }

export default function FollowingFeed() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = async (before: string | null) => {
    setBusy(true);
    const d = await fetch(`/api/feed${before ? `?before=${encodeURIComponent(before)}` : ""}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    setItems((cur) => [...(before ? cur ?? [] : []), ...(d?.items ?? [])]);
    setNext(d?.next ?? null);
    setBusy(false);
  };
  useEffect(() => { load(null); }, []);

  if (items === null) return <p className="font-term text-[12px] text-dim">loading…</p>;
  if (!items.length) return (
    <p className="font-term text-[12px] text-dim">
      Nothing here yet. Follow people from their profiles on <Link href="/explore" className="text-phosphor hover:underline">Explore</Link> to see what they publish and earn.
    </p>
  );
  return (
    <div className="space-y-2">
      <ul className="rounded-lg border border-rim bg-pit divide-y divide-rim/50" aria-label="Following feed">
        {items.map((a) => (
          <li key={a.id} className="flex items-center gap-2 px-3 py-2 text-[12px]">
            <Avatar value={a.actor.avatar} seed={a.actor.username} size={18} />
            <span className="flex-1 min-w-0 truncate text-pale">
              <UserLink username={a.actor.username} className="text-bright hover:text-phosphor" />{" "}
              <Link href={a.href} className="hover:text-phosphor">{activityText(a.kind, a.title)}</Link>
            </span>
            <time className="font-mono text-[10px] text-dim shrink-0" dateTime={a.createdAt}>{new Date(a.createdAt).toLocaleDateString()}</time>
          </li>
        ))}
      </ul>
      {next && <button onClick={() => load(next)} disabled={busy} className="font-term text-[11px] text-phosphor hover:underline disabled:opacity-50">load more</button>}
    </div>
  );
}
