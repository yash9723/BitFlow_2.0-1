/**
 * lib/storm.ts — BitStorm, the design-space explorer: one design (or a few architectures of it), many variants
 * (each combination of the parameter values swept), every variant tested and measured, and the Pareto front of
 * what's left: the variants no other variant beats on every measure at once.
 *
 * Stage 1 runs in the browser: the testbench (a variant that fails it is never measured or plotted; a fast wrong
 * design isn't a design point), then Yosys gate metrics. Stage 2 runs on the server for a few finalists: the
 * testbench again and Sky130 synthesis with OpenSTA. Server numbers are measured by the server; the browser's
 * are labelled as the author's. Variants are made by rewriting parameter defaults (applyParams) in the design and
 * in the testbench, so `parameter W = 8; ... dut #(.W(W))` follows the sweep. Pure; self-check: scripts/storm.check.ts.
 */

export const MAX_POINTS = 64;
export const MAX_DESIGNS = 4;
export const MAX_FINALISTS = 4;
export const MAX_SOURCE = 256 * 1024;

export interface SweepParam { name: string; values: number[] }
export interface StormPoint {
  variant?: string;                          // the architecture file, when there's more than one
  params: Record<string, number>;
  metrics: Record<string, number | null>;
  passed: boolean | null;                    // the browser's testbench run; null: not run
  serverPassed?: boolean | null;             // the server's, for finalists; null: not measured (busy, error)
  note?: string;
}
export interface StormSpec {
  designs: { name: string; code: string }[];
  testbench: string;
  params: SweepParam[];
  periodNs: number;
  clock: string | null;
  tools?: { yosys: string };                 // recorded when saved: the YoWASP Yosys the browser stage used
}
export interface Objective { key: string; label: string; minimize: boolean }

export const OBJECTIVES: Objective[] = [
  { key: "depth", label: "Logic depth", minimize: true },
  { key: "ffBits", label: "Flip-flop bits", minimize: true },
  { key: "gates", label: "Gates", minimize: true },
  { key: "areaUm2", label: "Sky130 area (µm²)", minimize: true },
  { key: "fmaxMhz", label: "Fmax (MHz)", minimize: false },
  { key: "powerMw", label: "Power (mW)", minimize: true },
];
export const BROWSER_KEYS = ["gates", "depth", "ffBits"];
export const SERVER_KEYS = ["areaUm2", "fmaxMhz", "powerMw", "wnsNs"];

/** "4, 8, 16" or "2..10" or "2..10 step 2" (inclusive) as numbers, or an error. */
export function parseValues(text: string): number[] | string {
  const t = text.trim();
  const range = /^(-?\d+)\s*\.\.\s*(-?\d+)(?:\s+step\s+(\d+))?$/i.exec(t);
  if (range) {
    const [from, to, step] = [Number(range[1]), Number(range[2]), Number(range[3] ?? 1)];
    if (step < 1 || to < from) return "A range is low..high, with an optional step of 1 or more.";
    const out: number[] = [];
    for (let v = from; v <= to; v += step) { out.push(v); if (out.length > MAX_POINTS) return `At most ${MAX_POINTS} values.`; }
    return out;
  }
  const list = t.split(/[\s,]+/).filter(Boolean).map(Number);
  if (!list.length || list.some((n) => !Number.isInteger(n))) return "Whole numbers, e.g. 4, 8, 16 or 2..10.";
  return [...new Set(list)];
}

/** Every combination of the swept values (one empty combination when nothing is swept), or an error. */
export function expand(params: SweepParam[]): Record<string, number>[] | string {
  let points: Record<string, number>[] = [{}];
  for (const p of params) {
    points = points.flatMap((pt) => p.values.map((v) => ({ ...pt, [p.name]: v })));
    if (points.length > MAX_POINTS) return `That's more than ${MAX_POINTS} variants. Sweep fewer values.`;
  }
  return points;
}

interface ParamDecl { name: string; value: string; start: number; end: number }   // value span in the source

const TYPE_WORD = /^\s*(?:(?:integer|int|logic|bit|reg|signed|unsigned|byte|shortint|longint)\b\s*|\[[^\]]*\]\s*)*([A-Za-z_]\w*)\s*=/;

/** Every `parameter` with its default: `#(parameter W = 8, D = 2)`, `parameter int unsigned N = (1<<4);`. Not localparam. */
function paramDecls(source: string): ParamDecl[] {
  const code = source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (c) => c.replace(/[^\n]/g, " "));   // offsets kept
  const out: ParamDecl[] = [];
  const kw = /\bparameter\b/g;
  for (let m; (m = kw.exec(code)); ) {
    let i = m.index + m[0].length;
    for (;;) {
      const head = TYPE_WORD.exec(code.slice(i));
      if (!head) break;
      const from = i + head[0].length;
      let j = from, depth = 0;
      for (; j < code.length; j++) {
        const c = code[j];
        if ("([{".includes(c)) depth++;
        else if (")]}".includes(c)) { if (!depth) break; depth--; }
        else if ((c === "," || c === ";") && !depth) break;
      }
      const raw = code.slice(from, j);
      const start = from + raw.length - raw.trimStart().length;
      out.push({ name: head[1], value: raw.trim(), start, end: start + raw.trim().length });
      if (code[j] !== "," || /^\s*parameter\b/.test(code.slice(j + 1))) break;
      i = j + 1;
    }
  }
  return out;
}

/** The parameters a design declares, once each, with the first default as written. */
export function declaredParams(design: string): { name: string; value: string }[] {
  const seen = new Map<string, string>();
  for (const d of paramDecls(design)) if (!seen.has(d.name)) seen.set(d.name, d.value);
  return [...seen].map(([name, value]) => ({ name, value }));
}

/** The source with each named parameter's default (every declaration of it) replaced by the value. */
export function applyParams(source: string, params: Record<string, number>): string {
  const spans = paramDecls(source).filter((d) => d.name in params).sort((a, b) => b.start - a.start);
  let out = source;
  for (const d of spans) out = out.slice(0, d.start) + String(params[d.name]) + out.slice(d.end);
  return out;
}

/**
 * Swept parameters a source pins when it instantiates a module: `#(.W(4))`, `#(.N(CHUNK))` or defparam, anything but
 * passing on its own same-named parameter (`#(.W(W))`, which follows the sweep). A pinned parameter never changes.
 */
export function pinnedParams(source: string, names: string[]): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "");
  const own = new Set(paramDecls(code).map((d) => d.name));
  return names.filter((n) => {
    const all = code.match(new RegExp(`\\.${n}\\s*\\(`, "g"))?.length ?? 0;
    const same = code.match(new RegExp(`\\.${n}\\s*\\(\\s*${n}\\s*\\)`, "g"))?.length ?? 0;
    return all > same || (same > 0 && !own.has(n)) || new RegExp(`defparam[^;]*\\.${n}\\s*=`).test(code);
  });
}

/** Problems with a spec as sent to the server, or null. */
export function specProblem(s: StormSpec): string | null {
  if (!Array.isArray(s?.designs) || !s.designs.length || s.designs.length > MAX_DESIGNS) return `One to ${MAX_DESIGNS} designs.`;
  if (s.designs.some((d) => typeof d?.name !== "string" || !/^[\w.-]{1,64}$/.test(d.name) || typeof d.code !== "string" || !d.code.trim() || d.code.length > MAX_SOURCE)) return "Each design needs a short file name and its code (256 KB at most).";
  if (new Set(s.designs.map((d) => d.name)).size !== s.designs.length) return "Design file names must differ.";
  if (typeof s.testbench !== "string" || !s.testbench.trim() || s.testbench.length > MAX_SOURCE) return "A testbench is required (256 KB at most).";
  if (!Array.isArray(s.params) || s.params.some((p) => typeof p?.name !== "string" || !/^[A-Za-z_]\w{0,63}$/.test(p.name) || !Array.isArray(p.values) || !p.values.length || p.values.some((v) => !Number.isInteger(v)))) return "Each swept parameter needs a name and whole-number values.";
  if (!s.params.length && s.designs.length < 2) return "Sweep a parameter or give two or more architectures.";
  if (!(Number.isFinite(s.periodNs) && s.periodNs >= 0.5 && s.periodNs <= 1000)) return "Clock period must be 0.5 to 1000 ns.";
  if (s.clock !== null && (typeof s.clock !== "string" || !/^[A-Za-z_]\w{0,63}$/.test(s.clock))) return "Clock must be a signal name.";
  const combos = expand(s.params);
  if (typeof combos === "string" || s.designs.length * combos.length > MAX_POINTS) return `That's more than ${MAX_POINTS} variants. Sweep fewer values.`;
  const names = s.params.map((p) => p.name);
  for (const [where, code] of [["The testbench", s.testbench], ...s.designs.map((d) => [d.name, d.code])]) {
    const pinned = pinnedParams(code, names);
    if (pinned.length) return `${where} sets ${pinned.join(", ")} itself (#(.${pinned[0]}(…)) or defparam), so every variant would get the same value. `
      + `Pass .${pinned[0]}(${pinned[0]}) from a parameter of the same name, or sweep a parameter nothing pins.`;
  }
  return null;
}

/** Every variant of a valid spec: each design × each combination of values. */
export function variantsOf(s: StormSpec): { variant?: string; params: Record<string, number> }[] {
  const combos = expand(s.params) as Record<string, number>[];
  return s.designs.flatMap((d) => combos.map((params) => ({ ...(s.designs.length > 1 ? { variant: d.name } : {}), params })));
}

/** The design and testbench for one variant, or why it can't be made (a parameter not declared, or not rewritten). */
export function variantSource(s: StormSpec, v: { variant?: string; params: Record<string, number> }): { design: string; testbench: string } | string {
  const base = s.designs.find((d) => d.name === (v.variant ?? s.designs[0].name));
  if (!base) return `No design named ${v.variant}.`;
  const design = applyParams(base.code, v.params);
  const decls = paramDecls(design);
  for (const [name, value] of Object.entries(v.params)) {
    const mine = decls.filter((d) => d.name === name);
    if (!mine.length) return `${base.name} has no parameter ${name}.`;
    if (mine.some((d) => d.value !== String(value))) return `Couldn't set ${name} = ${value} in ${base.name}.`;
  }
  return { design, testbench: applyParams(s.testbench, v.params) };
}

const value = (p: StormPoint, o: Objective) => p.metrics[o.key];

/** The objectives every passing point has a number for (an unclocked design has no Fmax, so Fmax drops out). */
export function measuredObjectives(points: StormPoint[], from: Objective[] = OBJECTIVES): Objective[] {
  const ok = points.filter((p) => p.passed && p.serverPassed !== false);
  return ok.length ? from.filter((o) => ok.every((p) => value(p, o) != null)) : [];
}

/** a is at least as good as b on every objective and better on one (both measured on all of them). */
export function dominates(a: StormPoint, b: StormPoint, objectives: Objective[]): boolean {
  let better = false;
  for (const o of objectives) {
    const x = value(a, o), y = value(b, o);
    if (x == null || y == null) return false;
    if (o.minimize ? x > y : x < y) return false;
    if (x !== y) better = true;
  }
  return better;
}

/** The passing, fully measured points that no other such point dominates. */
export function paretoFront(points: StormPoint[], objectives: Objective[]): StormPoint[] {
  const ok = points.filter((p) => p.passed && p.serverPassed !== false && objectives.every((o) => value(p, o) != null));
  return ok.filter((p) => !ok.some((q) => q !== p && dominates(q, p, objectives)));
}

/** A short label for a point: "rca.v W=8 D=2". */
export const pointLabel = (p: Pick<StormPoint, "variant" | "params">) =>
  [p.variant, ...Object.entries(p.params).map(([k, v]) => `${k}=${v}`)].filter(Boolean).join(" ") || "design";

/** All points as CSV: variant, parameters, pass, then every metric any point has. */
export function toCsv(points: StormPoint[]): string {
  // Text cells: quoted when needed, and a leading = + - @ made inert so a spreadsheet can't run it as a formula.
  const esc = (t: string) => { const v = /^[=+\-@\t\r]/.test(t) ? `'${t}` : t; return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
  const variant = points.some((p) => p.variant);
  const params = [...new Set(points.flatMap((p) => Object.keys(p.params)))];
  const metrics = [...OBJECTIVES.map((o) => o.key), "wnsNs"].filter((k) => points.some((p) => p.metrics[k] != null));
  const server = points.some((p) => p.serverPassed !== undefined);
  const flag = (b: boolean | null | undefined) => (b == null ? "" : String(b));
  const rows = points.map((p) => [...(variant ? [esc(p.variant ?? "")] : []), ...params.map((k) => String(p.params[k] ?? "")), flag(p.passed),
                                  ...(server ? [flag(p.serverPassed)] : []), ...metrics.map((k) => (p.metrics[k] == null ? "" : String(p.metrics[k]))), esc(p.note ?? "")].join(","));
  return [[...(variant ? ["variant"] : []), ...params, "passed", ...(server ? ["serverPassed"] : []), ...metrics, "note"].join(","), ...rows].join("\n") + "\n";
}
