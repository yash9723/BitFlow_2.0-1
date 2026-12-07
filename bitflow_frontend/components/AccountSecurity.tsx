"use client";
/**
 * components/AccountSecurity.tsx — /settings/account: connected Google/GitHub accounts, change
 * password, and a one-time recovery code for resetting a forgotten password at /reset-password.
 * Accounts made by Google/GitHub sign-in have no password, so they only see the first part.
 */

import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { SettingBlock, SettingRow, SettingsGroup, buttonClass, fieldClass } from "@/components/settings/ui";

const PROVIDER_LABEL: Record<string, string> = { google: "Google", github: "GitHub" };
/** ?error= codes from /api/auth/oauth/<provider>/callback when connecting. */
const LINK_ERRORS: Record<string, string> = {
  taken: "That account is already connected to a different BitFlow user.",
  already: "You already have one of those connected. Disconnect it first.",
  cancelled: "Connecting was cancelled.",
  state: "That took too long or was started in another browser. Please try again.",
  provider: "We couldn't reach the provider. Please try again.",
  disabled: "That option isn't available right now.",
};

function ConnectedAccounts() {
  const { user, checkSession } = useAuth();
  const [providers, setProviders] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/auth/oauth").then((r) => r.json()).then((d) => setProviders(d.providers ?? [])).catch(() => {});
    // Coming back from connecting: say how it went, then tidy the URL.
    const q = new URLSearchParams(window.location.search);
    const linked = q.get("linked"), error = q.get("error");
    if (linked) setMsg({ ok: true, text: `${PROVIDER_LABEL[linked] ?? linked} connected. You can sign in with it now.` });
    else if (error) setMsg({ ok: false, text: LINK_ERRORS[error] ?? "That didn't work. Please try again." });
    if (linked || error) window.history.replaceState(null, "", window.location.pathname + "#connected");
  }, []);

  const connected = user?.oauth ?? [];
  const shown = [...new Set([...providers, ...connected])];
  if (!user || shown.length === 0) return null;
  const onlyWay = (p: string) => !user.hasPassword && connected.length === 1 && connected[0] === p;

  const disconnect = async (p: string) => {
    setBusy(true); setMsg(null);
    try {
      const res = await fetch(`/api/auth/oauth/${p}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setMsg({ ok: false, text: data.error ?? "That didn't work." });
      else { setMsg({ ok: true, text: `${PROVIDER_LABEL[p] ?? p} disconnected.` }); await checkSession(); }
    } finally { setBusy(false); }
  };

  return (
    <SettingsGroup id="connected" title="Connected accounts" description="Sign in with Google or GitHub as well as, or instead of, a password.">
      {shown.map((p) => (
        <SettingRow key={p} label={PROVIDER_LABEL[p] ?? p} hint={connected.includes(p) ? (onlyWay(p) ? "Connected. It is your only way to sign in." : "Connected") : "Not connected"}>
          {connected.includes(p) ? (
            <button type="button" disabled={busy || onlyWay(p)} onClick={() => disconnect(p)}
                    title={onlyWay(p) ? "It's your only way to sign in" : undefined}
                    className={`${buttonClass} border-rim text-ghost hover:text-danger hover:border-danger/50 disabled:hover:text-ghost disabled:hover:border-rim`}>
              Disconnect
            </button>
          ) : providers.includes(p) ? (
            <a href={`/api/auth/oauth/${p}?link=1`} className={`${buttonClass} border-phosphor/40 text-phosphor hover:bg-phosphor/10`}>Connect</a>
          ) : null}
        </SettingRow>
      ))}
      {(!user.hasPassword || msg) && (
        <SettingBlock className="space-y-1">
          {!user.hasPassword && <p className="text-[11.5px] text-dim">You sign in with {connected.map((p) => PROVIDER_LABEL[p] ?? p).join(" or ")}; this account has no password.</p>}
          {msg && <p role="status" className={`text-[11.5px] ${msg.ok ? "text-phosphor" : "text-danger"}`}>{msg.text}</p>}
        </SettingBlock>
      )}
    </SettingsGroup>
  );
}

const button = "w-full py-1.5 rounded-lg border text-[11px] font-semibold uppercase tracking-wider transition-colors disabled:opacity-50";

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data;
}

export default function AccountSecurity() {
  const { user } = useAuth();
  const [hasCode, setHasCode] = useState<boolean | null>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [codePw, setCodePw] = useState("");
  const [codeMsg, setCodeMsg] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/auth/recovery-code").then((r) => r.json()).then((d) => setHasCode(!!d.hasCode)).catch(() => {});
  }, []);

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    if (next !== confirm) { setPwMsg({ ok: false, text: "The new passwords don't match." }); return; }
    setBusy(true);
    try {
      await post("/api/auth/change-password", { currentPassword: current, newPassword: next });
      setPwMsg({ ok: true, text: "Password changed. Other devices were signed out." });
      setCurrent(""); setNext(""); setConfirm("");
    } catch (err) {
      setPwMsg({ ok: false, text: (err as Error).message });
    } finally { setBusy(false); }
  };

  const generate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCodeMsg(null); setBusy(true);
    try {
      const d = await post("/api/auth/recovery-code", { currentPassword: codePw });
      setCode(d.code); setHasCode(true); setCodePw(""); setCopied(false);
    } catch (err) {
      setCodeMsg((err as Error).message);
    } finally { setBusy(false); }
  };

  return (
    <div id="security" className="space-y-6">
      <ConnectedAccounts />

      {user?.hasPassword !== false && (<>
      <SettingsGroup id="password" title="Password" description="Changing it signs you out on your other devices.">
        <SettingBlock>
          <form onSubmit={changePassword} className="space-y-3">
            <div className="grid sm:grid-cols-3 gap-2">
              <input type="password" autoComplete="current-password" placeholder="Current password" aria-label="Current password"
                     className={fieldClass} value={current} onChange={(e) => setCurrent(e.target.value)} required />
              <input type="password" autoComplete="new-password" placeholder="New (8+ characters)" aria-label="New password"
                     className={fieldClass} value={next} onChange={(e) => setNext(e.target.value)} minLength={8} required />
              <input type="password" autoComplete="new-password" placeholder="Repeat new password" aria-label="Repeat new password"
                     className={fieldClass} value={confirm} onChange={(e) => setConfirm(e.target.value)} minLength={8} required />
            </div>
            <div className="flex items-center gap-3">
              <button type="submit" disabled={busy} className={`${buttonClass} border-rim text-pale hover:text-bright hover:border-ghost`}>Change password</button>
              {pwMsg && <p role="status" className={`text-[11.5px] ${pwMsg.ok ? "text-phosphor" : "text-danger"}`}>{pwMsg.text}</p>}
            </div>
          </form>
        </SettingBlock>
      </SettingsGroup>

      <SettingsGroup id="recovery" title="Recovery code"
                     description={hasCode === false
                       ? <span className="text-warn">You have no recovery code. Without one, a forgotten password can&apos;t be reset.</span>
                       : "It resets a forgotten password once. Making a new one replaces the old one."}>
        <SettingBlock>
          <form onSubmit={generate} className="flex flex-col sm:flex-row gap-2">
            <input type="password" autoComplete="current-password" placeholder="Confirm your password" aria-label="Confirm your password"
                   className={`${fieldClass} sm:max-w-xs`} value={codePw} onChange={(e) => setCodePw(e.target.value)} required />
            <button type="submit" disabled={busy} className={`${buttonClass} border-phosphor/40 text-phosphor hover:bg-phosphor/10`}>
              {hasCode ? "Make a new recovery code" : "Make a recovery code"}
            </button>
          </form>
          {codeMsg && <p role="status" className="mt-2 text-[11.5px] text-danger">{codeMsg}</p>}
        </SettingBlock>
      </SettingsGroup>
      </>)}

      {code && (
        <div role="dialog" aria-modal="true" aria-label="Your recovery code"
             className="fixed inset-0 z-50 bg-void/80 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-pit border border-rim rounded-xl p-5 space-y-3">
            <div className="text-[12px] font-bold text-bright">Save your recovery code</div>
            <p className="text-[11px] text-ghost">
              This is the only time it&apos;s shown. Keep it somewhere safe, such as a password manager.
              With it you can set a new password at <span className="text-pale">Forgot password?</span> on the login page.
            </p>
            <div className="font-mono text-lg text-phosphor text-center tracking-widest bg-void border border-rim rounded py-3 select-all">{code}</div>
            <div className="flex gap-2">
              <button className={`${button} border-rim text-pale hover:text-bright`}
                      onClick={() => navigator.clipboard?.writeText(code).then(() => setCopied(true), () => setCopied(false))}>
                {copied ? "Copied" : "Copy"}
              </button>
              <button className={`${button} border-phosphor/40 text-phosphor hover:bg-phosphor/10`} onClick={() => setCode(null)}>
                I&apos;ve saved it
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
