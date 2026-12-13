"use client";
/**
 * components/settings/EngageSettings.tsx — two settings from the engagement layer:
 *   LeagueSetting  play in weekly leagues or leave them (/api/leagues)
 *   PushSetting    notifications on this device (Web Push via public/sw.js and /api/push), production only
 */
import { useEffect, useState } from "react";
import LogicToggle from "@/components/signal/LogicToggle";
import { SettingBlock, SettingRow, SettingsGroup } from "./ui";

export function LeagueSetting() {
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/leagues").then((r) => (r.ok ? r.json() : null)).then((d) => setOn(d ? !d.optOut : true)).catch(() => setOn(true));
  }, []);
  const toggle = async () => {
    if (on === null) return;
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/leagues", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ optOut: on }) });
      if (!res.ok) setError("Couldn't save that change."); else setOn(!on);
    } catch { setError("Couldn't reach BitFlow. Check your connection and try again."); }
    finally { setBusy(false); }
  };
  return (
    <SettingsGroup id="leagues" title="Leagues">
      <SettingRow label="Weekly leagues" hint={on === false
        ? "You're not in any league. Turn this on to join one the next time you earn XP."
        : "Your weekly XP and rank are shown to the others in your league of up to 30. Under-18s and private profiles appear as \"a learner\"."}>
        <LogicToggle on={!!on} onChange={toggle} label="Weekly leagues" disabled={busy || on === null} />
      </SettingRow>
      {error && <SettingBlock><p role="alert" className="text-[12px] text-danger">{error}</p></SettingBlock>}
    </SettingsGroup>
  );
}

const keyBytes = (b64u: string) => {
  const raw = atob(b64u.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (b64u.length % 4)) % 4));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

export function PushSetting() {
  const [state, setState] = useState<"loading" | "unsupported" | "off-server" | "dev" | "ready">("loading");
  const [on, setOn] = useState(false);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") { setState("dev"); return; }
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) { setState("unsupported"); return; }
    (async () => {
      const cfg = await fetch("/api/push").then((r) => r.json()).catch(() => ({ off: true }));
      if (!cfg.publicKey) { setState("off-server"); return; }
      setKey(cfg.publicKey);
      const reg = await navigator.serviceWorker.getRegistration();
      setOn(!!(await reg?.pushManager.getSubscription()) && Notification.permission === "granted");
      setState("ready");
    })().catch(() => setState("unsupported"));
  }, []);

  const toggle = async () => {
    setBusy(true); setError(null);
    try {
      const reg = await navigator.serviceWorker.register("/sw.js").then(() => navigator.serviceWorker.ready);
      if (on) {
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await fetch("/api/push", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
          await sub.unsubscribe();
        }
        setOn(false);
        return;
      }
      if ((await Notification.requestPermission()) !== "granted") { setError("Your browser blocked notifications for BitFlow. Allow them in its site settings, then try again."); return; }
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
      const res = await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
      if (!res.ok) {
        await sub.unsubscribe().catch(() => {});
        setError((await res.json().catch(() => ({}))).error ?? "Couldn't switch notifications on.");
        return;
      }
      setOn(true);
    } catch { setError("Couldn't change notifications on this device."); }
    finally { setBusy(false); }
  };

  const hint = {
    loading: "Checking this device…",
    unsupported: "This browser can't receive notifications from websites.",
    "off-server": "Notifications aren't available on BitFlow yet.",
    dev: "Notifications work on the live site only.",
    ready: on
      ? "On for this device: streak reminders, league results and contest starts. Switching off deletes this device's push address."
      : "Get a streak reminder, your league result and contest starts on this device. Under-18s need a parent's consent first.",
  }[state];

  return (
    <SettingsGroup id="push" title="On this device">
      <SettingRow label="Notifications" hint={hint}>
        <LogicToggle on={on} onChange={toggle} label="Notifications on this device" disabled={busy || state !== "ready"} />
      </SettingRow>
      {error && <SettingBlock><p role="alert" className="text-[12px] text-danger">{error}</p></SettingBlock>}
    </SettingsGroup>
  );
}
