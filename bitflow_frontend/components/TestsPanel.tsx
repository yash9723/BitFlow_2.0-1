"use client";
/**
 * components/TestsPanel.tsx — a project's regression suite: named testbenches, run together against
 * the design in the editor (in the browser, lib/sim/browser-sim.ts), with each run's results kept
 * (app/api/projects/[id]/tests/**) and shown across runs. A test that newly fails says which run it
 * broke in, and which saved version that run was on (lib/regression.ts).
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { runPreferBrowser } from "@/lib/sim/browser-sim";
import { buildMatrix, failureSummary, firstBreak, sentinelPassed, type RunRow } from "@/lib/regression";
import type { TestbenchLanguage } from "@/lib/types";

interface TestCase { id: string; name: string; testbenchCode: string; testbenchLanguage: string }
interface Version { id: string; createdAt: string; message: string | null }

interface Props {
  isOpen: boolean;
  onClose: () => void;
  projectId: string | null;
  /** The design as simulated (all files combined), its main file (to match a saved version), and data files. */
  design: string;
  designCode: string;
  files?: Record<string, string>;
  /** The testbench in the editor (to add as a test), and a way to load a test's testbench there. */
  testbench: string;
  testbenchLanguage: string;
  onLoadTestbench: (code: string) => void;
}

const btn = "px-2.5 py-1 rounded border border-rim/60 text-[12px] text-ghost hover:text-bright hover:border-rim disabled:opacity-40";
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export default function TestsPanel({ isOpen, onClose, projectId, design, designCode, files, testbench, testbenchLanguage, onLoadTestbench }: Props) {
  const [tests, setTests] = useState<TestCase[]>([]);
  const [runs, setRuns] = useState<RunRow[]>([]);
  const [versions, setVersions] = useState<Version[]>([]);
  const [name, setName] = useState("");
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!projectId) return;
    const [t, v] = await Promise.all([
      fetch(`/api/projects/${projectId}/tests`).then((r) => r.json()).catch(() => ({})),
      fetch(`/api/projects/${projectId}/versions`).then((r) => r.json()).catch(() => ({})),
    ]);
    if (t.error) setError(t.error);
    setTests(t.tests ?? []);
    setRuns((t.runs ?? []).map((r: RunRow & { createdAt: string }) => ({ ...r, createdAt: new Date(r.createdAt).toISOString() })));
    setVersions(v.versions ?? []);
  }, [projectId]);
  useEffect(() => { if (isOpen) { setError(null); load(); } }, [isOpen, load]);

  const matrix = useMemo(() => buildMatrix(runs), [runs]);
  const versionLabel = (id: string | null) => {
    if (!id) return "unsaved changes";
    const v = versions.find((x) => x.id === id);
    return v ? `${v.message || "saved version"}, ${new Date(v.createdAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}` : "a saved version";
  };

  async function send(url: string, method: string, body?: unknown) {
    const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error ?? `Request failed (${r.status}).`);
    return d;
  }
  const act = async (fn: () => Promise<unknown>) => { setError(null); try { await fn(); await load(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } };

  async function runAll() {
    if (!projectId || !tests.length) return;
    setError(null);
    try {
      // The run counts against the latest saved version only if the design in the editor is that version.
      let versionId: string | null = null;
      if (versions[0]) {
        const d = await fetch(`/api/projects/${projectId}/versions?v=${encodeURIComponent(versions[0].id)}`).then((r) => r.json()).catch(() => ({}));
        if (d.version?.designCode === designCode) versionId = versions[0].id;
      }
      const results = [];
      for (let i = 0; i < tests.length; i++) {
        const t = tests[i];
        setProgress(`Running ${t.name} (${i + 1} of ${tests.length})…`);
        const t0 = performance.now();
        const res = await runPreferBrowser({
          design_v: design, ...(files ? { files } : {}), testbench_v: t.testbenchCode, timeout: 30, lint: false,
          design_language: "verilog", testbench_language: (["vhdl", "python"].includes(t.testbenchLanguage) ? t.testbenchLanguage : "verilog") as TestbenchLanguage,
        }, true);
        const passed = sentinelPassed(res.success, res.stdout ?? "");
        results.push({ testCaseId: t.id, passed, durationMs: Math.round(performance.now() - t0), summary: passed ? null : failureSummary(res.success, res.stdout ?? "") });
      }
      await send(`/api/projects/${projectId}/tests/runs`, "POST", { batchId: crypto.randomUUID(), versionId, results });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setProgress(null);
    }
  }

  if (!isOpen) return null;
  const latest = matrix.batches[matrix.batches.length - 1];
  const latestRow = (id: string) => (latest ? matrix.cells.get(id)?.get(latest.id) : undefined);
  const failing = tests.filter((t) => latestRow(t.id) && !latestRow(t.id)!.passed).length;

  return (
    <div className="fixed inset-0 z-50 bg-void/80 flex items-center justify-center p-2 sm:p-4" onClick={onClose}
         role="dialog" aria-modal="true" aria-label="Regression tests">
      <div className="w-full max-w-5xl h-[88vh] flex flex-col bg-pit border border-rim rounded" onClick={(e) => e.stopPropagation()}>
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-rim">
          <div className="flex items-center gap-3">
            <span className="font-mono text-[11px] text-bright uppercase tracking-widest">Regression tests</span>
            <span className="font-mono text-[9px] text-dim">every testbench, every run, in your browser</span>
          </div>
          <button className="font-mono text-[10px] text-bright hover:underline" onClick={onClose}>Close</button>
        </div>

        <div className="flex-1 overflow-auto p-3 space-y-3 text-[13px]">
          {!projectId ? (
            <p className="text-ghost">Save this design as a project first (Projects menu). A test suite belongs to a project, so its results can be kept across versions.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <input className="w-56 rounded border border-rim/60 bg-void px-2 py-1 text-[13px] text-bright" placeholder="Name, e.g. reset and wrap" value={name}
                       onChange={(e) => setName(e.target.value)} aria-label="New test name" maxLength={80} />
                <button type="button" className={btn} disabled={!name.trim() || !testbench.trim()}
                        onClick={() => act(async () => { await send(`/api/projects/${projectId}/tests`, "POST", { name, testbenchCode: testbench, testbenchLanguage }); setName(""); })}>
                  Add the current testbench as a test
                </button>
                <span className="flex-1" />
                <button type="button" className="px-3 py-1 rounded border border-phosphor/60 bg-phosphor/10 text-phosphor hover:bg-phosphor/20 disabled:opacity-50"
                        disabled={!tests.length || !!progress} onClick={runAll}>
                  {progress ? "Running…" : `Run all ${tests.length || ""}`.trim()}
                </button>
              </div>
              {progress && <p role="status" className="text-ghost">{progress}</p>}
              {error && <p role="alert" className="text-danger">{error}</p>}
              {!progress && latest && (
                <p role="status" className={failing ? "text-danger" : "text-phosphor"}>
                  Last run {hhmm(latest.at)} on {versionLabel(latest.versionId)}: {failing ? `${failing} of ${tests.length} failing` : "all passing"}.
                </p>
              )}
              {!tests.length && <p className="text-ghost">No tests yet. Write a testbench in the editor, name it, and add it. Add one per behaviour you want to keep working.</p>}

              {tests.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="text-[12px]">
                    <thead>
                      <tr className="text-dim">
                        <th className="px-2 py-1 text-left font-normal">Test</th>
                        {matrix.batches.map((b) => <th key={b.id} className="px-1.5 py-1 font-normal tabular-nums" title={versionLabel(b.versionId)}>{hhmm(b.at)}{b.versionId ? "" : "*"}</th>)}
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {tests.map((t) => {
                        const broke = firstBreak(matrix, t.id);
                        return (
                          <tr key={t.id} className="border-t border-rim/30 align-top">
                            <td className="px-2 py-1.5">
                              <div className="text-pale">{t.name}</div>
                              {broke && (
                                <div className="text-[11px] text-danger">
                                  {broke === "never" ? "Has failed every run shown." : `Broke in the run at ${hhmm(broke.at)} (${versionLabel(broke.versionId)}).`}
                                  {latestRow(t.id)?.summary ? ` ${latestRow(t.id)!.summary}` : ""}
                                </div>
                              )}
                            </td>
                            {matrix.batches.map((b) => {
                              const r = matrix.cells.get(t.id)?.get(b.id);
                              return (
                                <td key={b.id} className="px-1.5 py-1.5 text-center" title={r ? (r.passed ? "Passed" : r.summary ?? "Failed") : "Not run"}>
                                  {r ? <span className={r.passed ? "text-phosphor" : "text-danger font-bold"} aria-label={r.passed ? "passed" : "failed"}>{r.passed ? "✓" : "✗"}</span> : <span className="text-dim">·</span>}
                                </td>
                              );
                            })}
                            <td className="px-2 py-1 whitespace-nowrap">
                              <button type="button" className="text-info hover:underline" onClick={() => { onLoadTestbench(t.testbenchCode); onClose(); }}>Open</button>
                              {" · "}
                              <button type="button" className="text-ghost hover:text-bright" disabled={!testbench.trim()}
                                      onClick={() => act(() => send(`/api/projects/${projectId}/tests/${t.id}`, "PATCH", { testbenchCode: testbench }))}>Replace with current</button>
                              {" · "}
                              <button type="button" className="text-ghost hover:text-danger"
                                      onClick={() => { if (window.confirm(`Remove the test "${t.name}" and its results?`)) act(() => send(`/api/projects/${projectId}/tests/${t.id}`, "DELETE")); }}>Remove</button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {matrix.batches.some((b) => !b.versionId) && <p className="mt-1 text-[11px] text-dim">* run on unsaved changes</p>}
                </div>
              )}
              <p className="text-[12px] text-dim">Each test passes when its testbench prints ALL TESTS PASSED, or no FAIL line. &quot;Open&quot; loads a test&apos;s testbench into the editor, where the Debugger tab can step through it.</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
