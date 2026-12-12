"use client";
/**
 * components/admin/ContentAdmin.tsx — take down what people publish (GET/PATCH /api/admin/content): hide or
 * restore repos and IP blocks, revoke or restore certificates (admins only). Every change needs a reason.
 */
import Link from "next/link";
import { useEffect, useState } from "react";
import { Chip, ConfirmAction, Failed, Loading, Segmented, UserRef, ago, btnDanger, btnQuiet, field, getJson, sendJson } from "./ui";

type Kind = "repo" | "ip" | "cert";
interface Item { id: string; title: string; href: string; removedAt: string | null; removedReason: string | null; owner: { id: string; username: string }; stars?: number; updatedAt?: string; issuedAt?: string }

export default function ContentAdmin({ canCerts }: { canCerts: boolean }) {
  const [kind, setKind] = useState<Kind>("repo");
  const [status, setStatus] = useState<"all" | "removed">("all");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [pending, setPending] = useState<{ item: Item; action: "hide" | "revoke" | "restore" } | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => { const t = setTimeout(() => setQuery(q.trim()), 250); return () => clearTimeout(t); }, [q]);
  useEffect(() => {
    let on = true;
    setItems(null); setError(null);
    getJson<{ items: Item[] }>(`/api/admin/content?kind=${kind}&q=${encodeURIComponent(query)}${status === "removed" ? "&status=removed" : ""}`)
      .then((d) => on && setItems(d.items), (e) => on && setError(e.message));
    return () => { on = false; };
  }, [kind, query, status, reload]);

  const kinds = ([["repo", "Repos"], ["ip", "IP blocks"], ...(canCerts ? [["cert", "Certificates"]] : [])] as const) as readonly (readonly [Kind, string])[];
  const off = kind === "cert" ? "revoke" : "hide";
  const label = { hide: "Hide", revoke: "Revoke", restore: "Restore" } as const;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented label="What to search" value={kind} options={kinds} onChange={(k) => { setKind(k); setDone(null); }} />
        <Segmented label="Status" value={status} options={[["all", "All"], ["removed", kind === "cert" ? "Revoked" : "Taken down"]] as const} onChange={setStatus} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={kind === "cert" ? "Certificate id, track or @owner" : "Title, name or @owner"}
               aria-label="Search" className={`${field} max-w-xs`} />
      </div>
      {done && <p role="status" className="text-[12px] text-phosphor">{done}</p>}
      {error && <Failed message={error} />}
      {!items && !error && <Loading what="content" />}
      {items && (
        <ul className="rounded-xl border border-rim bg-pit/40 divide-y divide-rim/60">
          {items.length === 0 && <li className="px-4 py-8 text-center text-[12.5px] text-ghost">Nothing matches.</li>}
          {items.map((it) => (
            <li key={it.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 min-w-0">
                  <Link href={it.href} className="font-mono text-[13px] text-bright hover:underline truncate">{it.title}</Link>
                  {it.removedAt && <Chip tone="danger">{kind === "cert" ? "revoked" : "taken down"}</Chip>}
                </div>
                <div className="text-[11.5px] text-dim">
                  by <UserRef id={it.owner.id} username={it.owner.username} />
                  {it.stars !== undefined && <> · ★ {it.stars}</>}
                  {(it.updatedAt || it.issuedAt) && <> · {ago(it.updatedAt ?? it.issuedAt)}</>}
                  {it.removedReason && <> · <span className="text-danger/90">{it.removedReason}</span></>}
                </div>
              </div>
              {it.removedAt
                ? <button type="button" className={btnQuiet} onClick={() => setPending({ item: it, action: "restore" })}>Restore</button>
                : <button type="button" className={btnDanger} onClick={() => setPending({ item: it, action: off })}>{label[off]}</button>}
            </li>
          ))}
        </ul>
      )}

      <ConfirmAction
        open={!!pending}
        title={pending ? `${label[pending.action]} ${pending.item.title}?` : ""}
        body={pending?.action === "restore" ? "It becomes visible again where it was before."
          : kind === "cert" ? "The certificate page will say it was revoked, and it disappears from their profile."
          : "Everyone but the owner and staff will get “not found”. The owner sees your reason."}
        confirm={pending ? label[pending.action] : ""}
        danger={pending?.action !== "restore"}
        reason={{ label: "Reason (shown to the owner, kept in the audit trail)", placeholder: "e.g. Copied from another learner's repo" }}
        onClose={() => setPending(null)}
        onConfirm={async (reason) => {
          const r = await sendJson("/api/admin/content", { kind, id: pending!.item.id, action: pending!.action, reason });
          if (!r.ok) return r.error ?? "That didn't work.";
          setDone(`${label[pending!.action]}: ${pending!.item.title}`);
          setReload((n) => n + 1);
          return null;
        }}
      />
    </div>
  );
}
