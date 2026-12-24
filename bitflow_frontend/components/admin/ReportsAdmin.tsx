"use client";
/**
 * components/admin/ReportsAdmin.tsx — reported repos, shared designs and profiles (/api/admin/reports).
 * Keep closes the reports; Remove unlists a design, makes a profile private or takes a tile off the Living Chip. Bans are on the Users tab.
 */
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Failed, Loading, ago, getJson } from "./ui";

interface Row { kind: "design" | "user" | "tile"; ref: string; count: number; reasons: string[]; last: string; title: string; owner: string | null; href: string | null }

export default function ReportsAdmin() {
  const [data, setData] = useState<{ hideAt: number; reports: Row[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    setError(null);
    getJson<{ hideAt: number; reports: Row[] }>("/api/admin/reports").then(setData, (e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  const act = async (r: Row, action: "keep" | "remove") => {
    if (action === "remove" && !window.confirm(r.kind === "tile" ? `Take "${r.title}" off the Living Chip?` : r.kind === "design" ? `Unlist and unpublish "${r.title}"?` : `Make ${r.title}'s profile private?`)) return;
    const res = await fetch("/api/admin/reports", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: r.kind, ref: r.ref, action }) });
    if (res.ok) load(); else setError((await res.json().catch(() => ({}))).error ?? "Failed.");
  };

  return (
    <div className="space-y-3 font-mono text-[12px]">
      <p className="text-dim">Open reports on repos, shared designs, public profiles and Living Chip tiles. {data?.hideAt ?? 3} hide an item from everyone but its owner until you keep or remove it.</p>
      {error && <Failed message={error} retry={load} />}
      {!data && !error && <Loading what="reports" />}
      {data?.reports.length === 0 && <p className="text-dim">Nothing reported.</p>}
      {data?.reports.map((r) => (
        <div key={`${r.kind}:${r.ref}`} className={`border rounded p-2 ${r.count >= data.hideAt ? "border-danger/30 bg-danger/5" : "border-rim/40"}`}>
          <div className="flex flex-wrap items-center gap-2 text-dim">
            <span className="uppercase text-ghost">{r.kind === "tile" ? "Chip tile" : r.kind === "design" ? "Design" : "Profile"}</span>
            {r.href ? <Link href={r.href} className="text-info hover:underline">{r.title}</Link> : <span>{r.title}</span>}
            {r.kind !== "user" && r.owner && <span>by {r.owner}</span>}
            <span className="text-warn">{r.count} report{r.count === 1 ? "" : "s"}</span>
            {r.count >= data.hideAt && <span className="text-danger">hidden</span>}
            <span>{ago(r.last)}</span>
            <span className="ml-auto flex gap-1">
              <button onClick={() => act(r, "keep")} className="px-2 py-0.5 rounded border border-rim hover:text-bright">Keep</button>
              <button onClick={() => act(r, "remove")} className="px-2 py-0.5 rounded border border-danger/40 text-danger hover:bg-danger/10">Remove</button>
            </span>
          </div>
          {r.reasons.length > 0 && <ul className="mt-1 text-[11px] text-pale list-disc pl-4">{r.reasons.map((x, i) => <li key={i} className="break-words">{x}</li>)}</ul>}
        </div>
      ))}
    </div>
  );
}

interface CommentRow { id: string; body: string; hidden: boolean; reports: number; createdAt: string; username: string; href: string }

/** Reported or hidden comments on repos (/api/admin/repo-comments): hide, or restore (clears its reports). */
export function RepoCommentsAdmin() {
  const [rows, setRows] = useState<CommentRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    setError(null);
    getJson<{ comments: CommentRow[] }>("/api/admin/repo-comments").then((d) => setRows(d.comments), (e) => setError(e.message));
  }, []);
  useEffect(load, [load]);
  const setHidden = async (id: string, hidden: boolean) => {
    const r = await fetch("/api/admin/repo-comments", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, hidden }) });
    if (r.ok) load(); else setError((await r.json().catch(() => ({}))).error ?? "Failed.");
  };
  return (
    <div className="space-y-3 font-mono text-[12px]">
      {error && <Failed message={error} retry={load} />}
      {!rows && !error && <Loading what="comments" />}
      {rows?.length === 0 && <p className="text-dim">No reported repo comments.</p>}
      {rows?.map((c) => (
        <div key={c.id} className={`border rounded p-2 ${c.hidden ? "border-danger/30 bg-danger/5" : "border-rim/40"}`}>
          <div className="flex flex-wrap items-center gap-2 text-dim">
            <span className="text-ghost">{c.username}</span>
            <span>on <Link href={c.href} className="text-info hover:underline">a repo</Link></span>
            <span>{ago(c.createdAt)}</span>
            {c.reports > 0 && <span className="text-warn">{c.reports} report{c.reports === 1 ? "" : "s"}</span>}
            {c.hidden && <span className="text-danger">hidden</span>}
            <button onClick={() => setHidden(c.id, !c.hidden)} className="ml-auto px-2 py-0.5 rounded border border-rim hover:text-bright">{c.hidden ? "Restore" : "Hide"}</button>
          </div>
          <p className="text-[11px] text-pale whitespace-pre-wrap break-words mt-1">{c.body}</p>
        </div>
      ))}
    </div>
  );
}
