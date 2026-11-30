"use client";
/**
 * app/storm/page.tsx — BitStorm, the design-space explorer (lib/storm.ts). Stage 1 runs here, in the browser: every
 * variant's testbench (Icarus, three at a time), then Yosys gate metrics for the ones that pass (one at a time).
 * Stage 2 is POST /api/storm: the server re-tests up to four finalists and measures them on Sky130, then the run
 * is saved at /storm/<id>.
 */
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import StormView from "@/components/StormView";
import { runInBrowser } from "@/lib/sim/browser-sim";
import { gateMetricsInBrowser } from "@/lib/synth/client";
import { failureSummary, sentinelPassed } from "@/lib/regression";
import {
  MAX_DESIGNS, MAX_FINALISTS, declaredParams, measuredObjectives, paretoFront, parseValues, pointLabel,
  specProblem, testbenchOverrides, variantSource, variantsOf, type StormPoint, type StormSpec,
} from "@/lib/storm";

const EXAMPLE_DESIGN = `// pipe_adder: a WIDTH-bit adder cut into STAGES pipeline stages. Each stage ripples WIDTH/STAGES bits and
// hands its carry, and the operand bits still to add, to the next. More stages: a shorter path between
// flip-flops (a faster clock), but more flip-flops and more cycles of latency. STAGES must divide WIDTH.
module ripple #(parameter N = 4) (
  input  wire [N-1:0] a, b,
  input  wire         cin,
  output wire [N-1:0] s,
  output wire         cout
);
  wire [N:0] c;
  assign c[0] = cin;
  genvar k;
  generate for (k = 0; k < N; k = k + 1) begin : fa
    assign s[k]   = a[k] ^ b[k] ^ c[k];
    assign c[k+1] = (a[k] & b[k]) | (c[k] & (a[k] ^ b[k]));
  end endgenerate
  assign cout = c[N];
endmodule

module pipe_adder #(parameter WIDTH = 32, parameter STAGES = 4) (
  input  wire             clk,
  input  wire [WIDTH-1:0] a, b,
  output wire [WIDTH:0]   sum              // a + b, STAGES clocks later
);
  localparam CHUNK = WIDTH / STAGES;
  // Slot k of each vector is what pipeline register k holds: the operands, the sum bits so far, the carry.
  wire [WIDTH*(STAGES+1)-1:0] A, B, S;
  wire [STAGES:0] C;
  assign A[WIDTH-1:0] = a;
  assign B[WIDTH-1:0] = b;
  assign S[WIDTH-1:0] = {WIDTH{1'b0}};
  assign C[0] = 1'b0;
  genvar k;
  generate for (k = 0; k < STAGES; k = k + 1) begin : st
    wire [CHUNK-1:0] s;
    wire co;
    ripple #(.N(CHUNK)) add (.a(A[k*WIDTH + k*CHUNK +: CHUNK]), .b(B[k*WIDTH + k*CHUNK +: CHUNK]), .cin(C[k]), .s(s), .cout(co));
    reg [WIDTH-1:0] ra, rb, rs;
    reg rc;
    always @(posedge clk) begin
      ra <= A[k*WIDTH +: WIDTH];
      rb <= B[k*WIDTH +: WIDTH];
      rs <= S[k*WIDTH +: WIDTH];
      rs[k*CHUNK +: CHUNK] <= s;
      rc <= co;
    end
    assign A[(k+1)*WIDTH +: WIDTH] = ra;
    assign B[(k+1)*WIDTH +: WIDTH] = rb;
    assign S[(k+1)*WIDTH +: WIDTH] = rs;
    assign C[k+1] = rc;
  end endgenerate
  assign sum = {C[STAGES], S[STAGES*WIDTH +: WIDTH]};
endmodule
`;

const EXAMPLE_TB = `\`timescale 1ns/1ps
// Adds all-ones + 1, then 200 random pairs, and checks each sum STAGES clocks later.
module pipe_adder_tb;
  parameter WIDTH = 32, STAGES = 4;
  reg clk = 0;
  reg  [WIDTH-1:0] a = 0, b = 0;
  wire [WIDTH:0]   sum;
  reg  [WIDTH:0]   want;
  integer i, errors = 0;

  pipe_adder #(.WIDTH(WIDTH), .STAGES(STAGES)) dut (.clk(clk), .a(a), .b(b), .sum(sum));
  always #5 clk = ~clk;

  initial begin
    for (i = 0; i < 200; i = i + 1) begin
      if (i == 0) begin a = {WIDTH{1'b1}}; b = 1; end
      else begin a = $random; b = $random; end
      want = a + b;
      repeat (STAGES) @(posedge clk);
      #1;
      if (sum !== want) begin errors = errors + 1; $display("FAIL: %h + %h gave %h, expected %h", a, b, sum, want); end
    end
    if (errors == 0) $display("ALL TESTS PASSED");
    $finish;
  end
endmodule
`;

type Stage = "idle" | "testing" | "measuring" | "saving";

export default function StormPage() {
  const router = useRouter();
  const [designs, setDesigns] = useState([{ name: "pipe_adder.v", code: EXAMPLE_DESIGN }]);
  const [tab, setTab] = useState(0);
  const [testbench, setTestbench] = useState(EXAMPLE_TB);
  const [sweep, setSweep] = useState<Record<string, string>>({ STAGES: "1, 2, 4, 8, 16" });
  const [periodNs, setPeriod] = useState("10");
  const [clock, setClock] = useState("clk");
  const [points, setPoints] = useState<StormPoint[] | null>(null);
  const [ran, setRan] = useState<StormSpec | null>(null);
  const [stage, setStage] = useState<Stage>("idle");
  const [progress, setProgress] = useState("");
  const [finalists, setFinalists] = useState<number[]>([]);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);

  const declared = useMemo(() => {
    const seen = new Map<string, string>();
    for (const d of designs) for (const p of declaredParams(d.code)) if (!seen.has(p.name)) seen.set(p.name, p.value);
    return [...seen].map(([name, value]) => ({ name, value }));
  }, [designs]);
  const parsed = declared.map((p) => ({ ...p, text: sweep[p.name] ?? "", values: sweep[p.name]?.trim() ? parseValues(sweep[p.name]) : null }));
  const swept = parsed.filter((p) => Array.isArray(p.values)).map((p) => ({ name: p.name, values: p.values as number[] }));
  const pinned = testbenchOverrides(testbench, swept.map((p) => p.name));
  const spec: StormSpec = { designs, testbench, params: swept, periodNs: Number(periodNs), clock: clock.trim() || null };
  const problem = parsed.find((p) => typeof p.values === "string")?.values as string | undefined ?? specProblem(spec);
  const count = problem ? 0 : variantsOf(spec).length;
  const busy = stage !== "idle";

  async function run() {
    setError(null);
    const variants = variantsOf(spec);
    const pts: StormPoint[] = variants.map((v) => ({ ...v, metrics: {}, passed: null }));
    const show = () => setPoints([...pts]);
    setRan(spec); show(); setFinalists([]);

    setStage("testing");
    let next = 0, done = 0;
    const tester = async () => {
      while (next < variants.length) {
        const i = next++;
        const src = variantSource(spec, variants[i]);
        if (typeof src === "string") pts[i] = { ...pts[i], note: src };
        else {
          try {
            const r = await runInBrowser({ design: src.design, testbench: src.testbench });
            const passed = sentinelPassed(r.success, r.stdout ?? "");
            pts[i] = { ...pts[i], passed, ...(passed ? {} : { note: failureSummary(r.success, r.stdout ?? "") }) };
          } catch {
            pts[i] = { ...pts[i], note: "The in-browser simulator couldn't start. Check your connection and try again." };
          }
        }
        setProgress(`Testing ${++done} of ${variants.length}…`);
        show();
      }
    };
    await Promise.all([tester(), tester(), tester()]);

    setStage("measuring");
    const ok = pts.map((p, i) => (p.passed ? i : -1)).filter((i) => i >= 0);
    for (const [n, i] of ok.entries()) {
      setProgress(`Measuring ${n + 1} of ${ok.length} with Yosys…`);
      const src = variantSource(spec, variants[i]) as { design: string };
      const m = await gateMetricsInBrowser(src.design);
      pts[i] = m.ok ? { ...pts[i], metrics: { gates: m.gates, ffBits: m.ffBits, depth: m.depth } } : { ...pts[i], note: m.error.slice(0, 300) };
      show();
    }
    const objs = measuredObjectives(pts);
    const front = new Set(paretoFront(pts, objs));
    setFinalists(pts.map((p, i) => (front.has(p) ? i : -1)).filter((i) => i >= 0).slice(0, MAX_FINALISTS));
    setStage("idle"); setProgress("");
  }

  async function save() {
    if (!ran || !points) return;
    setError(null); setStage("saving");
    try {
      const res = await fetch("/api/storm", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, spec: ran, finalists, points: points.map((p) => ({ passed: p.passed, metrics: p.metrics, note: p.note })) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(res.status === 401 ? "Sign in to save a sweep and measure it on Sky130." : data.error ?? `Request failed (${res.status}).`);
      router.push(data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setStage("idle");
    }
  }

  const setDesign = (i: number, patch: Partial<{ name: string; code: string }>) => setDesigns((ds) => ds.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  const input = "bg-pit border border-rim rounded-lg px-2 py-1 text-[12px] text-bright focus:outline-none focus:border-phosphor/60";

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-serif text-3xl">BitStorm</h1>
        <p className="text-[13px] text-ghost mt-1 max-w-2xl">
          Sweep a design&apos;s parameters, or compare architectures of it. Every variant runs its testbench first; the ones that
          pass are measured, and the Pareto front shows which are worth keeping. Testing and gate counts run in your browser;
          Sky130 area, Fmax and power are measured on our server for up to {MAX_FINALISTS} finalists.
        </p>
      </header>

      <section className="space-y-2" aria-label="Designs">
        <div className="flex flex-wrap items-center gap-2">
          {designs.map((d, i) => (
            <button key={i} type="button" onClick={() => setTab(i)} className={`px-2 py-1 rounded-lg border text-[12px] font-mono ${tab === i ? "border-phosphor/60 text-bright" : "border-rim text-ghost hover:text-bright"}`}>{d.name || "untitled"}</button>
          ))}
          {designs.length < MAX_DESIGNS && (
            <button type="button" disabled={busy} className="text-[12px] text-ghost hover:text-bright" onClick={() => { setDesigns((ds) => [...ds, { name: `arch${ds.length + 1}.v`, code: designs[tab].code }]); setTab(designs.length); }}>+ Another architecture</button>
          )}
        </div>
        <div className="flex gap-2 items-center">
          <label className="text-[12px] text-ghost">File name <input value={designs[tab].name} onChange={(e) => setDesign(tab, { name: e.target.value })} className={`${input} font-mono`} /></label>
          {designs.length > 1 && <button type="button" disabled={busy} className="text-[12px] text-danger/80 hover:text-danger" onClick={() => { setDesigns((ds) => ds.filter((_, j) => j !== tab)); setTab(0); }}>Remove</button>}
        </div>
        <textarea aria-label={`Design ${designs[tab].name}`} value={designs[tab].code} onChange={(e) => setDesign(tab, { code: e.target.value })} spellCheck={false}
                  className={`${input} w-full h-72 font-mono leading-snug`} />
      </section>

      <section className="space-y-2" aria-label="Testbench">
        <h2 className="text-[14px]">Testbench <span className="text-ghost text-[12px]">· prints ALL TESTS PASSED when every check holds</span></h2>
        <textarea aria-label="Testbench" value={testbench} onChange={(e) => setTestbench(e.target.value)} spellCheck={false} className={`${input} w-full h-48 font-mono leading-snug`} />
      </section>

      <section className="space-y-2" aria-label="Sweep">
        <h2 className="text-[14px]">Sweep <span className="text-ghost text-[12px]">· values like 4, 8, 16 or 2..10 step 2; leave blank to keep the default</span></h2>
        {declared.length === 0 && <p className="text-[12px] text-ghost">No parameters found. Add a <code>parameter</code>, or compare two or more architectures.</p>}
        <div className="grid sm:grid-cols-2 gap-2">
          {parsed.map((p) => (
            <label key={p.name} className="flex items-center gap-2 text-[12px]">
              <span className="font-mono w-28 truncate" title={p.name}>{p.name}</span>
              <input value={p.text} placeholder={`default ${p.value}`} onChange={(e) => setSweep((s) => ({ ...s, [p.name]: e.target.value }))} className={`${input} flex-1 font-mono`} aria-invalid={typeof p.values === "string"} />
            </label>
          ))}
        </div>
        {pinned.length > 0 && (
          <p className="text-[12px] text-danger" role="alert">
            The testbench sets {pinned.join(", ")} itself, so every variant would test the same value. Declare <code>parameter {pinned[0]} = …;</code> in the
            testbench and pass <code>.{pinned[0]}({pinned[0]})</code>; BitStorm sets both.
          </p>
        )}
        <div className="flex flex-wrap gap-3 text-[12px] text-ghost">
          <label>Clock period (ns) <input value={periodNs} onChange={(e) => setPeriod(e.target.value)} inputMode="decimal" className={`${input} w-20 font-mono`} /></label>
          <label>Clock <input value={clock} onChange={(e) => setClock(e.target.value)} className={`${input} w-24 font-mono`} /></label>
          <span className="self-center">used for Sky130 timing</span>
        </div>
      </section>

      <div className="flex items-center gap-3">
        <button type="button" onClick={run} disabled={busy || !!problem || pinned.length > 0}
                className="px-4 py-2 rounded-lg border border-phosphor/60 text-phosphor text-[13px] hover:bg-phosphor/10 disabled:opacity-40 disabled:cursor-not-allowed">
          {stage === "testing" || stage === "measuring" ? "Running…" : `Run ${count || ""} variant${count === 1 ? "" : "s"}`}
        </button>
        <span className="text-[12px] text-ghost" role="status" aria-live="polite">{progress || problem || ""}</span>
      </div>

      {points && (
        <section className="space-y-4" aria-label="Results">
          <StormView points={points} />
          {stage === "idle" && points.some((p) => p.passed) && (
            <div className="border border-rim rounded-xl bg-pit p-4 space-y-3">
              <h2 className="text-[14px]">Measure on Sky130 and save <span className="text-ghost text-[12px]">· picks the front by default; up to {MAX_FINALISTS}</span></h2>
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                {points.map((p, i) => p.passed && (
                  <label key={i} className="text-[12px] font-mono flex items-center gap-1">
                    <input type="checkbox" checked={finalists.includes(i)} disabled={!finalists.includes(i) && finalists.length >= MAX_FINALISTS}
                           onChange={(e) => setFinalists((f) => (e.target.checked ? [...f, i] : f.filter((j) => j !== i)))} />
                    {pointLabel(p)}
                  </label>
                ))}
              </div>
              <div className="flex flex-wrap gap-2 items-center">
                <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title (optional)" maxLength={120} className={`${input} w-64`} aria-label="Title" />
                <button type="button" onClick={save} className="px-3 py-1.5 rounded-lg border border-rim text-[12px] hover:border-phosphor/60">
                  {finalists.length ? `Measure ${finalists.length} and save` : "Save without Sky130"}
                </button>
              </div>
              <p className="text-[11px] text-dim">The saved report is public to anyone with its link. Sky130 runs take about a minute each.</p>
            </div>
          )}
          {stage === "saving" && <p className="text-[12px] text-ghost" role="status">Testing and measuring the finalists on the server…</p>}
          {error && <p className="text-[12px] text-danger" role="alert">{error}</p>}
        </section>
      )}
    </div>
  );
}
