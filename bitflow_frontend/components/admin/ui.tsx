"use client";
/** components/admin/ui.tsx — building blocks shared by the staff console sections. */
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import PixelLoader from "@/components/pixel/PixelLoader";

export function Card({ title, subtitle, action, children, className = "" }: {
  title: string; subtitle?: string; action?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section className={`rounded-xl border border-rim bg-pit/40 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-rim/70 px-5 py-3.5">
        <div>
          <h2 className="text-[14px] font-semibold text-bright">{title}</h2>
          {subtitle && <p className="text-[12px] text-ghost mt-0.5">{subtitle}</p>}
        </div>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

/** A frame for the older sections that render their own heading. */
export function Panel({ children }: { children: ReactNode }) {
  return <section className="rounded-xl border border-rim bg-pit/40 p-5">{children}</section>;
}

const TONES = { bright: "text-bright", phosphor: "text-phosphor", info: "text-info", warn: "text-warn", danger: "text-danger" };

export function Stat({ label, value, hint, tone = "bright" }: {
  label: string; value: ReactNode; hint?: ReactNode; tone?: keyof typeof TONES;
}) {
  return (
    <div className="min-w-0 px-4 py-3">
      <div className="font-term text-[10px] uppercase tracking-[0.16em] text-dim">{label}</div>
      <div className={`mt-1 font-mono text-[26px] leading-none tabular-nums ${TONES[tone]} truncate`}>{value}</div>
      {hint && <div className="mt-1 text-[11px] text-ghost">{hint}</div>}
    </div>
  );
}

/** A row of Stats with hairline dividers, like a datasheet's characteristics table. */
export function StatStrip({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 divide-x divide-y xl:divide-y-0 divide-rim/70 rounded-xl border border-rim bg-pit/40 overflow-hidden">{children}</div>;
}

export function Loading({ what }: { what: string }) {
  return <div className="py-10 flex justify-center"><PixelLoader label={`Loading ${what}…`} /></div>;
}

export function Failed({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <p role="alert" className="py-4 text-[12px] text-danger">
      {message} {retry && <button onClick={retry} className="underline text-info ml-1">Retry</button>}
    </p>
  );
}

/** fetch JSON from an admin API; throws a readable error on failure. */
export async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error ?? `Request failed (${res.status})`);
  return data as T;
}

/** PATCH/POST JSON to an admin API: { ok, error }. Never throws. */
export async function sendJson(url: string, body: unknown, method = "PATCH"): Promise<{ ok: boolean; error?: string; data?: Record<string, unknown> }> {
  try {
    const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    return res.ok ? { ok: true, data } : { ok: false, error: data?.error ?? `Failed (${res.status})` };
  } catch {
    return { ok: false, error: "Couldn't reach BitFlow. Check your connection and try again." };
  }
}

export const pct = (x: number | null | undefined) => (x == null ? "–" : `${Math.round(x * 100)}%`);

export function ago(iso: string | null | undefined): string {
  if (!iso) return "never";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 0) return `in ${Math.ceil(-s / 86400)} d`;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

export const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "–");

export const btn = "inline-flex items-center justify-center gap-1.5 rounded-md border px-3 py-1.5 text-[12px] transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info/60";
export const btnQuiet = `${btn} border-rim text-ghost hover:text-bright hover:border-ghost`;
export const btnDanger = `${btn} border-danger/50 text-danger hover:bg-danger/10`;
export const btnPrimary = `${btn} border-info/60 bg-info/10 text-info hover:bg-info/20`;
export const field = "w-full bg-void border border-rim rounded-md px-3 py-2 text-[12.5px] text-bright placeholder:text-dim focus:outline-none focus:border-info/60";

const CHIP_TONES = { dim: "border-rim text-ghost", info: "border-info/40 text-info", warn: "border-warn/40 text-warn", danger: "border-danger/40 text-danger", phosphor: "border-phosphor/40 text-phosphor" };
export function Chip({ children, tone = "dim" }: { children: ReactNode; tone?: keyof typeof CHIP_TONES }) {
  return <span className={`inline-flex items-center rounded border px-1.5 py-px font-term text-[10px] uppercase tracking-[0.1em] ${CHIP_TONES[tone]}`}>{children}</span>;
}

/** A toggle row of filter buttons. */
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-lg border border-rim bg-void p-0.5">
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}
                className={`rounded-md px-2.5 py-1 text-[12px] transition-colors ${value === v ? "bg-pit text-bright ring-1 ring-rim" : "text-ghost hover:text-bright"}`}>{text}</button>
      ))}
    </div>
  );
}

/**
 * A confirm dialog for a staff action, with an optional reason (required when `reason` is set) and extra fields.
 * Resolves through onConfirm; shows its error inline and stays open when it fails.
 */
export function ConfirmAction({ open, title, body, confirm, danger, reason, children, onConfirm, onClose }: {
  open: boolean; title: string; body?: ReactNode; confirm: string; danger?: boolean;
  reason?: { label: string; placeholder?: string };
  children?: ReactNode;
  onConfirm: (reason: string) => Promise<string | null>;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) { setText(""); setError(null); d.showModal(); }
    if (!open && d.open) d.close();
  }, [open]);

  const go = async () => {
    if (reason && text.trim().length < 3) { setError("Give a reason (at least 3 characters)."); return; }
    setBusy(true); setError(null);
    const err = await onConfirm(text.trim());
    setBusy(false);
    if (err) setError(err); else onClose();
  };

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby={`${id}-t`}
            className="w-[min(92vw,460px)] rounded-xl border border-rim bg-shaft p-0 text-bright backdrop:bg-black/60">
      <form method="dialog" onSubmit={(e) => { e.preventDefault(); void go(); }} className="p-5 space-y-4">
        <h2 id={`${id}-t`} className="text-[16px] font-semibold">{title}</h2>
        {body && <div className="text-[13px] text-ghost">{body}</div>}
        {children}
        {reason && (
          <label className="block space-y-1.5">
            <span className="text-[12px] text-pale">{reason.label}</span>
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={300} placeholder={reason.placeholder} className={`${field} resize-y`} />
          </label>
        )}
        {error && <p role="alert" className="text-[12px] text-danger">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className={btnQuiet}>Cancel</button>
          <button type="submit" disabled={busy} className={danger ? btnDanger : btnPrimary}>{busy ? "Working…" : confirm}</button>
        </div>
      </form>
    </dialog>
  );
}

/** A person's name linking to their staff page. */
export function UserRef({ id, username }: { id: string | null; username: string | null }) {
  if (!username) return <span className="text-dim">someone</span>;
  return id ? <a href={`/admin/users/${id}`} className="font-mono text-info hover:underline">@{username}</a> : <span className="font-mono text-ghost">@{username}</span>;
}
