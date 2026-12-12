"use client";
/**
 * components/admin/ActivityFeed.tsx — what people did, newest first (GET /api/admin/activity; lib/admin-activity.ts).
 * Everyone, or one person (userId). Filter by kind; "Load older" pages back; the first page refreshes every 15 s
 * while the tab is visible and the feed is live.
 */
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ActivityItem, ActivityKind } from "@/lib/admin-activity-merge";
import { Failed, Loading, UserRef, ago, btnQuiet, when } from "./ui";

const KIND_LABEL: Record<ActivityKind, string> = {
  signin: "Sign-ins", run: "Runs", submit: "Submits", xp: "XP", post: "Posts", follow: "Follows", star: "Stars",
  comment: "Comments", report: "Reports", visit: "Visits", staff: "Staff",
};
const KIND_TONE: Record<ActivityKind, string> = {
  signin: "text-ghost", run: "text-pale", submit: "text-phosphor", xp: "text-warn", post: "text-info", follow: "text-info",
  star: "text-warn", comment: "text-pale", report: "text-danger", visit: "text-dim", staff: "text-danger",
};

export default function ActivityFeed({ userId, compact = false, limit = 50 }: { userId?: string; compact?: boolean; limit?: number }) {
  const [kinds, setKinds] = useState<ActivityKind[]>([]);
  const [items, setItems] = useState<ActivityItem[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(!compact);
  const [older, setOlder] = useState(false);
  const paged = useRef(false);

  const url = useCallback((before?: string) => {
    const p = new URLSearchParams({ limit: String(limit) });
    if (userId) p.set("user", userId);
    if (kinds.length) p.set("kinds", kinds.join(","));
    if (before) p.set("before", before);
    return `/api/admin/activity?${p}`;
  }, [userId, kinds, limit]);

  const load = useCallback(async () => {
    try {
      const r = await fetch(url());
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? "Couldn't load activity.");
      if (!paged.current) { setItems(d.items); setNext(d.next); }
      setError(null);
    } catch (e) { setError((e as Error).message); }
  }, [url]);

  useEffect(() => { paged.current = false; setItems(null); void load(); }, [load]);
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 15_000);
    return () => clearInterval(t);
  }, [live, load]);

  const loadOlder = async () => {
    if (!next) return;
    setOlder(true); paged.current = true;
    const r = await fetch(url(next)).then((x) => x.json()).catch(() => null);
    setOlder(false);
    if (r?.items) {
      setItems((cur) => { const seen = new Set(cur?.map((i) => i.key)); return [...(cur ?? []), ...r.items.filter((i: ActivityItem) => !seen.has(i.key))]; });
      setNext(r.next);
    }
  };
  const toggle = (k: ActivityKind) => setKinds((ks) => (ks.includes(k) ? ks.filter((x) => x !== k) : [...ks, k]));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        {(Object.keys(KIND_LABEL) as ActivityKind[]).map((k) => (
          <button key={k} type="button" aria-pressed={kinds.includes(k)} onClick={() => toggle(k)}
                  className={`rounded-full border px-2.5 py-0.5 text-[11.5px] transition-colors ${kinds.includes(k) ? "border-info/60 bg-info/10 text-info" : "border-rim text-ghost hover:text-bright"}`}>
            {KIND_LABEL[k]}
          </button>
        ))}
        {kinds.length > 0 && <button type="button" onClick={() => setKinds([])} className="text-[11.5px] text-dim hover:text-ghost underline ml-1">Clear</button>}
        {!compact && (
          <label className="ml-auto flex items-center gap-2 text-[12px] text-ghost">
            <input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} className="accent-info" />
            Live
            {live && <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-phosphor motion-safe:animate-pulse" />}
          </label>
        )}
      </div>

      {error && <Failed message={error} retry={load} />}
      {!items && !error && <Loading what="activity" />}
      {items && (
        <ol className="rounded-xl border border-rim bg-pit/40 divide-y divide-rim/60" aria-label="Activity">
          {items.length === 0 && <li className="px-4 py-8 text-center text-[12.5px] text-ghost">Nothing here yet.</li>}
          {items.map((i) => (
            <li key={i.key} className="grid grid-cols-[88px_minmax(0,1fr)] sm:grid-cols-[110px_76px_minmax(0,1fr)] gap-x-3 px-4 py-2.5 text-[12.5px]">
              <time dateTime={i.at} title={when(i.at)} className="text-dim tabular-nums whitespace-nowrap">{ago(i.at)}</time>
              <span className={`hidden sm:block font-term text-[10.5px] uppercase tracking-[0.12em] pt-0.5 ${KIND_TONE[i.kind]}`}>{i.kind}</span>
              <div className="min-w-0">
                <div className="truncate">
                  {!userId && i.username && <><UserRef id={i.userId} username={i.username} /> <span className="text-dim">·</span> </>}
                  {i.href ? <Link href={i.href} className="text-pale hover:text-bright hover:underline">{i.title}</Link> : <span className="text-pale">{i.title}</span>}
                </div>
                {i.detail && <div className="text-[11.5px] text-dim truncate">{i.detail}</div>}
              </div>
            </li>
          ))}
        </ol>
      )}
      {next && <div className="flex justify-center"><button type="button" onClick={loadOlder} disabled={older} className={btnQuiet}>{older ? "Loading…" : "Load older"}</button></div>}
    </div>
  );
}
