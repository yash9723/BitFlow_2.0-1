"use client";
/**
 * app/tokens/page.tsx — personal access tokens (lib/api-tokens.ts) for the `bitflow` CLI and CI, how to use them,
 * and your recent check runs (lib/checks.ts).
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import PixelLoader from "@/components/pixel/PixelLoader";
import { EXTENSIONS } from "@/lib/downloads";
import { CLI } from "@/lib/site";
import { SCOPES, SCOPE_LABEL, type Scope } from "@/lib/token-scopes";

type Token = { id: string; name: string; prefix: string; scopes: string; createdAt: string; lastUsedAt: string | null; revokedAt: string | null };
type Run = { id: string; source: string; status: string; createdAt: string };

const json = async (r: Response) => { const b = await r.json().catch(() => ({})); if (!r.ok) throw new Error(b.error ?? `Request failed (${r.status}).`); return b; };
const when = (s: string | null) => (s ? new Date(s).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "never");
const STATUS: Record<string, string> = { pass: "text-phosphor", fail: "text-danger", error: "text-danger", running: "text-ghost" };

const MANIFEST = `{
  "sources": ["rtl/fifo.v"],
  "tests": [{ "name": "basic", "testbench": "tb/fifo_tb.v" }],
  "checks": { "sta": { "clockPeriodNs": 10, "clock": "clk" } }
}`;

export default function TokensPage() {
  const [tokens, setTokens] = useState<Token[] | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [name, setName] = useState("");
  const [scopes, setScopes] = useState<Scope[]>(["checks", "ip"]);
  const [fresh, setFresh] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    Promise.all([fetch("/api/tokens").then(json), fetch("/api/checks").then(json)])
      .then(([t, c]) => { setTokens(t.tokens); setRuns(c.runs); })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);
  useEffect(() => { load(); }, [load]);

  async function make() {
    setBusy(true); setError(null);
    try {
      const b = await json(await fetch("/api/tokens", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, scopes }) }));
      setFresh(b.token); setName(""); load();
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  }
  async function revoke(t: Token) {
    if (!window.confirm(`Revoke "${t.name}"? Anything using it stops working at once.`)) return;
    await fetch(`/api/tokens/${t.id}`, { method: "DELETE" }).then(json).catch((e) => setError(String(e)));
    load();
  }

  if (!tokens) return error ? <p className="text-[13px] text-danger" role="alert">{error}</p> : <PixelLoader />;
  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-serif text-3xl">Tokens and the CLI</h1>
        <p className="text-[13px] text-ghost mt-2 max-w-2xl">
          Run your project&apos;s checks on BitFlow from a terminal or CI: lint, every testbench, clock-domain crossings,
          synthesis, Sky130 timing and equivalence to a reference, with each finding at its file and line.
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="text-[11px] uppercase tracking-wider text-ghost">Your tokens</h2>
        <div className="flex flex-wrap gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Name, e.g. my-fifo repo" aria-label="Token name"
                 className="w-64 rounded border border-rim bg-void px-2 py-1 text-[13px] text-bright" />
          <button onClick={make} disabled={busy || !name.trim() || !scopes.length} className="px-3 py-1 rounded-lg border border-phosphor/50 text-phosphor text-[12px] hover:bg-phosphor/10 disabled:opacity-40">
            Make a token
          </button>
        </div>
        <fieldset className="flex flex-wrap gap-x-5 gap-y-1.5 text-[12px] text-ghost">
          <legend className="sr-only">What the token may do</legend>
          {SCOPES.map((s) => (
            <label key={s} className="flex items-center gap-1.5">
              <input type="checkbox" checked={scopes.includes(s)} className="accent-phosphor"
                     onChange={(e) => setScopes((cur) => (e.target.checked ? [...cur, s] : cur.filter((x) => x !== s)))} />
              {SCOPE_LABEL[s]}
            </label>
          ))}
        </fieldset>
        <p className="text-[12px] text-dim">For the VS Code, JetBrains, Neovim and browser extensions, tick learn, simulate, submit and formal.</p>
        {fresh && (
          <div className="border border-phosphor/40 rounded-lg p-3 space-y-2" role="status">
            <p className="text-[12px] text-pale">Copy it now: it won&apos;t be shown again. Treat it like a password: it can do what you ticked, as you.</p>
            <input readOnly value={fresh} onFocus={(e) => e.target.select()} aria-label="Your new token"
                   className="w-full font-mono text-[12px] bg-void border border-rim rounded px-2 py-1 text-bright" />
          </div>
        )}
        {error && <p className="text-[12px] text-danger" role="alert">{error}</p>}
        <ul className="text-[13px] space-y-1.5">
          {tokens.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-3">
              <span className="text-pale">{t.name}</span>
              <span className="font-mono text-[11px] text-dim">{t.prefix}…</span>
              <span className="text-[11px] text-dim">{t.scopes.split(" ").join(", ")}</span>
              <span className="text-[11px] text-dim">last used {when(t.lastUsedAt)}</span>
              {t.revokedAt ? <span className="text-[11px] text-danger">revoked</span>
                : <button onClick={() => revoke(t)} className="text-[12px] text-ghost hover:text-danger">Revoke</button>}
            </li>
          ))}
          {!tokens.length && <li className="text-[12px] text-dim">No tokens yet.</li>}
        </ul>
      </section>

      <section className="space-y-2 text-[13px]">
        <h2 className="text-[11px] uppercase tracking-wider text-ghost">Using the CLI</h2>
        <p className="text-ghost">Put a <span className="font-mono text-pale">bitflow.json</span> in your repo. lint, cdc and synth run unless set to false; sta and equivalence run when given.</p>
        <pre className="bg-void border border-rim rounded-lg p-3 text-[12px] font-mono text-pale overflow-x-auto">{MANIFEST}</pre>
        <pre className="bg-void border border-rim rounded-lg p-3 text-[12px] font-mono text-pale overflow-x-auto">{`${CLI} login
${CLI} check --junit bitflow-junit.xml`}</pre>
        <p className="text-ghost">In CI, set <span className="font-mono text-pale">BITFLOW_TOKEN</span> as a secret instead of logging in. On GitHub, the <a href="https://github.com/yash9723/bitflow-check" className="underline underline-offset-2 hover:text-bright">BitFlow check</a> action (<span className="font-mono text-pale">uses: yash9723/bitflow-check@v1</span>) does this for you: findings appear as annotations on the pull request, and the pull request gets one comment with the change against its base branch. The exit code is 0 when everything passes, 1 when a check fails, and 2 when a check couldn&apos;t run.</p>
      </section>

      <section className="space-y-2 text-[13px]">
        <h2 className="text-[11px] uppercase tracking-wider text-ghost">Your editor and browser</h2>
        <p className="text-ghost">Extensions that use the same tokens. <Link href="/guide/editors" className="underline underline-offset-2 hover:text-bright">How to install them</Link></p>
        <ul className="space-y-1.5">
          {EXTENSIONS.map((x) => <li key={x.id} className="flex flex-wrap gap-x-3"><a href={`/downloads/${x.file}`} download className="text-info hover:underline">{x.name}</a><span className="text-ghost">{x.about}</span></li>)}
        </ul>
      </section>

      {runs.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-[11px] uppercase tracking-wider text-ghost">Recent check runs</h2>
          <ul className="text-[13px] space-y-1">
            {runs.map((r) => (
              <li key={r.id} className="flex flex-wrap gap-3">
                <Link href={`/checks/${r.id}`} aria-label={`Check run ${r.id}, ${r.status}`} className="font-mono text-info hover:underline">{r.id}</Link>
                <span className={STATUS[r.status] ?? "text-ghost"}>{r.status}</span>
                <span className="text-dim text-[12px]">{r.source}, {when(r.createdAt)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
