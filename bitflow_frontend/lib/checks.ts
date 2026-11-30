/**
 * lib/checks.ts — check runs: one call that runs a hardware project's checks on BitFlow's servers (lint, its
 * testbenches, clock-domain crossings, synthesis, Sky130 timing, equivalence to a reference) and returns one
 * report with every finding at file:line. Server-run, so a report (and later an IP badge) can be trusted.
 *
 * The project is described by a manifest, bitflow.json (JSON, so the CLI needs no parser):
 *   { "sources": ["rtl/fifo.v"], "tests": [{ "name": "basic", "testbench": "tb/fifo_tb.v" }],
 *     "checks": { "lint": true, "cdc": true, "synth": true, "sta": { "clockPeriodNs": 10, "clock": "clk" },
 *                 "equivalence": { "reference": "ref/fifo.v", "cycles": 16 } } }
 * lint, cdc and synth are on unless set to false; sta and equivalence run only when given.
 *
 * The simulator compiles one design.v, so the sources are joined in order and every design.v line maps back to
 * its source file (combineSources / locate). Pure; the runs: lib/checks-server.ts; self-check: scripts/checks.check.ts.
 */

export type TestLanguage = "verilog" | "vhdl" | "python";
export interface Manifest {
  sources: string[];
  tests: { name: string; testbench: string; language: TestLanguage }[];
  checks: {
    lint: boolean; cdc: boolean; synth: boolean;
    sta: { clockPeriodNs: number; clock: string | null } | null;
    equivalence: { reference: string; cycles: number } | null;
  };
}

export const MAX_SOURCES = 50;
export const MAX_TESTS = 20;
export const MAX_FILE_BYTES = 512 * 1024;
export const MAX_TOTAL_BYTES = 2 * 1024 * 1024;
const SOURCE_EXT = /\.(v|sv|vh|svh)$/i;
const TB_EXT: Record<TestLanguage, RegExp> = { verilog: /\.(v|sv)$/i, vhdl: /\.vhdl?$/i, python: /\.py$/i };

/** A path inside the project: relative, forward slashes, no "..", no hidden tricks. */
export function safePath(p: unknown): p is string {
  return typeof p === "string" && p.length > 0 && p.length <= 200 && /^[\w.\-/]+$/.test(p)
    && !p.startsWith("/") && !p.split("/").some((part) => part === ".." || part === "." || part === "");
}

const bool = (v: unknown, dflt: boolean) => (typeof v === "boolean" ? v : dflt);

export function parseManifest(raw: unknown): { manifest: Manifest } | { error: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { error: "The manifest must be a JSON object." };
  const r = raw as Record<string, any>;
  if (!Array.isArray(r.sources) || r.sources.length === 0) return { error: "sources: list at least one design file." };
  if (r.sources.length > MAX_SOURCES) return { error: `sources: at most ${MAX_SOURCES} files.` };
  for (const s of r.sources) {
    if (!safePath(s) || !SOURCE_EXT.test(s)) return { error: `sources: "${String(s)}" isn't a project path to a .v/.sv/.vh/.svh file.` };
  }
  if (new Set(r.sources).size !== r.sources.length) return { error: "sources: a file is listed twice." };

  const testsRaw = r.tests ?? [];
  if (!Array.isArray(testsRaw) || testsRaw.length > MAX_TESTS) return { error: `tests: a list of at most ${MAX_TESTS}.` };
  const tests: Manifest["tests"] = [];
  for (const t of testsRaw) {
    const language: TestLanguage = ["vhdl", "python"].includes(t?.language) ? t.language : "verilog";
    const name = typeof t?.name === "string" ? t.name.trim().slice(0, 80) : "";
    if (!name) return { error: "tests: every test needs a name." };
    if (!safePath(t?.testbench) || !TB_EXT[language].test(t.testbench)) return { error: `tests: "${name}" needs a ${language} testbench path.` };
    if (tests.some((x) => x.name === name)) return { error: `tests: two tests are called "${name}".` };
    tests.push({ name, testbench: t.testbench, language });
  }

  const c = (r.checks ?? {}) as Record<string, any>;
  if (typeof c !== "object" || Array.isArray(c)) return { error: "checks must be an object." };
  let sta: Manifest["checks"]["sta"] = null;
  if (c.sta != null) {
    const p = Number(c.sta?.clockPeriodNs);
    if (!Number.isFinite(p) || p < 0.5 || p > 1000) return { error: "checks.sta.clockPeriodNs: a clock period from 0.5 to 1000 ns." };
    const clock = c.sta?.clock == null ? null : String(c.sta.clock);
    if (clock !== null && !/^[A-Za-z_]\w{0,63}$/.test(clock)) return { error: "checks.sta.clock: a port name." };
    sta = { clockPeriodNs: p, clock };
  }
  let equivalence: Manifest["checks"]["equivalence"] = null;
  if (c.equivalence != null) {
    if (!safePath(c.equivalence?.reference) || !SOURCE_EXT.test(c.equivalence.reference)) return { error: "checks.equivalence.reference: a .v/.sv file in the project." };
    const cycles = c.equivalence?.cycles == null ? 16 : Number(c.equivalence.cycles);
    if (!Number.isInteger(cycles) || cycles < 1 || cycles > 64) return { error: "checks.equivalence.cycles: 1 to 64." };
    equivalence = { reference: c.equivalence.reference, cycles };
  }
  return {
    manifest: {
      sources: r.sources, tests,
      checks: { lint: bool(c.lint, true), cdc: bool(c.cdc, true), synth: bool(c.synth, true), sta, equivalence },
    },
  };
}

/** Every file the run reads, in the order the CLI should send them. */
export const neededFiles = (m: Manifest): string[] =>
  [...new Set([...m.sources, ...m.tests.map((t) => t.testbench), ...(m.checks.equivalence ? [m.checks.equivalence.reference] : [])])];

/** null when the files are exactly what the manifest needs and within the limits; else what's wrong. */
export function checkFiles(m: Manifest, files: unknown): string | null {
  if (!files || typeof files !== "object" || Array.isArray(files)) return "files must be an object of path -> text.";
  const f = files as Record<string, unknown>;
  let total = 0;
  for (const p of neededFiles(m)) {
    if (typeof f[p] !== "string") return `The file ${p} is missing.`;
    const n = Buffer.byteLength(f[p] as string, "utf8");
    if (n > MAX_FILE_BYTES) return `${p} is over ${MAX_FILE_BYTES / 1024} KB.`;
    total += n;
  }
  if (total > MAX_TOTAL_BYTES) return `The files are over ${MAX_TOTAL_BYTES / 1024 / 1024} MB together.`;
  const extra = Object.keys(f).filter((p) => !neededFiles(m).includes(p));
  if (extra.length) return `The manifest doesn't use ${extra.slice(0, 3).join(", ")}.`;
  return null;
}

export interface Origin { file: string; start: number; lines: number }   // design.v lines start..start+lines-1

/** The sources joined into one design.v, and where each one's lines landed. */
export function combineSources(m: Manifest, files: Record<string, string>): { text: string; origin: Origin[] } {
  const origin: Origin[] = [];
  const parts: string[] = [];
  let line = 1;
  for (const file of m.sources) {
    const body = files[file].replace(/\r\n/g, "\n").replace(/\n?$/, "\n");   // each part ends in exactly one newline
    const lines = body.split("\n").length - 1;
    origin.push({ file, start: line, lines });
    parts.push(body);
    line += lines;
  }
  return { text: parts.join(""), origin };
}

/** A design.v line as the source file and line it came from (null past the end). */
export function locate(origin: Origin[], line: number): { file: string; line: number } | null {
  const o = origin.find((x) => line >= x.start && line < x.start + x.lines);
  return o ? { file: o.file, line: line - o.start + 1 } : null;
}

export type StepId = "lint" | "tests" | "cdc" | "synth" | "sta" | "equivalence";
export type StepStatus = "pass" | "fail" | "error" | "skip";
export interface Finding { file: string | null; line: number | null; severity: "error" | "warning" | "note"; message: string }
export interface Step {
  id: StepId; name: string; status: StepStatus; summary: string;
  findings: Finding[];
  metrics?: Record<string, number | string | null>;
  tests?: { name: string; passed: boolean; summary: string | null }[];
  durationMs: number;
}
export interface CheckReport { status: "pass" | "fail" | "error"; steps: Step[] }

/** fail if anything failed; else error if a step couldn't run; else pass. Skipped steps don't count. */
export const overall = (steps: Step[]): CheckReport["status"] =>
  steps.some((s) => s.status === "fail") ? "fail" : steps.some((s) => s.status === "error") ? "error" : "pass";

export const STEP_NAMES: Record<StepId, string> = {
  lint: "Lint (Verilator)", tests: "Testbenches", cdc: "Clock-domain crossings", synth: "Synthesis",
  sta: "Sky130 timing and area", equivalence: "Equivalence to the reference",
};

/**
 * The numbers a pull request is judged on, from one report. null where the step didn't run.
 * `higher`: which way is better (null: neither, e.g. flip-flop bits can rightly grow).
 */
export const METRICS: { key: string; label: string; higher: boolean | null; digits: number }[] = [
  { key: "testsPassed", label: "Tests passing", higher: true, digits: 0 },
  { key: "lintErrors", label: "Lint errors", higher: false, digits: 0 },
  { key: "lintWarnings", label: "Lint warnings", higher: false, digits: 0 },
  { key: "cdcErrors", label: "Unsafe clock crossings", higher: false, digits: 0 },
  { key: "gates", label: "Gates", higher: false, digits: 0 },
  { key: "ffBits", label: "Flip-flop bits", higher: null, digits: 0 },
  { key: "depth", label: "Logic depth", higher: false, digits: 0 },
  { key: "areaUm2", label: "Sky130 area (µm²)", higher: false, digits: 1 },
  { key: "fmaxMhz", label: "Fmax (MHz)", higher: true, digits: 1 },
  { key: "wnsNs", label: "Worst slack (ns)", higher: true, digits: 3 },
  { key: "powerMw", label: "Power (mW)", higher: false, digits: 4 },
];

export function metricsOf(report: CheckReport): Record<string, number | null> {
  const step = (id: StepId) => report.steps.find((s) => s.id === id && s.status !== "skip" && s.status !== "error");
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const lint = step("lint"), tests = step("tests"), cdc = step("cdc"), synth = step("synth"), sta = step("sta");
  return {
    testsPassed: tests?.tests ? tests.tests.filter((t) => t.passed).length : null,
    lintErrors: lint ? lint.findings.filter((f) => f.severity === "error").length : null,
    lintWarnings: lint ? lint.findings.filter((f) => f.severity === "warning").length : null,
    cdcErrors: cdc ? cdc.findings.filter((f) => f.severity === "error").length : null,
    gates: num(synth?.metrics?.gates), ffBits: num(synth?.metrics?.ffBits), depth: num(synth?.metrics?.depth),
    areaUm2: num(sta?.metrics?.areaUm2), fmaxMhz: num(sta?.metrics?.fmaxMhz), wnsNs: num(sta?.metrics?.wnsNs), powerMw: num(sta?.metrics?.powerMw),
  };
}

export interface MetricChange { key: string; label: string; base: number | null; head: number | null; change: number | null; percent: number | null; better: boolean | null }

/** Each metric either run has, base against head: the change, as a percent when the base isn't 0, and whether it's better. */
export function compareMetrics(base: Record<string, number | null>, head: Record<string, number | null>): MetricChange[] {
  return METRICS.flatMap(({ key, label, higher, digits }) => {
    const b = base[key] ?? null, h = head[key] ?? null;
    if (b === null && h === null) return [];
    const change = b !== null && h !== null ? +(h - b).toFixed(digits) : null;
    return [{
      key, label, base: b, head: h, change,
      percent: change !== null && b ? +((100 * change) / Math.abs(b)).toFixed(1) : null,
      better: change === null || change === 0 || higher === null ? null : higher ? change > 0 : change < 0,
    }];
  });
}

