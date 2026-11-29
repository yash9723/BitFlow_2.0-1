"use client";
/**
 * components/LayoutSection.tsx — "Place and route": the design as a real chip layout, from Verilog to GDS
 * (POST /api/layout → layout service, OpenROAD-flow-scripts on SkyWater 130 nm). Inside the ASIC panel,
 * after its pre-layout estimates. Submits once, polls the job every 2 s, then shows the layout pictures
 * OpenROAD drew, the area, timing after routing and DRC count, and a GDS download.
 */
import { useEffect, useRef, useState } from "react";
import { PixelSpinner } from "@/components/pixel/PixelLoader";

export interface Results {
  area_um2: number | null; logic_area_um2?: number | null; utilization_pct: number | null; wns_ns: number | null; tns_ns: number | null; slack_ns?: number | null;
  cells: number | null; drc_violations: number | null; core_um: number; seconds: number;
  // sign-off checks (older cached jobs lack them: shown as not checked)
  antenna_violations?: number | null; lec?: boolean | null; drc_deck_violations?: number | null; lvs?: boolean | null;
  corners?: Record<"ss" | "tt" | "ff", { setup: number; hold: number } | null> | null;
  engine?: "librelane";   // absent: OpenROAD-flow-scripts
  // LibreLane only: LanEx's fix sheet (layout/flow.py fix_sheet) and the settings this layout changed
  problems?: Problem[]; overrides?: Record<string, string | number | boolean>;
}
interface Fix { var: string; from: string | null; to: string | null; label: string; why: string | null; apply: boolean }
interface Problem { id: string; severity: "fail" | "warn"; title: string; plain: string | null; evidence: string[]; fixes: Fix[] }
// the slow corner differs by flow: ORFS's ss library vs LibreLane's (layout/flow.py CORNERS, LL_CORNERS)
const cornersOf = (r: Results): [keyof NonNullable<Results["corners"]>, string][] => [
  ["ss", r.engine === "librelane" ? "slow · 100 °C, 1.60 V" : "slow · −40 °C, 1.40 V"],
  ["tt", "typical · 25 °C, 1.80 V"], ["ff", "fast · −40 °C, 1.95 V"],
];
interface Job {
  id: string; state: "queued" | "running" | "done" | "failed"; stage: string | null; message: string | null;
  results: Results | null; position?: number | null; files?: string[]; periodNs?: number; clock?: string | null;
}

const STAGES = ["synthesis", "floorplan", "placement", "clock tree", "routing", "finishing"];
const VIEWS: [string, string][] = [
  ["final_all.webp", "Chip"], ["final_placement.webp", "Placement"], ["final_routing.webp", "Routing"],
  ["final_clocks.webp", "Clock tree"], ["final_worst_path.webp", "Worst path"], ["final_congestion.webp", "Congestion"],
  ["final_all.png", "Chip"],
];

/** A finished layout and exactly what was laid out, so the Tiny Tapeout section can use it only for that code. */
export interface Routed { results: Results; designCode: string; top: string; periodNs: number }

export default function LayoutSection({ designCode, top, clock, periodNs, language, onDone }: {
  designCode: string; top: string; clock: string | null; periodNs: number; language?: "verilog" | "vhdl";
  onDone?: (routed: Routed | null) => void;
}) {
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState("final_all.webp");
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => () => clearTimeout(timer.current), []);

  // designCode/top/periodNs are this render's: the values the layout was started with
  const poll = (id: string) => {
    timer.current = setTimeout(async () => {
      const res = await fetch(`/api/layout/${id}`).catch(() => null);
      const data = res ? await res.json().catch(() => null) : null;
      if (!res?.ok || !data) { setError(data?.error ?? "Lost touch with the layout service."); return; }
      setJob(data);
      if (data.state === "queued" || data.state === "running") poll(id);
      else if (data.state === "done" && data.results) onDone?.({ results: data.results, designCode, top, periodNs: data.periodNs ?? periodNs });
    }, 2000);
  };

  // fix-sheet changes: flow settings, and the clock period when a fix slows the clock (kept until Reset)
  const [changes, setChanges] = useState<{ ov: Record<string, string>; periodNs: number | null }>({ ov: {}, periodNs: null });

  const start = async (next = changes) => {
    clearTimeout(timer.current);
    setChanges(next);
    setError(null); setJob(null); setView("final_all.webp"); onDone?.(null);
    const res = await fetch("/api/layout", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ designCode, top, clock: clock ?? "", periodNs: next.periodNs ?? periodNs, language,
                             ...(Object.keys(next.ov).length ? { overrides: next.ov } : {}) }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    if (!res?.ok) { setError(data.error ?? "The layout couldn't start."); return; }
    setJob({ id: data.id, state: data.state, stage: null, message: null, results: null });
    poll(data.id);
  };

  const busy = job?.state === "queued" || job?.state === "running";
  const r = job?.results;
  const shown = VIEWS.filter(([f]) => job?.files?.includes(f));
  const cur = shown.some(([f]) => f === view) ? view : shown[0]?.[0];   // LibreLane has one picture, ORFS six
  const slack = r ? r.slack_ns ?? r.wns_ns : null;   // wns is 0 whenever timing is met; worst slack is the real margin
  // the headline is the typical corner; name any other corner that misses so the two never contradict
  const cornerMiss = r?.corners
    ? cornersOf(r).filter(([c]) => { const s = r.corners?.[c]; return s && (s.setup < 0 || s.hold < 0); }).map(([c]) => c === "ss" ? "slow" : c === "ff" ? "fast" : "typical").filter((n) => n !== "typical").join(" and ") || null
    : null;
  const stageIdx = job?.stage ? STAGES.indexOf(job.stage) : 0;

  return (
    <section aria-label="Place and route" className="space-y-2 rounded-lg border border-rim p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-mono text-[10px] uppercase tracking-widest text-dim">Place and route · real chip layout</h3>
          <p className="font-mono text-[11px] text-ghost">
            OpenROAD places every cell and routes every wire on SkyWater 130 nm, then checks timing with real wire delays. About a minute.
          </p>
        </div>
        <button onClick={() => start()} disabled={busy}
                className="sig-press shrink-0 px-3 py-1.5 rounded-lg bg-phosphor text-void font-mono text-[11px] font-semibold disabled:opacity-50">
          {busy ? "Laying out…" : job?.state === "done" ? "Run again" : `Lay out ${top}`}
        </button>
      </div>

      {error && <p role="alert" className="font-mono text-[11px] text-danger">{error}</p>}

      {busy && (
        <div role="status" className="space-y-1.5 font-term text-[11px]">
          {job?.state === "queued"
            ? <p className="text-ghost flex items-center gap-2"><PixelSpinner size={10} /> In the queue{job.position ? ` (position ${job.position})` : ""}…</p>
            : <ol className="flex flex-wrap gap-1.5" aria-label="Flow stages">
                {STAGES.map((s, i) => (
                  <li key={s} className={`px-2 py-0.5 rounded border ${i < stageIdx ? "border-phosphor/40 text-phosphor" : i === stageIdx ? "border-info/60 text-info" : "border-rim text-dim"}`}>
                    {i === stageIdx && <PixelSpinner size={8} className="inline-block mr-1 align-middle" />}{s}
                  </li>
                ))}
              </ol>}
        </div>
      )}

      {(Object.keys(changes.ov).length > 0 || changes.periodNs != null) && (
        <p className="font-mono text-[11px] text-warn">
          Changed settings: {[...(changes.periodNs != null ? [`clock ${changes.periodNs} ns`] : []),
                              ...Object.entries(changes.ov).map(([k, v]) => `${k} = ${v}`)].join(" · ")}{" "}
          <button onClick={() => start({ ov: {}, periodNs: null })} disabled={busy} className="underline text-ghost hover:text-bright disabled:opacity-50">
            Reset and lay out again
          </button>
        </p>
      )}

      {/* with a fix sheet, its first card says the same as the message, and more */}
      {job?.state === "failed" && !r?.problems?.length && <p role="alert" className="font-mono text-[11px] text-danger">{job.message}</p>}

      {(job?.state === "failed" || job?.state === "done") && r?.problems?.length ? (
        <FixSheet problems={r.problems} busy={busy}
                  onApply={(f, value) => {
                    if (f.var !== "CLOCK_PERIOD") return start({ ...changes, ov: { ...changes.ov, [f.var]: value } });
                    const ns = Number(value);
                    if (!Number.isFinite(ns) || ns < 1 || ns > 1000) return setError("The clock period must be between 1 and 1000 ns.");
                    start({ ...changes, periodNs: ns });
                  }} />
      ) : null}

      {job?.state === "done" && r && (
        <div className="space-y-2">
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-term text-[11px]">
            <Stat k="Cell area" v={r.area_um2 !== null ? `${r.area_um2} µm²` : "—"} />
            <Stat k="Chip" v={`${r.core_um + 20} × ${r.core_um + 20} µm`} sub={r.utilization_pct !== null ? `${r.utilization_pct}% full` : undefined} />
            <Stat k="Slack after routing · typical" v={slack != null ? `${slack} ns` : "—"}
                  tone={slack != null && slack < 0 ? "text-danger" : cornerMiss ? "text-warn" : "text-phosphor"}
                  sub={slack != null && slack < 0 ? `misses ${job.periodNs ?? periodNs} ns`
                       : cornerMiss ? `meets ${job.periodNs ?? periodNs} ns here; misses at ${cornerMiss}` : `meets ${job.periodNs ?? periodNs} ns`} />
            <Stat k="Routing DRC" v={r.drc_violations == null ? "not checked" : r.drc_violations === 0 ? "clean" : `${r.drc_violations} violations`}
                  tone={r.drc_violations == null ? "text-dim" : r.drc_violations ? "text-danger" : "text-phosphor"}
                  sub={`${r.seconds} s run`} />
          </dl>
          <SignOff r={r} />
          <div role="tablist" aria-label="Layout views" className="flex flex-wrap gap-1">
            {shown.map(([f, label]) => (
              <button key={f} role="tab" aria-selected={cur === f} onClick={() => setView(f)}
                      className={`px-2 py-0.5 rounded font-mono text-[11px] border ${cur === f ? "border-phosphor/50 text-phosphor bg-phosphor/10" : "border-rim text-ghost hover:text-bright"}`}>{label}</button>
            ))}
          </div>
          {cur && <>
            {/* eslint-disable-next-line @next/next/no-img-element -- a private, already-small image from our own route */}
            <img src={`/api/layout/${job.id}/files/${cur}`} alt={`${top}: ${VIEWS.find(([f]) => f === cur)?.[1]} view of the layout`}
                 className="w-full max-w-xl mx-auto rounded border border-rim bg-black" loading="lazy" />
          </>}
          {job.files?.includes("6_final.gds") && (
            <a href={`/api/layout/${job.id}/files/6_final.gds`} className="inline-block font-mono text-[11px] text-bright hover:underline">
              Download the GDS (open it in KLayout)
            </a>
          )}
        </div>
      )}
    </section>
  );
}

/** LanEx's reading of what went wrong: the cause in plain words, the tool's own lines, and settings to try. A fix
 *  BitFlow can run has an editable value and Apply, which lays the design out again with it (never for board entries). */
function FixSheet({ problems, busy, onApply }: { problems: Problem[]; busy: boolean; onApply: (f: Fix, value: string) => void }) {
  return (
    <div className="space-y-2">
      {problems.map((p) => (
        <div key={p.id} role={p.severity === "fail" ? "alert" : undefined} className={`space-y-1.5 rounded border px-2 py-2 font-term text-[11px] ${p.severity === "fail" ? "border-danger/40" : "border-warn/40"}`}>
          <p className={p.severity === "fail" ? "text-danger" : "text-warn"}>{p.title}</p>
          {p.plain && <p className="text-ghost">{p.plain}</p>}
          {p.evidence.length > 0 && (
            <pre className="whitespace-pre-wrap break-words rounded bg-void/60 px-2 py-1 text-dim" aria-label="From the tool's log">{p.evidence.join("\n")}</pre>
          )}
          {p.fixes.map((f) => <FixRow key={f.var} f={f} busy={busy} onApply={onApply} />)}
        </div>
      ))}
    </div>
  );
}

function FixRow({ f, busy, onApply }: { f: Fix; busy: boolean; onApply: (f: Fix, value: string) => void }) {
  const [value, setValue] = useState(f.to ?? "");
  const id = `fix-${f.var}`;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor={id} className="text-bright">{f.label}</label>
      <span className="text-dim">{f.var}{f.from != null ? ` ${f.from} →` : ""}</span>
      {f.apply ? <>
        <input id={id} value={value} onChange={(e) => setValue(e.target.value)} disabled={busy}
               className="w-28 rounded border border-rim bg-void px-1.5 py-0.5 text-bright" />
        <button onClick={() => onApply(f, value.trim())} disabled={busy || !value.trim()}
                className="sig-press px-2 py-0.5 rounded border border-phosphor/50 text-phosphor hover:bg-phosphor/10 disabled:opacity-50">Apply</button>
      </> : <span className="text-ghost">{f.to}</span>}
      {f.why && <p className="w-full text-dim">{f.why}{f.apply ? "" : " (not a setting BitFlow lets you change)"}</p>}
    </div>
  );
}

/** Sign-off: timing of the finished chip at three process corners, plus the netlist and antenna checks. */
function SignOff({ r }: { r: Results }) {
  const ns = (x: number) => `${x.toFixed(2)} ns`;
  const tone = (x: number) => (x < 0 ? "text-danger" : "text-phosphor");
  const check = (v: boolean | null | undefined, ok: string, bad: string) =>
    v == null ? <span className="text-dim">not checked</span> : v ? <span className="text-phosphor">{ok}</span> : <span className="text-danger">{bad}</span>;
  return (
    <div className="space-y-1.5 rounded border border-rim bg-void/50 px-2 py-2 font-term text-[11px]">
      <p className="text-dim uppercase">Sign-off</p>
      {r.corners ? (
        <table className="w-full text-left">
          <caption className="sr-only">Worst slack after routing at each process corner</caption>
          <thead className="text-dim"><tr><th className="font-normal">corner</th><th className="font-normal">setup slack</th><th className="font-normal">hold slack</th></tr></thead>
          <tbody>
            {cornersOf(r).map(([c, label]) => {
              const s = r.corners?.[c];
              return (
                <tr key={c}>
                  <td className="text-ghost">{label}</td>
                  {s ? <><td className={tone(s.setup)}>{ns(s.setup)}</td><td className={tone(s.hold)}>{ns(s.hold)}</td></>
                     : <td colSpan={2} className="text-dim">not checked</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : <p className="text-dim">Corner timing: not checked for this run.</p>}
      <p className="text-ghost">DRC, SkyWater rule deck ({r.engine === "librelane" ? "KLayout and Magic" : "KLayout"}): {check(r.drc_deck_violations == null ? null : r.drc_deck_violations === 0, "clean", `${r.drc_deck_violations} violations`)}</p>
      <p className="text-ghost">LVS: {check(r.lvs, "the layout matches the netlist", "the layout doesn't match the netlist")}</p>
      <p className="text-ghost">Netlist equivalence: {check(r.lec, "the routed netlist matches synthesis", "the routed netlist differs from synthesis")}</p>
      <p className="text-ghost">Antenna: {check(r.antenna_violations == null ? null : r.antenna_violations === 0, "no violations", `${r.antenna_violations} nets at risk`)}</p>
      <p className="text-dim">The flow optimised at the typical corner only, so a miss at slow or fast is a real finding: lengthen the clock or shorten the path.</p>
    </div>
  );
}

function Stat({ k, v, sub, tone = "text-bright" }: { k: string; v: string; sub?: string; tone?: string }) {
  return (
    <div className="rounded border border-rim bg-void/50 px-2 py-1.5">
      <dt className="text-dim uppercase">{k}</dt>
      <dd className={tone}>{v}</dd>
      {sub && <dd className="text-dim">{sub}</dd>}
    </div>
  );
}
