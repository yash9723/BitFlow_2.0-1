/**
 * lib/debug.ts — the time-travel debugger (components/debug/TimeTravel.tsx): the learner's own run,
 * stepped one clock cycle at a time, and "why does this signal have this value?" answered one step
 * at a time, back through the line that drives it and back across clock edges to where it started.
 * Pure, so scripts/debug.check.ts tests it. Builds on lib/trace.ts ("Trace the bug").
 *
 * Only the learner's design and the public testbench are involved: hidden tests never reach here.
 */
import type { ParsedVcd, VcdSignal } from "@/lib/vcd-parser";
import { activeLine, rhsSignals, show, valueAt } from "@/lib/trace";
import { blank, driverOf, type SourceFile } from "@/lib/verilog-lang";

const CLOCK = /^(clk|clock|.*_clk)$/i;
const leaf = (name: string) => name.slice(name.lastIndexOf(".") + 1);
/** What a testbench prints when a check fails. */
const FAILURE = /^\s*(FAIL|ERROR|MISMATCH|WRONG)\b/i;

// ── Failures, with the time they happened ──────────────────────────────────────

/**
 * The testbench with every failure message stamped with the simulation time:
 * `$display("FAIL: y=%b", y)` becomes `$display("@%0t FAIL: y=%b", $time, y)`. Used for the
 * debugger's own run only; the learner's testbench and normal runs are left as they are.
 */
export function instrumentFails(tb: string): string {
  const masked = blank(tb);   // comments blanked, so only real calls match
  let out = "", from = 0;
  for (const m of masked.matchAll(/\$(display|error)\s*\(/g)) {
    let k = m.index! + m[0].length;
    while (/\s/.test(tb[k] ?? "")) k++;
    if (tb[k] !== '"') continue;
    let end = k + 1;
    while (end < tb.length && tb[end] !== '"') end += tb[end] === "\\" ? 2 : 1;
    const text = tb.slice(k + 1, end);
    if (!FAILURE.test(text)) continue;
    out += `${tb.slice(from, k)}"@%0t ${text}", $time`;
    from = end + 1;
  }
  return out + tb.slice(from);
}

export interface Failure { time: number; text: string }
/** The stamped failure lines of a run's output, in order. */
export function failTimes(stdout: string): Failure[] {
  return stdout.split("\n").flatMap((l) => {
    const m = /^\s*@(\d+)\s+(.*)$/.exec(l);
    return m && FAILURE.test(m[2]) ? [{ time: Number(m[1]), text: m[2].trim() }] : [];
  });
}

// ── The timeline ───────────────────────────────────────────────────────────────

/**
 * One step of the debugger. With a clock, a frame is one clock cycle: `edge` is the rising edge that
 * starts it, and values are read at `time`, just before the next edge, when everything has settled
 * (the values that edge will sample). The first frame is the time before the first edge. Without a
 * clock, a frame is each moment something changed.
 */
export interface Frame { index: number; edge: number | null; time: number }

export const clockOf = (vcd: ParsedVcd): VcdSignal | null =>
  vcd.signals.find((s) => s.width === 1 && CLOCK.test(leaf(s.name))) ?? null;

const rising = (clk: VcdSignal) => {
  const out: number[] = [];
  let prev = "x";
  for (const c of clk.changes) { if (prev === "0" && c.value === "1") out.push(c.time); prev = c.value; }
  return out;
};

export function frames(vcd: ParsedVcd): Frame[] {
  const clk = clockOf(vcd), edges = clk ? rising(clk) : [];
  if (edges.length) {
    const out: Frame[] = edges[0] > 0 ? [{ index: 0, edge: null, time: edges[0] - 1 }] : [];
    edges.forEach((e, i) => out.push({ index: out.length, edge: e, time: i + 1 < edges.length ? edges[i + 1] - 1 : Math.max(vcd.maxTime, e) }));
    return out;
  }
  const times = [...new Set(vcd.signals.flatMap((s) => s.changes.map((c) => c.time)))].sort((a, b) => a - b);
  return times.map((t, i) => ({ index: i, edge: null, time: i + 1 < times.length ? times[i + 1] - 1 : t }));
}

/** The frame a moment belongs to. */
export function frameAt(list: Frame[], t: number): number {
  const i = list.findIndex((f) => f.time >= t);
  return i < 0 ? list.length - 1 : i;
}

export interface Row { name: string; width: number; value: string; changed: boolean; unknown: boolean }
/** Every signal (the clock aside) at a frame, and whether it changed since the frame before. */
export function snapshot(vcd: ParsedVcd, list: Frame[], i: number): Row[] {
  const clk = clockOf(vcd), f = list[i], before = list[i - 1];
  return vcd.signals.filter((s) => s !== clk).map((s) => {
    const v = valueAt(s, f.time) ?? "x";
    return { name: s.name, width: s.width, value: v, changed: !!before && valueAt(s, before.time) !== v, unknown: /[xz]/i.test(v) };
  });
}

/**
 * The first frame where a signal goes unknown (x or z) after a frame where nothing was: the X a
 * design shows before its reset is normal, so that one doesn't count. Null if there's none.
 */
export function firstX(vcd: ParsedVcd, list: Frame[]): { index: number; names: string[] } | null {
  let clean = false;
  for (let i = 0; i < list.length; i++) {
    const names = snapshot(vcd, list, i).filter((r) => r.unknown).map((r) => r.name);
    if (!names.length) clean = true;
    else if (clean) return { index: i, names };
  }
  return null;
}

// ── Why does it have this value? ───────────────────────────────────────────────

export interface WhyStep {
  /** The signal (relative to the design), its value, and when it took that value. */
  name: string; value: string; setAt: number;
  /**
   * clocked: a register, set on a clock edge from what its inputs held just before;
   * comb: follows its inputs at the same moment; input: driven by the testbench;
   * unknown: no line found that drives it.
   */
  kind: "clocked" | "comb" | "input" | "unknown";
  file: string | null; line: number | null; source: string | null;
  /** When its inputs were read, and what they held then. Following one is the next step back. */
  sampledAt: number;
  inputs: { name: string; value: string }[];
}

/**
 * One step back from `name` at time t. `files` are the design files plus, optionally, the testbench
 * (named `testbench`), so a design input can be traced to the testbench line that sets it.
 */
export function why(files: SourceFile[], vcd: ParsedVcd, name: string, t: number, testbench = "tb.v"): WhyStep {
  const sig = vcd.signals.find((s) => s.name === name);
  const value = sig ? valueAt(sig, t) ?? "x" : "x";
  let setAt = 0;
  for (const c of sig?.changes ?? []) { if (c.time > t) break; setAt = c.time; }
  const base: WhyStep = { name, value, setAt, kind: "unknown", file: null, line: null, source: null, sampledAt: t, inputs: [] };
  const scope = name.includes(".") ? name.slice(0, name.lastIndexOf(".")) : "";
  const prefix = scope ? `${scope}.` : "";
  const loc = driverOf(files, leaf(name), scope);
  if (!loc) return base;
  const code = files.find((f) => f.name === loc.file)?.text ?? "";
  if (loc.file === testbench) {
    return { ...base, kind: "input", file: loc.file, line: loc.line, source: code.split("\n")[loc.line - 1]?.trim() ?? null };
  }
  const line = activeLine(code, leaf(name), loc.line, vcd, prefix, setAt);
  const clocked = /<=/.test(blank(code).split("\n")[line - 1] ?? "");
  const sampledAt = clocked ? Math.max(0, setAt - 1) : t;
  const inputs = rhsSignals(code, line)
    .filter((n) => !CLOCK.test(n) && (clocked || n !== leaf(name)))
    .flatMap((n) => {
      const s = vcd.signals.find((x) => x.name === prefix + n);
      return s ? [{ name: s.name, value: valueAt(s, sampledAt) ?? "x" }] : [];
    });
  return { ...base, kind: clocked ? "clocked" : "comb", file: loc.file, line, source: code.split("\n")[line - 1]?.trim() ?? null, sampledAt, inputs };
}

/** A value as the learner reads it: decimal for buses, 0/1 for bits, x/z as they are. */
export const shown = show;
