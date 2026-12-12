"use client";
/** components/admin/AuditAdmin.tsx — the audit trail with filters and paging (GET /api/admin/audit). */
import Link from "next/link";
import { useEffect, useState } from "react";
import { Failed, Loading, ago, btnQuiet, field, getJson, when } from "./ui";

interface Entry { id: string; createdAt: string; action: string; actor: string; targetId: string | null; target: string | null; detail: string | null }

const PRESETS = [["", "Everything"], ["admin.user", "Accounts"], ["admin.content", "Takedowns"], ["admin.report", "Reports"], ["admin.", "All staff"], ["account.", "Account events"]] as const;

export default function AuditAdmin() {
  const [f, setF] = useState({ actor: "", action: "", target: "" });
  const [applied, setApplied] = useState(f);
  const [rows, setRows] = useState<Entry[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const url = (before?: string) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(applied)) if (v.trim()) p.set(k, v.trim());
    if (before) p.set("before", before);
    return `/api/admin/audit?${p}`;
  };
  useEffect(() => {
    let on = true;
    setRows(null); setError(null);
    getJson<{ entries: Entry[]; next: string | null }>(url()).then((d) => { if (on) { setRows(d.entries); setNext(d.next); } }, (e) => on && setError(e.message));
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applied]);

  const more = async () => {
    if (!next) return;
    const d = await getJson<{ entries: Entry[]; next: string | null }>(url(next)).catch(() => null);
    if (d) { setRows((r) => [...(r ?? []), ...d.entries]); setNext(d.next); }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={(e) => { e.preventDefault(); setApplied(f); }} className="flex flex-wrap items-end gap-2">
        <label className="space-y-1"><span className="block text-[11px] text-dim">By (staff)</span>
          <input value={f.actor} onChange={(e) => setF({ ...f, actor: e.target.value })} placeholder="@username" className={`${field} w-40`} /></label>
        <label className="space-y-1"><span className="block text-[11px] text-dim">On (account)</span>
          <input value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })} placeholder="@username or id" className={`${field} w-44`} /></label>
        <label className="space-y-1"><span className="block text-[11px] text-dim">Action starts with</span>
          <select value={f.action} onChange={(e) => setF({ ...f, action: e.target.value })} className={`${field} w-40`}>
            {PRESETS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select></label>
        <button type="submit" className={btnQuiet}>Filter</button>
      </form>
      {error && <Failed message={error} />}
      {!rows && !error && <Loading what="the audit trail" />}
      {rows && (
        <div className="overflow-x-auto rounded-xl border border-rim bg-pit/40">
          <table className="w-full text-[12px]">
            <thead className="text-left font-term text-[10px] uppercase tracking-[0.14em] text-dim">
              <tr className="border-b border-rim/70"><th className="px-4 py-2 font-normal">When</th><th className="px-2 font-normal">Action</th><th className="px-2 font-normal">By</th><th className="px-2 font-normal">On</th><th className="px-2 font-normal">Details</th></tr>
            </thead>
            <tbody className="divide-y divide-rim/50">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-2 text-dim whitespace-nowrap" title={when(r.createdAt)}>{ago(r.createdAt)}</td>
                  <td className="px-2 font-mono text-pale whitespace-nowrap">{r.action}</td>
                  <td className="px-2 text-ghost whitespace-nowrap">{r.actor}</td>
                  <td className="px-2 whitespace-nowrap">{r.target ? <Link href={`/admin/users/${r.targetId}`} className="font-mono text-info hover:underline">@{r.target}</Link> : <span className="text-dim">{r.targetId ? r.targetId.slice(0, 8) : "–"}</span>}</td>
                  <td className="px-2 text-dim max-w-[28rem] truncate" title={r.detail ?? ""}>{r.detail}</td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={5} className="py-8 text-center text-ghost">Nothing matches.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {next && <div className="flex justify-center"><button type="button" onClick={more} className={btnQuiet}>Load older</button></div>}
      <p className="text-[11px] text-dim">Kept for a year, then deleted (lib/privacy.ts).</p>
    </div>
  );
}
