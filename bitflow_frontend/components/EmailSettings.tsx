"use client";
/**
 * components/EmailSettings.tsx — /settings/notifications: email (GET/PUT/PATCH/DELETE /api/email, lib/email.ts):
 * the address, its confirmation, and the weekly digest / daily summary / streak reminder switches. Hidden until
 * email is set up on the site, and for under-18s (email is adults only).
 */
import { useEffect, useState } from "react";
import { SettingBlock, SettingRow, SettingsGroup, buttonClass, fieldClass } from "@/components/settings/ui";
import LogicToggle from "@/components/signal/LogicToggle";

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
  if (!s) return null;
  if (!s.enabled || !s.allowed) return (
    <SettingsGroup id="email" title="Email messages">
      <SettingBlock>
        <p className="text-[12px] text-ghost">{!s.enabled ? "Email isn't switched on for BitFlow right now, so nothing is sent." : "Email messages aren't available for this account."}</p>
      </SettingBlock>
    </SettingsGroup>
  );

  const call = async (method: string, body?: object) => {
    setBusy(true);
    try {
      const r = await fetch("/api/email", { method, headers: { "content-type": "application/json" }, body: body && JSON.stringify(body) });
      return { ok: r.ok, d: await r.json().catch(() => ({})) };
    } catch { return { ok: false, d: { error: "Couldn't reach BitFlow. Check your connection and try again." } }; }
    finally { setBusy(false); }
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
    if (ok) { setS(d); setMsg(null); } else setMsg(d.error ?? "Couldn't save that change.");
  };
  const remove = async () => {
    const { ok, d } = await call("DELETE");
    if (ok) setS({ ...s, email: null, verified: false, pending: false }); else setMsg(d.error ?? "Couldn't remove the address.");
  };

  return (
    <SettingsGroup id="email" title="Email"
                   description="Used only for the messages you choose below. Every email has an unsubscribe link.">
      <SettingRow label="Address" hint={s.email ? <><span className="font-mono text-pale">{s.email}</span>{" "}{s.verified ? <span className="text-phosphor">confirmed</span> : <span className="text-warn">waiting for you to confirm</span>}</> : "No address yet."}>
        {s.email && <button onClick={remove} disabled={busy} className="text-[12px] text-ghost hover:text-danger underline">Remove my address</button>}
      </SettingRow>
      <SettingBlock>
        <form onSubmit={(e) => { e.preventDefault(); save(); }} className="flex gap-2">
          <label className="sr-only" htmlFor="email-address">Email address</label>
          <input id="email-address" type="email" required={!s.pending} value={input} onChange={(e) => setInput(e.target.value)} placeholder={s.email ? "New address" : "you@example.com"}
                 className={`${fieldClass} flex-1 min-w-0`} />
          <button disabled={busy || (!input && !s.pending)} className={`${buttonClass} border-phosphor/50 text-phosphor hover:bg-phosphor/10`}>
            {s.pending ? "Resend" : "Send link"}
          </button>
        </form>
        {msg && <p role="status" className="mt-2 text-[12px] text-dim">{msg}</p>}
      </SettingBlock>
      {s.verified ? SWITCHES.map(([k, label, hint]) => (
        <SettingRow key={k} label={label} hint={hint}>
          <LogicToggle on={s.prefs[k]} label={label} disabled={busy} onChange={() => toggle(k, !s.prefs[k])} />
        </SettingRow>
      )) : (
        <SettingBlock>
          <p className="text-[11.5px] text-ghost">Once you confirm, you get the weekly digest; the daily summary and streak reminder stay off until you switch them on.</p>
        </SettingBlock>
      )}
    </SettingsGroup>
  );
}
