"use client";
/**
 * components/ShareControls.tsx — on a shared design's page (/s/[id] or its repo page): "Embed" copies an
 * <iframe> for a course site (Verilog designs, which run in the viewer's browser); the owner can also rename
 * it, list it on /explore, and publish it as a repo at /u/<username>/<name> with a description and topics
 * (PATCH /api/share/[id], lib/repo.ts). Unlisting unpublishes. The link /s/<id> itself never changes.
 */

import { useState } from "react";
import { useRouter } from "next/navigation";
import { embedSnippet } from "@/lib/share";
import { MAX_DESC, MAX_TOPICS } from "@/lib/repo";

const btn = "px-3 py-1.5 rounded-lg border border-rim text-[11px] font-mono text-pale hover:border-phosphor/50 hover:text-phosphor transition-colors disabled:opacity-50";
const field = "w-full rounded border border-rim bg-void px-2 py-1 text-[12px] font-mono text-bright";

type Repo = { owner: string; slug: string; description: string; topics: string; published: boolean };

export default function ShareControls({ id, title, isOwner, isPublic, embeddable, repo }: {
  id: string; title: string; isOwner: boolean; isPublic: boolean; embeddable: boolean; repo?: Repo | null;
}) {
  const router = useRouter();
  const [listed, setListed] = useState(isPublic);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<Repo | null>(null);   // the publish form, when open
  const [error, setError] = useState<string | null>(null);

  const patch = async (body: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/share/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? `Couldn't save (${res.status}).`);
      setListed(data.public);
      setForm(null);
      // Publishing or renaming moves it to its repo address; unpublishing back to its link.
      const href = data.slug && data.publishedAt ? `/u/${repo?.owner}/${data.slug}` : `/s/${id}`;
      if (href !== location.pathname) router.push(href);
      else router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const embed = async () => {
    const snippet = embedSnippet(window.location.origin, id, title);
    const copied = await navigator.clipboard?.writeText(snippet).then(() => true, () => false);
    window.prompt(copied ? "Embed code copied. Paste it into your page or course site:" : "Copy this embed code into your page or course site:", snippet);
  };

  const rename = () => {
    const t = window.prompt("Rename this design:", title)?.trim();
    if (t && t !== title) patch({ title: t });
  };

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {embeddable && <button className={btn} onClick={embed}>&lt;/&gt; Embed</button>}
        {isOwner && <button className={btn} onClick={rename} disabled={busy}>Rename</button>}
        {isOwner && repo && (
          <button className={btn} disabled={busy} onClick={() => setForm(form ? null : repo)}>
            {repo.published ? "Edit repo" : "Publish as repo"}
          </button>
        )}
        {isOwner && (
          <label className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-rim text-[11px] font-mono text-pale cursor-pointer">
            <input type="checkbox" checked={listed} disabled={busy} onChange={(e) => patch({ public: e.target.checked })} className="accent-phosphor" />
            Listed on Explore
          </label>
        )}
      </div>
      {error && <p className="text-[11px] text-danger max-w-sm text-right">{error}</p>}
      {form && (
        <form className="w-full max-w-sm space-y-2 rounded-lg border border-rim bg-pit p-3 text-left"
              onSubmit={(e) => { e.preventDefault(); patch({ slug: form.slug.trim(), description: form.description, topics: form.topics }); }}>
          <label className="block text-[10px] uppercase tracking-wider text-ghost">Name (in the address)
            <input className={field} value={form.slug} maxLength={40} required pattern="[a-z0-9](?:[a-z0-9\-]*[a-z0-9])?"
                   onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase() })} />
          </label>
          <label className="block text-[10px] uppercase tracking-wider text-ghost">Description
            <input className={field} value={form.description} maxLength={MAX_DESC} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </label>
          <label className="block text-[10px] uppercase tracking-wider text-ghost">Topics (up to {MAX_TOPICS}, space separated)
            <input className={field} value={form.topics} placeholder="alu fsm uart" onChange={(e) => setForm({ ...form, topics: e.target.value })} />
          </label>
          <p className="text-[10.5px] text-ghost">Public on your profile. Add a README.md file in the Sandbox to describe it. To update the code, share the project again.</p>
          <div className="flex gap-2 justify-end">
            {repo?.published && <button type="button" className={btn} disabled={busy} onClick={() => patch({ slug: null })}>Unpublish</button>}
            <button type="submit" className={btn} disabled={busy}>{repo?.published ? "Save" : "Publish"}</button>
          </div>
        </form>
      )}
    </div>
  );
}
