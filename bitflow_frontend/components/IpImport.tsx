"use client";
/** "Add to a project" on an IP block's page (POST /api/ip/[name]/import): pick one of your projects. */
import { useEffect, useState } from "react";

export default function IpImport({ name, version }: { name: string; version: string }) {
  const [projects, setProjects] = useState<{ id: string; name: string }[] | null>(null);
  const [pick, setPick] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/projects").then((r) => (r.ok ? r.json() : { projects: null })).then((d) => setProjects(d.projects)).catch(() => setProjects(null));
  }, []);
  if (projects === null) return <p className="text-[12px] text-ghost">Sign in to add it to one of your projects.</p>;
  if (!projects.length) return <p className="text-[12px] text-ghost">Save a Sandbox project first, then add this block to it.</p>;
  async function add() {
    setMsg(null);
    const r = await fetch(`/api/ip/${name}/import`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ projectId: pick, version }) });
    const d = await r.json().catch(() => ({}));
    setMsg(r.ok ? `Added ${d.added.join(", ")}. Open the project in the Sandbox to use it.` : d.error ?? "Couldn't add it.");
  }
  return (
    <div className="flex flex-wrap items-center gap-2 text-[12px]">
      <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Project" className="rounded border border-rim bg-void px-2 py-1 text-bright">
        <option value="">Choose a project…</option>
        {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <button onClick={add} disabled={!pick} className="px-3 py-1 rounded-lg border border-phosphor/50 text-phosphor hover:bg-phosphor/10 disabled:opacity-40">Add to project</button>
      {msg && <span className="text-ghost" role="status">{msg}</span>}
    </div>
  );
}
