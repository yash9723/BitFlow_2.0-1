"use client";
/**
 * components/LayoutSection.tsx — "Place and route": the design as a real chip layout, from Verilog to GDS
 * (POST /api/layout → layout service, LibreLane on SkyWater 130 nm). Inside the ASIC panel, after its pre-layout
 * estimates. There is one machine: while it has someone else's layout this waits and asks again. Then it follows the job,
 * shows the area, timing after routing and checks, and keeps the pictures and the GDS in this page, because the machine
 * forgets them as soon as the next layout starts.
 */
import ChipViewer from "@/components/ChipViewer";
import dynamic from "next/dynamic";
import { PathSchematic, PathTable, type Path } from "@/components/CriticalPath";
import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { PixelSpinner } from "@/components/pixel/PixelLoader";
import { askAgain } from "@/lib/layout-poll";
import type { ParsedVcd } from "@/lib/vcd-parser";

export interface Results {
  area_um2: number | null; logic_area_um2?: number | null; utilization_pct: number | null; wns_ns: number | null; tns_ns: number | null; slack_ns?: number | null;
  cells: number | null; drc_violations: number | null; core_um: number; seconds: number;
  // sign-off checks (older cached jobs lack them: shown as not checked)
  antenna_violations?: number | null; lec?: boolean | null; drc_deck_violations?: number | null; lvs?: boolean | null;
  corners?: Record<"ss" | "tt" | "ff", { setup: number; hold: number } | null> | null;
  engine?: "librelane";   // absent: OpenROAD-flow-scripts
  // LibreLane only: LanEx's fix sheet (layout/flow.py fix_sheet) and the settings this layout changed
  problems?: Problem[]; overrides?: Record<string, string | number | boolean>;
  // LibreLane only: slack at the typical corner after each timing analysis, and the worst path after routing
  timeline?: { when: string; signoff: boolean; setup: number | null; hold: number | null }[];
  worst_path?: (Path & { budget?: Record<string, number | null> }) | null;
  sources?: Record<string, Source>;
  views?: { id: string; label: string; blurb: string | null; file: string; px: number; bbox_um: number[] | null }[];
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

const GDS_FILE = "6_final.gds";
/** Takes pieces of the finished chip to /fab, in a new tab: this one holds the layout. */
function ToFab({ url, name }: { url: string; name: string }) {
  const [state, setState] = useState<"" | "busy" | "failed">("");
  const go = async () => { const tab = window.open("", "_blank"); setState("busy"); try { const { keepPieces } = await import("@/lib/fab/carry"); await keepPieces(url, name); setState(""); if (tab) tab.location.href = "/fab#mine"; else window.location.href = "/fab#mine"; } catch { tab?.close(); setState("failed"); } };
  return <p className="text-small text-pale"><button type="button" disabled={state === "busy"} onClick={go} className="rounded-md border border-rim px-3 py-1.5 text-small text-pale transition-colors hover:border-ghost hover:text-bright disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor">{state === "busy" ? "Cutting out a piece…" : "See it being made"}</button> <span className="ml-2 text-ghost">{state === "failed" ? "That didn't work. Try again in a moment." : "A slice of this chip, step by step from a bare wafer."}</span></p>;
}
const ChipReveal = dynamic(() => import("@/components/layout/ChipReveal"), { ssr: false });
const GdsViewer = dynamic(() => import("@/components/layout/GdsViewer"), { ssr: false });

/** A finished layout and exactly what was laid out, so the Tiny Tapeout section can use it only for that code. */
export interface Routed { results: Results; designCode: string; top: string; periodNs: number }

export default function LayoutSection({ designCode, top, clock, periodNs, language, wave = null, onDone }: {
  designCode: string; top: string; clock: string | null; periodNs: number; language?: "verilog" | "vhdl";
  /** The last simulation of exactly this code, for the video. */
  wave?: ParsedVcd | null;
  onDone?: (routed: Routed | null) => void;
}) {
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState<string | null>(null);
  const made = useRef({ designCode, top });       // what the layout on show was made from: the code may have moved on
  const [view, setView] = useState("final_all.webp");
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const [waiting, setWaiting] = useState<string | null>(null);     // why it isn't our turn yet
  const [kept, setKept] = useState<Record<string, string>>({});    // file -> its copy in this page, "" when it couldn't be loaded
  const urls = useRef<string[]>([]), turn = useRef(0);             // `turn`: a newer layout, or a closed page, makes the old one's answers stale
  const forget = () => { turn.current++; clearTimeout(timer.current); urls.current.forEach((u) => URL.revokeObjectURL(u)); urls.current = []; };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the page goes
  useEffect(() => forget, []);

  const keep = (j: Job, mine: number) => Promise.all((j.files ?? []).map(async (name) => {
    const load = () => fetch(`/api/layout/${j.id}/files/${name}`).then((res) => (res.ok ? res.blob() : null)).catch(() => null);
    const blob = (await load()) ?? (await load());
    if (turn.current !== mine) return;
    const url = blob ? URL.createObjectURL(blob) : "";
    if (url) urls.current.push(url);
    setKept((k) => ({ ...k, [name]: url }));
  }));

  // designCode/top/periodNs are this render's: the values the layout was started with
  // the server answers when something changes, so ask again at once; a missed answer is only given up on after a few tries
  const poll = async (id: string, misses = 0) => {
    const mine = turn.current, asked = performance.now();
    const res = await fetch(`/api/layout/${id}`).catch(() => null);
    const data = res ? await res.json().catch(() => null) : null;
    if (turn.current !== mine) return;
    if (!res?.ok || !data) {
      if (res?.status !== 404 && misses < 4) { timer.current = setTimeout(() => poll(id, misses + 1), 3000); return; }
      setJob(null); setError(data?.error ?? "Lost touch with the layout service."); return;
    }
    setJob(data);
    if (data.state === "queued" || data.state === "running") { timer.current = askAgain(asked, () => poll(id)); return; }
    void keep(data, mine);
    if (data.state === "done" && data.results) onDone?.({ results: data.results, designCode, top, periodNs: data.periodNs ?? periodNs });
  };

  // fix-sheet changes: flow settings, and the clock period when a fix slows the clock (kept until Reset)
  const [changes, setChanges] = useState<{ ov: Record<string, string>; periodNs: number | null }>({ ov: {}, periodNs: null });
  const [srcOpen, setSrcOpen] = useState<string | null>(null);     // which number's source is shown (SourceView)

  const [starting, setStarting] = useState(false);
  const stopWaiting = () => { forget(); setWaiting(null); setStarting(false); };

  const start = async (next = changes, again = false) => {
    forget();
    const mine = turn.current;
    setKept({});
    setChanges(next);
    setSrcOpen(null);
    setError(null); setStarting(true);
    made.current = { designCode, top };
    if (!again) { setWaiting(null); setJob(null); setView("final_all.webp"); onDone?.(null); }
    const res = await fetch("/api/layout", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ designCode, top, clock: clock ?? "", periodNs: next.periodNs ?? periodNs, language,
                             ...(Object.keys(next.ov).length ? { overrides: next.ov } : {}) }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    if (turn.current !== mine) return;
    if (data.busy) { setWaiting(data.error); timer.current = setTimeout(() => start(next, true), 8000); return; }
    setWaiting(null); setStarting(false);
    if (!res?.ok) { setError(data.error ?? "The layout couldn't start."); return; }
    setJob({ id: data.id, state: data.state, stage: null, message: null, results: null });
    void poll(data.id);
  };

  const busy = starting || job?.state === "queued" || job?.state === "running";
  const r = job?.results;
  // the pictures: KLayout's views of a LibreLane run (layout/render_views.py, each stage it reached), else the files
  // the flow drew (ORFS's six, LibreLane's one PNG); all zoomable
  const pics = r?.views?.length
    ? r.views.filter((p) => job?.files?.includes(p.file))
             .map((p) => ({ file: p.file, label: p.label, blurb: p.blurb, um: p.bbox_um ? p.bbox_um[2] - p.bbox_um[0] : null }))
    : VIEWS.filter(([f]) => job?.files?.includes(f)).map(([file, label]) => ({ file, label, blurb: null as string | null, um: null as number | null }));
  // the routed GDS itself, drawn in the browser (components/layout/GdsViewer.tsx); fetched only when its tab is opened
  if (job?.files?.includes(GDS_FILE)) pics.push({ file: GDS_FILE, label: "Interactive", um: null,
    blurb: "The routed GDS itself: zoom into any cell, switch layers, point at a cell for its name, and cut a cross-section to see the metal stack." });
  const pic = pics.find((p) => p.file === view) ?? pics[0];
  const notYet = (file: string) => (kept[file] === "" ? <p className="font-mono text-[11px] text-warn">This picture couldn&apos;t be loaded. Run the layout again to see it.</p>
    : <p className="flex items-center gap-2 font-mono text-[11px] text-ghost"><PixelSpinner size={10} /> Loading the picture…</p>);
  const pictures = pic && job ? (
    <div className="space-y-1.5">
      <div role="tablist" aria-label="Layout views" className="flex flex-wrap gap-1">
        {pics.map((p) => (
          <button key={p.file} role="tab" aria-selected={pic.file === p.file} onClick={() => setView(p.file)}
                  className={`px-2 py-0.5 rounded font-mono text-[11px] border ${pic.file === p.file ? "border-phosphor/50 text-phosphor bg-phosphor/10" : "border-rim text-ghost hover:text-bright"}`}>{p.label}</button>
        ))}
      </div>
      {pic.blurb && <p className="font-mono text-[11px] text-ghost">{pic.blurb}</p>}
      {pic.file === GDS_FILE
        ? kept[GDS_FILE] ? <GdsViewer url={kept[GDS_FILE]} name={top} /> : notYet(GDS_FILE)
        : kept[pic.file] ? <ChipViewer src={kept[pic.file]} alt={`${top}: ${pic.label} view of the layout`} widthUm={pic.um} /> : notYet(pic.file)}
    </div>
  ) : null;
  const slack = r ? r.slack_ns ?? r.wns_ns : null;
  const fixSheet = r?.problems?.length ? (
    <FixSheet problems={r.problems} busy={busy}
              onApply={(f, value) => {
                if (f.var !== "CLOCK_PERIOD") return start({ ...changes, ov: { ...changes.ov, [f.var]: value } });
                const ns = Number(value);
                if (!Number.isFinite(ns) || ns < 1 || ns > 1000) return setError("The clock period must be between 1 and 1000 ns.");
                start({ ...changes, periodNs: ns });
              }} />
  ) : null;   // wns is 0 whenever timing is met; worst slack is the real margin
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
            OpenROAD places every cell and routes every wire on SkyWater 130 nm, then checks timing with real wire delays. A small design takes about a minute and a half.
          </p>
        </div>
        <button onClick={() => start()} disabled={busy}
                className="sig-press shrink-0 px-3 py-1.5 rounded-lg bg-phosphor text-void font-mono text-[11px] font-semibold disabled:opacity-50">
          {waiting ? "Waiting…" : busy ? "Laying out…" : job?.state === "done" ? "Run again" : `Lay out ${top}`}
        </button>
      </div>

      {error && <p role="alert" className="font-mono text-[11px] text-danger">{error}</p>}

      {busy && (
        <div role="status" className="space-y-1.5 font-term text-[11px]">
          {waiting
            ? <p className="flex flex-wrap items-center gap-2 text-ghost"><PixelSpinner size={10} /> {waiting} It starts by itself. <button onClick={stopWaiting} className="underline hover:text-bright">Stop waiting</button></p>
            : !job || job.state === "queued"
            ? <p className="text-ghost flex items-center gap-2"><PixelSpinner size={10} /> Getting the machine ready…</p>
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

      {/* a failed layout has only its fix sheet; a finished one shows it after its numbers */}
      {job?.state === "failed" && fixSheet}
      {job?.state === "failed" && pictures}

      {job?.state === "done" && r && (
        <SourceCtx.Provider value={{ sources: r.sources ?? {}, open: srcOpen, setOpen: setSrcOpen }}>
        <div className="space-y-2">
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-term text-[11px]">
            <Stat k="Cell area" v={r.area_um2 !== null ? `${r.area_um2} µm²` : "—"} src="area_um2" />
            <Stat k="Chip" v={`${r.core_um + 20} × ${r.core_um + 20} µm`} sub={r.utilization_pct !== null ? `${r.utilization_pct}% full` : undefined} />
            <Stat k="Slack after routing · typical" v={slack != null ? `${slack} ns` : "—"}
                  tone={slack != null && slack < 0 ? "text-danger" : cornerMiss ? "text-warn" : "text-phosphor"}
                  sub={slack != null && slack < 0 ? `misses ${job.periodNs ?? periodNs} ns`
                       : cornerMiss ? `meets ${job.periodNs ?? periodNs} ns here; misses at ${cornerMiss}` : `meets ${job.periodNs ?? periodNs} ns`}
                  src="slack_ns" />
            <Stat k="Routing DRC" v={r.drc_violations == null ? "not checked" : r.drc_violations === 0 ? "clean" : `${r.drc_violations} violations`}
                  tone={r.drc_violations == null ? "text-dim" : r.drc_violations ? "text-danger" : "text-phosphor"}
                  sub={`${r.seconds} s run`} src="drc_violations" />
          </dl>
          <SignOff r={r} />
          <SourceView />
          {r.timeline && r.timeline.length > 1 && <TimingByStage timeline={r.timeline} periodNs={job.periodNs ?? periodNs} />}
          {r.worst_path && r.worst_path.stages.length > 0 && <WorstPath path={r.worst_path} />}
          {fixSheet}
          {pictures}
          {kept[GDS_FILE] && <ChipReveal key={job.id} url={kept[GDS_FILE]} name={made.current.top} code={made.current.designCode} wave={made.current.designCode === designCode ? wave : null}
                                         facts={{ area: r.logic_area_um2 ?? r.area_um2, slack, periodNs: job.clock ? job.periodNs ?? periodNs : null }} />}
          {kept[GDS_FILE] && <ToFab url={kept[GDS_FILE]} name={made.current.top} />}
          {job.files?.includes("6_final.gds") && (
            <p className="font-mono text-[11px] text-ghost">
              {kept[GDS_FILE] ? <a href={kept[GDS_FILE]} download={`${top}.gds`} className="text-bright hover:underline">Download the GDS</a> : kept[GDS_FILE] === "" ? "The GDS couldn't be loaded" : "The GDS is loading"}{" "}
              (open it in KLayout). This layout is kept only while the page is open.
            </p>
          )}
        </div>
        </SourceCtx.Provider>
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
  const id = useId();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor={id} className="text-bright">{f.label}</label>
      <span className="text-dim">{f.label !== f.var ? f.var : ""}{f.from != null ? ` ${f.from} →` : ""}</span>
      {f.apply ? <>
        <input id={id} value={value} onChange={(e) => setValue(e.target.value)} disabled={busy}
               className="basis-40 grow sm:grow-0 sm:basis-36 rounded border border-rim bg-void px-1.5 py-0.5 text-bright" />
        <button onClick={() => onApply(f, value.trim())} disabled={busy || !value.trim()}
                className="sig-press px-2 py-0.5 rounded border border-phosphor/50 text-phosphor hover:bg-phosphor/10 disabled:opacity-50">Apply</button>
      </> : <span className="text-ghost">{f.to}</span>}
      {f.why && <p className="w-full text-dim">{f.why}{f.apply ? "" : " (not a setting BitFlow lets you change)"}</p>}
    </div>
  );
}

const STAGE_SHORT: Record<string, string> = {
  "before placement": "before placing", "after global placement": "placed", "after clock tree synthesis": "clock tree",
  "after timing repair": "repaired", "after global routing": "routed (est.)", "after routing": "routed",
};

/** Setup slack at the typical corner after each timing analysis: where the flow lost or won time. One series, so no
 *  legend; the zero line is the clock period; the numbers are in the table below it. */
function TimingByStage({ timeline, periodNs }: { timeline: NonNullable<Results["timeline"]>; periodNs: number }) {
  const pts = timeline.filter((t) => t.setup != null) as (typeof timeline[number] & { setup: number })[];
  if (pts.length < 2) return null;
  const W = 600, H = 130, L = 48, R = 84, T = 14, B = 30;   // room for centred stage labels and the end value
  const lo = Math.min(0, ...pts.map((p) => p.setup)), hi = Math.max(0, ...pts.map((p) => p.setup));
  const span = hi - lo || 1;
  const x = (i: number) => L + (i * (W - L - R)) / (pts.length - 1);
  const y = (v: number) => T + ((hi - v) * (H - T - B)) / span;
  const last = pts[pts.length - 1];
  return (
    <figure className="space-y-1 rounded border border-rim bg-void/50 px-2 py-2 font-term text-[11px]">
      <figcaption className="text-dim uppercase">Setup slack through the flow · typical corner, {periodNs} ns clock</figcaption>
      <div className="overflow-x-auto">{/* keeps labels readable on a phone: scrolls instead of shrinking */}
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[480px] h-auto" role="img"
           aria-label={`Setup slack from ${pts[0].setup} ns ${pts[0].when} to ${last.setup} ns ${last.when}`}>
        <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} className="stroke-ghost" strokeWidth={1} strokeDasharray="4 3" />
        <text x={W - R + 4} y={y(0) + 3} fontSize={10} className="fill-ghost">0 ns</text>
        <polyline points={pts.map((p, i) => `${x(i)},${y(p.setup)}`).join(" ")} fill="none" className="stroke-phosphor" strokeWidth={2} strokeLinejoin="round" />
        {pts.map((p, i) => (
          <g key={i}>
            <circle cx={x(i)} cy={y(p.setup)} r={4} className={p.setup < 0 ? "fill-danger" : "fill-phosphor"} />
            <circle cx={x(i)} cy={y(p.setup)} r={14} fill="transparent">
              <title>{`${p.when}: setup ${p.setup} ns, hold ${p.hold ?? "—"} ns`}</title>
            </circle>
            <text x={x(i)} y={H - 8} fontSize={10} textAnchor="middle" className="fill-dim">
              {STAGE_SHORT[p.when] ?? p.when}
            </text>
          </g>
        ))}
        <text x={x(pts.length - 1) + 8} y={y(last.setup) + 4} fontSize={11} className="fill-bright">{last.setup} ns</text>
      </svg>
      </div>
      <details>
        <summary className="cursor-pointer text-ghost hover:text-bright">The numbers</summary>
        <table className="mt-1 w-full text-left">
          <thead className="text-dim"><tr><th className="font-normal">after</th><th className="font-normal">setup slack</th><th className="font-normal">hold slack</th></tr></thead>
          <tbody>
            {timeline.map((t, i) => (
              <tr key={i}>
                <td className="text-ghost">{t.when}{t.signoff ? " (sign-off)" : ""}</td>
                <td className={t.setup != null && t.setup < 0 ? "text-danger" : "text-pale"}>{t.setup ?? "—"} ns</td>
                <td className={t.hold != null && t.hold < 0 ? "text-danger" : "text-pale"}>{t.hold ?? "—"} ns</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** The worst setup path after routing, at the typical corner: where its time goes, then cell by cell. */
function WorstPath({ path }: { path: NonNullable<Results["worst_path"]> }) {
  const b = path.budget ?? {};
  const ns = (v: number | null | undefined) => (v ? `${v} ns` : null);
  const parts = [
    ns(b.launch) && `clock arrives ${ns(b.launch)}`, ns(b.io_in) && `input delay ${ns(b.io_in)}`,
    ns(b.clk_q) && `register output ${ns(b.clk_q)}`,
    ns(b.cells) && `${b.levels ?? "?"} levels of cells ${ns(b.cells)}`, ns(b.wires) && `wires ${ns(b.wires)}`,
    ns(b.io_out) && `output delay ${ns(b.io_out)}`, ns(b.setup) && `setup ${ns(b.setup)}`,
  ].filter(Boolean);
  return (
    <details className="rounded border border-rim bg-void/50 px-2 py-2 font-term text-[11px]">
      <summary className="cursor-pointer">
        <span className="text-dim uppercase">Worst path after routing</span>{" "}
        <span className="text-pale">{path.startpoint} → {path.endpoint}</span>{" "}
        <span className={path.slack != null && path.slack < 0 ? "text-danger" : "text-phosphor"}>{path.slack?.toFixed(3)} ns slack</span>
      </summary>
      <div className="mt-2 space-y-2">
        {parts.length > 0 && <p className="text-ghost">{parts.join(" · ")}{b.period ? ` (of a ${b.period} ns clock)` : ""}</p>}
        <PathSchematic path={path} />
        <PathTable path={path} />
      </div>
    </details>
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
                  {s ? <><td className={tone(s.setup)}>{ns(s.setup)}<Src k={`corners.${c}.setup`} /></td>
                         <td className={tone(s.hold)}>{ns(s.hold)}<Src k={`corners.${c}.hold`} /></td></>
                     : <td colSpan={2} className="text-dim">not checked</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : <p className="text-dim">Corner timing: not checked for this run.</p>}
      <p className="text-ghost">DRC, SkyWater rule deck ({r.engine === "librelane" ? "KLayout and Magic" : "KLayout"}): {check(r.drc_deck_violations == null ? null : r.drc_deck_violations === 0, "clean", `${r.drc_deck_violations} violations`)}
        <Src k="drc_deck_violations.klayout" label="KLayout" /><Src k="drc_deck_violations.magic" label="Magic" /></p>
      <p className="text-ghost">LVS: {check(r.lvs, "the layout matches the netlist", "the layout doesn't match the netlist")}<Src k="lvs" /></p>
      <p className="text-ghost">Netlist equivalence: {check(r.lec, "the routed netlist matches synthesis", "the routed netlist differs from synthesis")}</p>
      <p className="text-ghost">Antenna: {check(r.antenna_violations == null ? null : r.antenna_violations === 0, "no violations", `${r.antenna_violations} nets at risk`)}<Src k="antenna_violations" /></p>
      <p className="text-dim">The flow optimised at the typical corner only, so a miss at slow or fast is a real finding: lengthen the clock or shorten the path.</p>
    </div>
  );
}

// ── the tool's own words: where each number came from (layout/flow.py ll_sources, kept with the results) ─────────
interface Source { file: string; line: number; text: string; writer: string | null; context: [number, string][] }
const SourceCtx = createContext<{ sources: Record<string, Source>; open: string | null; setOpen: (k: string | null) => void }>(
  { sources: {}, open: null, setOpen: () => {} });

/** A small "source" button beside a number, when the run recorded where it came from; opens SourceView. */
function Src({ k, label = "source" }: { k: string; label?: string }) {
  const { sources, open, setOpen } = useContext(SourceCtx);
  const s = sources[k];
  if (!s) return null;
  return (
    <button onClick={() => setOpen(open === k ? null : k)} aria-expanded={open === k} aria-controls="layout-source"
            aria-label={`Show where this came from: ${s.file}, line ${s.line}`}
            className="ml-1 align-baseline font-mono text-[9px] text-dim underline decoration-dotted hover:text-bright">{label}</button>
  );
}

/** The open source: the file, the line, a few lines around it, as the tool wrote them. */
function SourceView() {
  const { sources, open, setOpen } = useContext(SourceCtx);
  const s = open ? sources[open] : null;
  if (!s) return null;
  return (
    <div id="layout-source" className="space-y-1 rounded border border-info/40 bg-void/60 px-2 py-2 font-term text-[11px]">
      <div className="flex items-start justify-between gap-2">
        <p className="text-ghost"><span className="text-bright">{s.file}</span>, line {s.line}{s.writer ? ` · written by ${s.writer === "tool report" ? "the tool itself" : s.writer}` : ""}</p>
        <button onClick={() => setOpen(null)} className="text-dim hover:text-bright" aria-label="Close the source">close</button>
      </div>
      <pre className="overflow-x-auto text-dim">
        {s.context.map(([n, t]) => (
          <div key={n} className={n === s.line ? "bg-info/15 text-bright" : undefined}>
            <span className="inline-block w-12 select-none pr-2 text-right text-dim">{n}</span>{t}
          </div>
        ))}
      </pre>
    </div>
  );
}

function Stat({ k, v, sub, tone = "text-bright", src }: { k: string; v: string; sub?: string; tone?: string; src?: string }) {
  return (
    <div className="rounded border border-rim bg-void/50 px-2 py-1.5">
      <dt className="text-dim uppercase">{k}</dt>
      <dd className={tone}>{v}{src && <Src k={src} />}</dd>
      {sub && <dd className="text-dim">{sub}</dd>}
    </div>
  );
}
