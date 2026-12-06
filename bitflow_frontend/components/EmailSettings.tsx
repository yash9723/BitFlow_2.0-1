"use client";
/**
 * components/EmailSettings.tsx — profile settings card for email (GET/PUT/PATCH/DELETE /api/email, lib/email.ts):
 * the address, its confirmation, and the weekly digest / daily summary / streak reminder switches. Hidden until
 * email is set up on the site, and for under-18s (email is adults only).
 */
import { useEffect, useState } from "react";

type State = { enabled: boolean; allowed: boolean; email: string | null; verified: boolean; pending: boolean;
               prefs: { digest: boolean; notify: boolean; streak: boolean } };

const SWITCHES = [
  ["digest", "Weekly digest", "People you follow, your streak, new problems and contests"],
  ["notify", "Daily summary", "Stars, follows, forks and comments, once a day when there are any"],
  ["streak", "Streak reminder", "On days your daily-challenge streak would end"],
] as const;


export default function EmailSettings() {
  const [s, setS] = useState<State | null>(null);
  const [input, setInput] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/email").then((r) => (r.ok ? r.json() : null)).then(setS).catch(() => {});
  }, []);
  if (!s?.enabled || !s.allowed) return null;

  const call = async (method: string, body?: object) => {
    setBusy(true);
    const r = await fetch("/api/email", { method, headers: { "content-type": "application/json" }, body: body && JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    return { ok: r.ok, d };
  };
  const save = async () => {
    const { ok, d } = await call("PUT", input ? { email: input } : { resend: true });
    if (!ok) return setMsg(d.error ?? "Couldn't save that address.");
    setMsg(d.verified ? "That address is already confirmed."
      : d.sent === false ? "Saved, but the email couldn't be sent just now. Try Resend in a few minutes."
      : "We sent a link to that address. Open it within 24 hours to confirm.");
    setInput("");
    const g = await fetch("/api/email").then((r) => r.json()).catch(() => null);
    if (g) setS(g);
  };
  const toggle = async (k: keyof State["prefs"], on: boolean) => {
    const { ok, d } = await call("PATCH", { [k]: on });
    if (ok) setS(d);
  };
  const remove = async () => {
    if ((await call("DELETE")).ok) setS({ ...s, email: null, verified: false, pending: false });
  };

  return (
    <div className="border border-rim rounded-xl p-5 bg-pit space-y-4">
      <h2 className="text-[11px] uppercase tracking-wider text-ghost">Email</h2>
      {s.email && (
        <p className="text-[13px] text-dim">
          <span className="text-bright font-mono">{s.email}</span>{" "}
          {s.verified ? <span className="text-phosphor">confirmed</span> : <span className="text-warn">waiting for you to confirm</span>}
        </p>
      )}
      <form onSubmit={(e) => { e.preventDefault(); save(); }} className="flex gap-2">
        <label className="sr-only" htmlFor="email-address">Email address</label>
        <input id="email-address" type="email" required={!s.pending} value={input} onChange={(e) => setInput(e.target.value)} placeholder={s.email ? "New address" : "you@example.com"}
               className="flex-1 min-w-0 bg-void border border-rim rounded-md px-3 py-1.5 text-[13px] text-bright placeholder:text-ghost focus:border-phosphor/60 outline-none" />
        <button disabled={busy || (!input && !s.pending)} className="px-3 py-1.5 rounded-md border border-phosphor/50 text-[12px] text-phosphor hover:bg-phosphor/10 disabled:opacity-50">
          {s.pending ? "Resend" : "Send link"}
        </button>
      </form>
      {msg && <p role="status" className="text-[12px] text-dim">{msg}</p>}
      {s.verified && (
        <fieldset className="space-y-2">
          <legend className="sr-only">What to send</legend>
          {SWITCHES.map(([k, label, hint]) => (
            <label key={k} className="flex items-start gap-2 text-[13px] text-dim cursor-pointer">
              <input type="checkbox" className="mt-1 accent-phosphor" checked={s.prefs[k]} disabled={busy} onChange={(e) => toggle(k, e.target.checked)} />
              <span><span className="text-bright">{label}</span><br /><span className="text-[12px] text-ghost">{hint}</span></span>
            </label>
          ))}
        </fieldset>
      )}
      {s.email && (
        <button onClick={remove} disabled={busy} className="text-[12px] text-ghost hover:text-danger underline">Remove my address</button>
      )}
      <p className="text-[11px] text-ghost">
        Once you confirm, you get the weekly digest; the daily summary and streak reminder stay off until you switch them on.
        Used only for these messages, and every email has an unsubscribe link.
      </p>
    </div>
  );
}
