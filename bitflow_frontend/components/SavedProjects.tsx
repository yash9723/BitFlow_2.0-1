"use client";
/**
 * components/SavedProjects.tsx — drawings and benches saved on the account: projects of a kind whose design code is JSON
 * ("circuit": components/studio/CircuitProjects.tsx, "bench": components/lab/LabBench.tsx), with their version history
 * (app/api/projects) and a share link (app/api/share).
 */

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import PixelEmpty from "@/components/pixel/PixelEmpty";

interface Listed { id: string; name: string; updatedAt: string; versions: number }
interface Version { id: string; createdAt: string; message: string | null }
export interface OpenProject { id: string; name: string }

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json" } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error ?? `Request failed (${res.status})`), { status: res.status });
  return data as T;
}

export default function SavedProjects({ kind, noun, name: suggested, json, current, setCurrent, open: openJson, undo }: {
  kind: "circuit" | "bench"; noun: string; name: string;
  /** What to save, as JSON. */
  json: () => string;
  current: OpenProject | null; setCurrent: (p: OpenProject | null) => void;
  /** Put a saved one in the editor; returns what's wrong with it, if anything. */
  open: (json: string) => string | null;
  /** How to take back opening an old version. */
  undo?: string;
}) {
  const [list, setList] = useState<Listed[] | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [name, setName] = useState(suggested);
  // A bench is named next to its code, so the name to save under follows it.
  useEffect(() => { if (kind === "bench") setName(suggested); }, [kind, suggested]);
  const [history, setHistory] = useState<Version[] | null>(null);
  const [link, setLink] = useState<string | null>(null);

  const fail = useCallback((e: unknown) => {
    if ((e as { status?: number }).status === 401) setSignedOut(true);
    else setMsg((e as Error).message);
  }, []);
  const refresh = useCallback(() => {
    api<{ projects: Listed[] }>(`/api/projects?kind=${kind}`).then((d) => setList(d.projects), fail);
  }, [fail, kind]);
  useEffect(refresh, [refresh]);
  useEffect(() => setHistory(null), [current?.id]);

  const body = () => ({ designCode: json(), testbenchCode: "" });
  const saveNew = async () => {
    setMsg(null);
    try {
      const d = await api<{ project: OpenProject }>("/api/projects", { method: "POST", body: JSON.stringify({ kind, name: name.trim() || suggested, ...body() }) });
      setCurrent({ id: d.project.id, name: d.project.name });
      setMsg(`Saved as ${d.project.name}.`);
      refresh();
    } catch (e) { fail(e); }
  };
  const save = async () => {
    if (!current) return;
    setMsg(null);
    try {
      const d = await api<{ version: string }>(`/api/projects/${current.id}`, { method: "PATCH", body: JSON.stringify({ ...body(), message: "Saved" }) });
      setMsg(d.version === "none" ? "No changes since the last save." : `Saved ${current.name}.`);
      refresh();
    } catch (e) { fail(e); }
  };
  const open = async (p: Listed) => {
    setMsg(null);
    try {
      const d = await api<{ project: { designCode: string } }>(`/api/projects/${p.id}`);
      const problem = openJson(d.project.designCode);
      if (problem) { setMsg(problem); return; }
      setCurrent({ id: p.id, name: p.name });
    } catch (e) { fail(e); }
  };
  const del = async (p: Listed) => {
    if (!window.confirm(`Delete ${p.name} and its history? This can't be undone.`)) return;
    try {
      await api(`/api/projects/${p.id}`, { method: "DELETE" });
      if (current?.id === p.id) setCurrent(null);
      refresh();
    } catch (e) { fail(e); }
  };
  const showHistory = async () => {
    if (!current) return;
    if (history) { setHistory(null); return; }
    try { setHistory((await api<{ versions: Version[] }>(`/api/projects/${current.id}/versions`)).versions); } catch (e) { fail(e); }
  };
  const restore = async (v: Version) => {
    if (!current) return;
    try {
      const d = await api<{ version: { designCode: string } }>(`/api/projects/${current.id}/versions?v=${v.id}`);
      const problem = openJson(d.version.designCode);
      if (problem) { setMsg(problem); return; }
      setCurrent(current);
      setMsg(`That version is open.${undo ? ` ${undo}` : ""} Save keeps it.`);
    } catch (e) { fail(e); }
  };
  const share = async () => {
    setMsg(null);
    try {
      const d = await api<{ url: string }>("/api/share", { method: "POST", body: JSON.stringify({ kind, title: current?.name ?? (name.trim() || suggested), ...(kind === "bench" && current ? { projectId: current.id } : {}), ...body() }) });
      const url = `${window.location.origin}${d.url}`;
      setLink(url);
      try { await navigator.clipboard.writeText(url); setMsg(`Link copied. Anyone with it can view the ${noun} and open a copy.`); }
      catch { setMsg(`Anyone with this link can view the ${noun} and open a copy:`); }
    } catch (e) { fail(e); }
  };

  const btn = "px-2 py-1 rounded border border-rim/60 text-ghost hover:text-bright";
  if (signedOut) {
    return (
      <div className="rounded-xl border border-info/30 bg-info/5 p-3 font-mono text-[11px] text-ghost">
        <Link href="/login" className="text-info underline">Sign in</Link> to save {noun}s to your account and keep their history. Your draft stays in this browser either way.
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-info/30 bg-info/5 p-3 space-y-2 font-mono text-[11px]">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-pale">{current ? `Open: ${current.name}` : "Not saved yet"}</span>
        {current && <button className={btn} onClick={save}>Save</button>}
        {current && <button className={btn} onClick={showHistory}>{history ? "Hide history" : "History"}</button>}
        <span className="text-rim">|</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} aria-label="Project name" className="w-40 bg-pit border border-rim/60 rounded px-2 py-1 text-[12px] text-pale" />
        <button className={btn} onClick={saveNew}>Save as new</button>
        <button className={btn} onClick={share} title={`A link that works however big the ${noun} is`}>Share link</button>
      </div>
      {msg && <p role="status" className="text-ghost">{msg}</p>}
      {link && <input readOnly value={link} aria-label="Share link" onFocus={(e) => e.target.select()} className="w-full bg-pit border border-rim/60 rounded px-2 py-1 text-[12px] text-pale" />}
      {history && (
        <ul className="space-y-0.5 max-h-40 overflow-auto">
          {history.map((v) => (
            <li key={v.id} className="flex items-center gap-2 text-dim">
              <span>{new Date(v.createdAt).toLocaleString()}</span><span className="text-ghost">{v.message ?? "autosave"}</span>
              <button className="text-info hover:underline" onClick={() => restore(v)}>open</button>
            </li>
          ))}
        </ul>
      )}
      {list && list.length > 0 && (
        <ul className="space-y-0.5 max-h-48 overflow-auto">
          {list.map((p) => (
            <li key={p.id} className="flex items-center gap-2">
              <button className="text-info hover:underline truncate" onClick={() => open(p)}>{p.name}</button>
              <span className="text-dim shrink-0">{new Date(p.updatedAt).toLocaleDateString()} · {p.versions} version{p.versions === 1 ? "" : "s"}</span>
              <button className="ml-auto text-dim hover:text-danger shrink-0" aria-label={`Delete ${p.name}`} onClick={() => del(p)}>delete</button>
            </li>
          ))}
        </ul>
      )}
      {list && !list.length && <PixelEmpty compact title={`No ${noun}s yet`}>Saved {noun}s show up here.</PixelEmpty>}
    </div>
  );
}
