"use client";
/**
 * components/RepoComments.tsx — comments on a repo (GET/POST /api/share/[id]/comments, lib/repo-comments.ts).
 * Plain text. Signed-in adults post; the author, the repo's owner or an admin can delete; anyone else can report.
 */
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import Avatar from "@/components/Avatar";
import { useAuth } from "@/hooks/useAuth";

interface Comment { id: string; body: string; createdAt: string; username: string; avatar: string | null; mine: boolean; canDelete: boolean; reported: boolean }
const MAX = 2000;

export default function RepoComments({ shareId }: { shareId: string }) {
  const { user } = useAuth();
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const url = `/api/share/${shareId}/comments`;
  const load = useCallback(() => {
    fetch(url).then((r) => (r.ok ? r.json() : null)).then((d) => setComments(d?.comments ?? [])).catch(() => setComments([]));
  }, [url]);
  useEffect(load, [load, user?.id]);

  const post = async () => {
    setBusy(true); setError(null);
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body: text }) });
    const d = await r.json().catch(() => ({}));
    if (r.ok) { setComments((c) => [...(c ?? []), d.comment]); setText(""); } else setError(d.error ?? "Couldn't post.");
    setBusy(false);
  };
  const remove = async (id: string) => {
    if (!window.confirm("Delete this comment?")) return;
    const r = await fetch(`${url}/${id}`, { method: "DELETE" });
    if (r.ok) setComments((c) => c?.filter((x) => x.id !== id) ?? null);
  };
  const report = async (id: string) => {
    const r = await fetch(`${url}/${id}/report`, { method: "POST" });
    if (r.ok) setComments((c) => c?.map((x) => (x.id === id ? { ...x, reported: true } : x)) ?? null);
  };

  return (
    <section className="space-y-3" aria-label="Comments">
      <h2 className="text-[11px] font-mono uppercase tracking-wider text-ghost">Comments {comments ? `· ${comments.length}` : ""}</h2>
      {comments?.length === 0 && <p className="text-[12px] text-dim">No comments yet.</p>}
      <ul className="space-y-2">
        {comments?.map((c) => (
          <li key={c.id} className="rounded-lg border border-rim bg-pit p-3">
            <div className="flex items-center gap-2 text-[11px] font-mono text-dim">
              <Avatar value={c.avatar} seed={c.username} size={16} />
              <span className="text-ghost">{c.username}</span>
              <span>{new Date(c.createdAt).toLocaleDateString()}</span>
              <span className="ml-auto flex gap-3">
                {c.canDelete && <button onClick={() => remove(c.id)} className="hover:text-danger">Delete</button>}
                {user && !c.mine && <button onClick={() => report(c.id)} disabled={c.reported} className="hover:text-warn disabled:opacity-60">{c.reported ? "Reported" : "Report"}</button>}
              </span>
            </div>
            <p className="mt-1 text-[12.5px] text-pale whitespace-pre-wrap break-words">{c.body}</p>
          </li>
        ))}
      </ul>
      {!user ? (
        <p className="text-[12px] text-dim"><Link href="/login" className="text-phosphor hover:underline">Sign in</Link> to comment.</p>
      ) : user.minor ? (
        <p className="text-[12px] text-dim">Comments are for learners 18 and over.</p>
      ) : (
        <div className="space-y-2">
          <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={MAX} rows={3} aria-label="Write a comment"
                    placeholder="Ask a question, suggest a fix, say what you learned…"
                    className="w-full rounded-lg border border-rim bg-void px-3 py-2 text-[12.5px] text-bright resize-y" />
          {error && <p className="text-[11px] text-danger">{error}</p>}
          <button onClick={post} disabled={busy || !text.trim()} className="px-3 py-1.5 rounded-lg border border-phosphor/50 text-[11px] font-mono text-phosphor hover:bg-phosphor/10 disabled:opacity-50">
            Comment
          </button>
        </div>
      )}
    </section>
  );
}
