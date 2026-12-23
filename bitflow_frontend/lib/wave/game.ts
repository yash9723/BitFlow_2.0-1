/**
 * lib/wave/game.ts — Wave of the Day (/wave): the rules. Pure (server and browser), and knows no puzzle: those stay on the
 * server (lib/wave/server.ts). You see the inputs of sixteen clock cycles and the start of the output `y`, and write the one line
 * of Verilog that makes it. A try runs like a testbench: until its first wrong cycle, which then shows what y really was.
 *   kind "wire"   assign y = …;
 *   kind "reg"    y starts at 0 and `y <= …;` runs at every rising edge, so y in one cycle comes from the cycle before
 * Self-check: scripts/wave-day.check.ts.
 */
import { evaluateIn, identifiers, parseExpr, widthOf, type Expr, type Widths } from "@/lib/studio/expr";

export const CYCLES = 16, TRIES = 6, MAX_CHARS = 120, XP = 20;
export type Kind = "wire" | "reg";
/** What everyone may see of a puzzle. shown: y in the cycles known at the start. */
export interface Puzzle { n: number; day: string; kind: Kind; inputs: { name: string; width: number; wave: number[] }[]; width: number; shown: number[]; par: number }

export const widthsOf = (p: Pick<Puzzle, "inputs" | "kind" | "width">): Widths => ({ ...Object.fromEntries(p.inputs.map((i) => [i.name, i.width])), ...(p.kind === "reg" ? { y: p.width } : {}) });

/** Logic gates an expression takes, by a fixed price for each operator: a bit of ~ & | ^ is one gate. Picking bits and writing numbers is only wiring. */
export function gates(e: Expr, widths: Widths): number {
  /** Bits that matter to the price: a bare number is only as wide as what it meets, where Verilog would say 32. */
  const w = (x: Expr): number => (x.k === "num" ? x.w ?? 0 : x.k === "cond" ? Math.max(w(x.a), w(x.b)) : x.k === "un" && x.op === "~" ? w(x.e) : x.k === "bin" && "+-&|^".includes(x.op) ? Math.max(w(x.l), w(x.r)) : widthOf(x, widths));
  switch (e.k) {
    case "num": case "id": case "sel": return 0;
    case "un": return gates(e.e, widths) + (e.op === "~" ? w(e.e) : e.op === "!" ? Math.max(1, w(e.e)) : Math.max(0, w(e.e) - 1));
    case "cond": return gates(e.c, widths) + Math.max(0, w(e.c) - 1) + gates(e.a, widths) + gates(e.b, widths) + 3 * Math.max(1, w(e.a), w(e.b));
    case "bin": {
      const n = Math.max(1, w(e.l), w(e.r)), own = e.op === "&&" || e.op === "||" ? 1 + Math.max(0, w(e.l) - 1) + Math.max(0, w(e.r) - 1)
        : e.op === "==" || e.op === "!=" ? 2 * n - 1 : e.op === "+" || e.op === "-" ? 5 * n : e.op === "<" || e.op === ">" || e.op === "<=" || e.op === ">=" ? 4 * n : n;
      return own + gates(e.l, widths) + gates(e.r, widths);
    }
  }
}
export const PRICES: [string, string][] = [["~  &  |  ^", "1 a bit"], ["==  !=", "2 a bit, less 1"], ["?:", "3 a bit"], ["<  >  <=  >=", "4 a bit"], ["+  -", "5 a bit"], ["&a  |a  ^a", "1 a bit, less 1"], ["a[2]  a[1:0]  3", "free"]];

/** The line as an expression, or what's wrong with it. */
export function read(src: string, p: Pick<Puzzle, "inputs" | "kind" | "width">): { ok: true; expr: Expr; gates: number } | { ok: false; error: string } {
  if (src.length > MAX_CHARS) return { ok: false, error: `Keep it under ${MAX_CHARS} characters.` };
  const line = src.trim().replace(/^assign\s+y\s*=(?!=)|^y\s*<?=(?!=)/, "").replace(/;\s*$/, "");
  if (!line.trim()) return { ok: false, error: "Write an expression, such as a & b." };
  if (/<<|>>|[{}*/%]/.test(line)) return { ok: false, error: "Only ~ & | ^ + - == != < > <= >= && || ! and ?: work here." };
  const widths = widthsOf(p);
  try {
    const expr = parseExpr(line), other = identifiers(expr).find((n) => !(n in widths));
    if (other === "y") return { ok: false, error: "y can't use itself today: it's a wire." };
    if (other) return { ok: false, error: `There's no ${other}. Use ${Object.keys(widths).join(", ")}.` };
    widthOf(expr, widths);
    return { ok: true, expr, gates: gates(expr, widths) };
  } catch (e) { const m = (e as Error).message; return { ok: false, error: `${m[0].toUpperCase()}${m.slice(1)}.` }; }
}

/** y in every cycle, if this were the circuit. */
export function wave(e: Expr, p: Pick<Puzzle, "inputs" | "kind" | "width">): number[] {
  const widths = widthsOf(p), out: number[] = p.kind === "reg" ? [0] : [];
  for (let t = 0; out.length < CYCLES; t++) out.push(Number(evaluateIn(e, p.width, widths, { ...Object.fromEntries(p.inputs.map((i) => [i.name, i.wave[t]])), ...(p.kind === "reg" ? { y: out[t] } : {}) })));
  return out;
}

/** One try: right for this many cycles (CYCLES when it solves the puzzle), and what it cost. */
export interface Try { text: string; right: number; gates: number }
export const solves = (t: Try) => t.right >= CYCLES;
/** Which try solved it (from 1), and the lightest line that did. Tries left over can go into a lighter one. */
export function result(tries: readonly Try[]): { at: number; gates: number } | null {
  const at = tries.findIndex(solves) + 1;
  return at ? { at, gates: Math.min(...tries.filter(solves).map((t) => t.gates)) } : null;
}
export const againstPar = (gates: number, par: number) => (gates === par ? "par" : gates > par ? `par +${gates - par}` : `${par - gates} under par`);
/** The result to share: how far each try got, never what was in it. */
export function shareText(p: Pick<Puzzle, "n" | "par">, tries: readonly Try[], url: string): string {
  const r = result(tries), score = r ? `${r.at}/${TRIES}, ${r.gates} gate${r.gates === 1 ? "" : "s"} (${againstPar(r.gates, p.par)})` : `X/${TRIES}`;
  return `BitFlow Wave ${p.n}: ${score}\n${tries.map((t) => "🟩".repeat(t.right) + (solves(t) ? "" : "🟥" + "⬛".repeat(CYCLES - t.right - 1))).join("\n")}\n${url}`;
}
