/**
 * lib/home/line.ts — the landing page's one line of Verilog, `out <= …;`, as a circuit. The line sits in a small module with the
 * Living Chip's ports (moduleOf). Its own counters step x, y and t, so the circuit makes one pixel per clock tick, W × H of them a
 * picture. The gates are made here, in the browser, straight from the expression (lib/studio/expr.ts), with no compiler to download.
 * Pure. Self-check: scripts/home-line.check.ts, against the expression's own meaning, Yosys, and the finished layouts.
 */
import type { Bit, BoardNetlist } from "@/lib/gate-sim";
import { identifiers, parseExpr, widthOf, type Expr, type Widths } from "@/lib/studio/expr";

export const W = 160, H = 90, MAX_CHARS = 60;
/** The operators a tap can put between x and y. Each of these lines has a finished layout. */
export const TAPS = ["^", "&", "|", "+", "-"] as const;
export type Tap = (typeof TAPS)[number];
/** Each tap's file in layout/tiles/home, and its layout in lib/home/lines.json (scripts/make-home-lines.ts). */
export const FILES: Record<Tap, string> = { "^": "xor", "&": "and", "|": "or", "+": "add", "-": "sub" };
export const lineOf = (op: Tap) => `(x ${op} y) + t`;
export const FIRST = lineOf("^");
const NAMES: Widths = { x: 8, y: 8, t: 8 };

/** The whole file, with the line in it. `in` is how far t moves with every picture. */
export const moduleOf = (line: string) => `module tile (
  input            clk, rst,
  input      [7:0] in,
  output reg [7:0] out
);
  reg [7:0] x, y, t;
  always @(posedge clk)
    if (rst) {x, y, t, out} <= 0;
    else begin
      out <= ${line};
      x <= x == ${W - 1} ? 0 : x + 1;
      if (x == ${W - 1}) y <= y == ${H - 1} ? 0 : y + 1;
      if (x == ${W - 1} && y == ${H - 1}) t <= t + in;
    end
endmodule`;

/** What was typed, as an expression, or what's wrong with it in plain words. */
export function readLine(src: string): { ok: true; line: string; expr: Expr } | { ok: false; error: string } {
  const line = src.trim().replace(/^out\s*<?=(?!=)/, "").replace(/;\s*$/, "").trim();
  if (!line) return { ok: false, error: "Write something with x, y and t, such as (x & y) + t." };
  if (line.length > MAX_CHARS) return { ok: false, error: `Keep it under ${MAX_CHARS} characters.` };
  if (/<<|>>|[{}*/%]/.test(line)) return { ok: false, error: "Use ~ & | ^ + - and comparisons here. The Bench takes the rest of Verilog." };
  try {
    const expr = parseExpr(line), other = identifiers(expr).find((n) => !(n in NAMES));
    if (other) return { ok: false, error: `There's no ${other} here. Use x, y and t.` };
    widthOf(expr, NAMES);
    return { ok: true, line, expr };
  } catch (e) { const m = (e as Error).message; return { ok: false, error: `${m[0].toUpperCase()}${m.slice(1)}.` }; }
}

/* ── Gates ─────────────────────────────────────────────────────────────────────────────────────── */

/** One gate of the line: what it is, what it reads, the wire it drives, and which bit of the result it works on. */
export interface LineGate { type: "NOT" | "AND" | "OR" | "XOR"; in: Bit[]; out: number; bit: number }

/** Makes gates as they're asked for, and never the same one twice. A gate whose answer is already known isn't made. */
function maker() {
  let next = 2, bit = 0;
  const made: LineGate[] = [], known = new Map<string, Bit>(), inverse = new Map<Bit, Bit>();
  const gate = (type: LineGate["type"], ...ins: Bit[]): Bit => {
    const key = `${type} ${[...ins].sort().join(" ")}`, had = known.get(key); if (had !== undefined) return had;
    const out = next++; made.push({ type, in: ins, out, bit }); known.set(key, out); return out;
  };
  const not = (a: Bit): Bit => {
    if (a === "0") return "1"; if (a === "1") return "0";
    const had = inverse.get(a); if (had !== undefined) return had;
    const y = gate("NOT", a); inverse.set(a, y); inverse.set(y, a); return y;
  };
  const and = (a: Bit, b: Bit): Bit => (a === "0" || b === "0" || inverse.get(a) === b ? "0" : a === "1" || a === b ? b : b === "1" ? a : gate("AND", a, b));
  const or = (a: Bit, b: Bit): Bit => (a === "1" || b === "1" || inverse.get(a) === b ? "1" : a === "0" || a === b ? b : b === "0" ? a : gate("OR", a, b));
  const xor = (a: Bit, b: Bit): Bit => (a === "0" ? b : b === "0" ? a : a === "1" ? not(b) : b === "1" ? not(a) : a === b ? "0" : inverse.get(a) === b ? "1" : gate("XOR", a, b));
  const mux = (s: Bit, a: Bit, b: Bit): Bit => (a === b ? a : or(and(s, a), and(not(s), b)));
  /** a + b + carry, lowest bit first; the carry out too. */
  const add = (a: Bit[], b: Bit[], carry: Bit) => {
    let c = carry; const sum = a.map((x, i) => { bit = i; const p = xor(x, b[i]), s = xor(p, c); c = or(and(x, b[i]), and(p, c)); return s; });
    return { sum, carry: c };
  };
  /** One answer per bit, each gate made on the way noted as that bit's. */
  const each = (n: number, f: (i: number) => Bit) => Array.from({ length: n }, (_, i) => { bit = i; return f(i); });
  return { wire: () => next++, made, not, and, or, xor, mux, add, each, first: () => { bit = 0; } };
}

/** The expression's bits, lowest first, at width `ctx` or its own if that's wider: the same rules as `ev` in lib/studio/expr.ts. */
function build(e: Expr, ctx: number, widths: Widths, wires: Record<string, Bit[]>, m: ReturnType<typeof maker>): Bit[] {
  const w = Math.max(ctx, widthOf(e, widths)), fit = (b: Bit[], n = w) => Array.from({ length: n }, (_, i): Bit => b[i] ?? "0");
  const at = (x: Expr, n: number) => build(x, n, widths, wires, m).slice(0, n), own = (x: Expr) => at(x, widthOf(x, widths));
  const any = (b: Bit[]) => { m.first(); return b.reduce((a, x) => m.or(a, x), "0" as Bit); };
  switch (e.k) {
    case "num": return Array.from({ length: w }, (_, i): Bit => (e.v >> BigInt(i) & BigInt(1) ? "1" : "0"));
    case "id": return fit(wires[e.name]);
    case "sel": return fit(wires[e.name].slice(e.lo, e.hi + 1));
    case "un": {
      if (e.op === "~") { const b = at(e.e, w); return m.each(w, (i) => m.not(b[i])); }
      const b = own(e.e); m.first();
      return fit([e.op === "!" ? m.not(any(b)) : e.op === "|" ? any(b) : b.reduce((a, x) => (e.op === "&" ? m.and(a, x) : m.xor(a, x)))]);
    }
    case "cond": { const s = any(own(e.c)), a = at(e.a, w), b = at(e.b, w); return m.each(w, (i) => m.mux(s, a[i], b[i])); }
    case "bin": {
      const { op, l, r } = e;
      if (op === "&&" || op === "||") { const a = any(own(l)), b = any(own(r)); return fit([op === "&&" ? m.and(a, b) : m.or(a, b)]); }
      const compares = ["==", "!=", "<", "<=", ">", ">="].includes(op), n = compares ? Math.max(widthOf(l, widths), widthOf(r, widths)) : w, a = at(l, n), b = at(r, n);
      if (op === "==" || op === "!=") { const differ = any(m.each(n, (i) => m.xor(a[i], b[i]))); return fit([op === "!=" ? differ : m.not(differ)]); }
      if (compares) { // p < q when p - q borrows
        const [p, q] = op === "<" || op === ">=" ? [a, b] : [b, a], less = m.not(m.add(p, m.each(n, (i) => m.not(q[i])), "1").carry);
        return fit([op === "<" || op === ">" ? less : m.not(less)]);
      }
      if (op === "+") return m.add(a, b, "0").sum;
      if (op === "-") return m.add(a, m.each(n, (i) => m.not(b[i])), "1").sum;
      return m.each(n, (i) => (op === "&" ? m.and : op === "|" ? m.or : m.xor)(a[i], b[i]));
    }
  }
}

export interface Circuit {
  net: BoardNetlist;
  /** Only the line's own gates, in the order they settle. The counters aren't in it. */
  gates: LineGate[];
  /** The wires that carry x, y, t and the line's answer, lowest bit first. */
  x: Bit[]; y: Bit[]; t: Bit[]; d: Bit[];
}

/** The gates something needed reads, in the order given. */
function used(gates: LineGate[], wanted: Bit[]): LineGate[] {
  const need = new Set<Bit>(wanted), keep: LineGate[] = [];
  for (let i = gates.length - 1; i >= 0; i--) if (need.has(gates[i].out)) { keep.push(gates[i]); gates[i].in.forEach((b) => need.add(b)); }
  return keep.reverse();
}

/** The whole module as gates and flip-flops. */
export function circuitOf(expr: Expr): Circuit {
  const m = maker(), bus = () => Array.from({ length: 8 }, () => m.wire());
  const clk = m.wire(), rst = m.wire(), step = bus(), x = bus(), y = bus(), t = bus(), out = bus(), wires = { x, y, t, in: step }, widths = { ...NAMES, in: 8 };
  const make = (e: Expr) => build(e, 8, widths, wires, m).slice(0, 8), d = make(expr), gates = used(m.made, d);
  const next: [Bit[], Bit[]][] = [
    [out, d],
    [x, make(parseExpr(`x == ${W - 1} ? 0 : x + 1`))],
    [y, make(parseExpr(`x == ${W - 1} ? (y == ${H - 1} ? 0 : y + 1) : y`))],
    [t, make(parseExpr(`x == ${W - 1} && y == ${H - 1} ? t + in : t`))],
  ];
  const held = next.map(([q, to]) => [q, to.map((b) => m.and(m.not(rst), b))] as const);
  const cells: BoardNetlist["cells"] = used(m.made, held.flatMap(([, to]) => to)).map((g) => ({ type: `$_${g.type}_`, conn: { A: [g.in[0]], ...(g.in.length > 1 ? { B: [g.in[1]] } : {}), Y: [g.out] } }));
  for (const [q, to] of held) q.forEach((b, i) => cells.push({ type: "$_DFF_P_", conn: { C: [clk], D: [to[i]], Q: [b] } }));
  const input = (bits: Bit[]) => ({ direction: "input", bits });
  return { net: { ports: { clk: input([clk]), rst: input([rst]), in: input(step), out: { direction: "output", bits: out } }, cells }, gates, x, y, t, d };
}
