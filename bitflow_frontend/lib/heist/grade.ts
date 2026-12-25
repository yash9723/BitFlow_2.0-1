/**
 * lib/heist/grade.ts — grading a Silicon Heist answer with the formal checker (Yosys + Z3, /formal on the backend).
 * Nothing is compared against a stored flag: every answer is checked against the design itself, so any correct
 * answer counts and there is no secret to leak.
 *
 *   trigger    the answer drives the trojaned design cycle by cycle after reset; the payload must fire (BMC fails)
 *   patch      the answer and the clean golden design run side by side from reset; every output must match on
 *              every input sequence within `depth` cycles (BMC passes)
 *   consttime  two copies of the answer get different guesses (anyconst); `done` must rise on the same cycle in
 *              both, `ok` must not differ before it, must be right when it rises, and must come within maxLatency
 *   detect     the answer's assertions must hold on the clean design and fail on the trojaned one
 *   proof      the answer goes into the challenge's own harnesses (lib/heist/famous.ts), and each must give its verdict
 *
 * Player code is read with `read_verilog -formal`, so assume/restrict in it would make any property vacuous:
 * those, macros and includes are refused, and an unsatisfiable-assumptions result is a fail.
 *
 *   jobsFor(ch, answer)    -> { jobs } | { error }   pure: what to run and the verdict each run must give
 */
import { ANSWER, type Challenge, type Check, type ConstTimeChallenge, type DetectChallenge, type PatchChallenge, type Port, type ProofChallenge, type TriggerChallenge } from "@/lib/heist/types";
import { parseVcd } from "@/lib/vcd-parser";

export interface FormalJob extends Pick<Check, "tell"> { design: string; harness: string; depth: number; want: "passed" | "failed"; label: string; miss?: string }
export type Jobs = { jobs: FormalJob[] } | { error: string };

export const MAX_CODE = 20_000;
export const MAX_PROPERTY = 3_000;
// Attributes too (but not `@(*)`): `(* top *)` would let an answer pick the top module and drop the harness.
const FORBIDDEN = /\b(assume|restrict|anyconst|anyseq|allconst|allseq)\b|`|\(\*(?!\s*\))/;

const decl = (p: Port) => (p.width > 1 ? `[${p.width - 1}:0] ` : "");
const conn = (ports: Port[]) => ports.map((p) => `.${p.name}(${p.name})`).join(", ");
const wires = (ports: Port[]) => ports.map((p) => `  wire ${decl(p)}${p.name};`).join("\n");
/** A free input every cycle: a port of the harness top, which the solver may drive however it likes. */
const freeIns = (ports: Port[]) => ports.map((p) => `, input ${decl(p)}${p.name}`).join("");

const RESET = `  reg [7:0] step = 8'd0;
  always @(posedge clk) if (step != 8'hff) step <= step + 8'd1;
  wire rst = step == 8'd0;   // reset on the first edge, so every register starts known`;

/** Refuse code that could make a proof vacuous or reach outside the harness. */
export function cleanCode(code: string, max: number): string | null {
  if (!code.trim()) return "Paste your answer first.";
  if (code.length > max) return `Keep it under ${max.toLocaleString()} characters.`;
  if (FORBIDDEN.test(code)) return "Answers can't use assume, restrict, anyconst/anyseq, (* attributes *), macros (`) or includes.";
  return null;
}

/** The trigger answer: one line per cycle, each input in hex. Returns rows of BigInt or an error. */
export function parseTrigger(ch: TriggerChallenge, answer: string): bigint[][] | string {
  const lines = answer.split(/\r?\n/).map((l) => l.replace(/\/\/.*$/, "").trim()).filter(Boolean);
  if (!lines.length) return "Enter at least one cycle.";
  if (lines.length > ch.maxCycles) return `At most ${ch.maxCycles} cycles.`;
  const rows: bigint[][] = [];
  for (const [i, line] of lines.entries()) {
    const cells = line.split(/[\s,]+/).map((c) => c.replace(/^0x/i, ""));
    if (cells.length !== ch.inputs.length) return `Line ${i + 1}: give ${ch.inputs.length} value${ch.inputs.length > 1 ? "s" : ""} (${ch.inputs.map((p) => p.name).join(", ")}).`;
    const row: bigint[] = [];
    for (const [j, cell] of cells.entries()) {
      if (!/^[0-9a-f]{1,16}$/i.test(cell)) return `Line ${i + 1}: "${cell.slice(0, 20)}" isn't a hex number.`;
      const v = BigInt(`0x${cell}`);
      if (v >> BigInt(ch.inputs[j].width)) return `Line ${i + 1}: ${ch.inputs[j].name} is ${ch.inputs[j].width} bits wide.`;
      row.push(v);
    }
    rows.push(row);
  }
  return rows;
}

function triggerJobs(ch: TriggerChallenge, answer: string): Jobs {
  const rows = parseTrigger(ch, answer);
  if (typeof rows === "string") return { error: rows };
  // Values are validated numbers, written as sized hex literals: nothing the player typed reaches the source.
  const drive = ch.inputs.map((p, j) => {
    const cases = rows.map((r, i) => `      8'd${i + 1}: ${p.name} = ${p.width}'h${r[j].toString(16)};`).join("\n");
    return `  reg ${decl(p)}${p.name};\n  always @* case (step)\n${cases}\n      default: ${p.name} = ${p.width}'h0;\n    endcase`;
  }).join("\n");
  const harness = `(* top *) module heist_top(input clk);
${RESET}
${drive}
${wires(ch.outputs)}
  ${ch.top} dut(.clk(clk), .rst(rst), ${conn([...ch.inputs, ...ch.outputs])});
  always @* if (step != 8'd0) assert(!(${ch.payload}));
endmodule
`;
  return { jobs: [{ design: ch.source, harness, depth: rows.length + 3, want: "failed", label: "the payload fires" }] };
}

/** A server-side design renamed so it can sit beside the player's module of the same name. */
export const renamed = (src: string, top: string, as: string) => src.replace(new RegExp(`\\bmodule\\s+${top}\\b`), `module ${as}`);

function patchJobs(ch: PatchChallenge, answer: string): Jobs {
  const bad = cleanCode(answer, MAX_CODE);
  if (bad) return { error: bad };
  if (!new RegExp(`\\bmodule\\s+${ch.top}\\b`).test(answer)) return { error: `Keep the module name: module ${ch.top}.` };
  const outs = (tag: string) => ch.outputs.map((p) => ({ ...p, name: `${p.name}_${tag}` }));
  const bind = (tag: string) => [...ch.inputs.map((p) => `.${p.name}(${p.name})`), ...ch.outputs.map((p) => `.${p.name}(${p.name}_${tag})`)].join(", ");
  const harness = `${renamed(ch.golden, ch.top, "heist_ref")}
(* top *) module heist_top(input clk${freeIns(ch.inputs)});
${RESET}
${wires(outs("p"))}
${wires(outs("r"))}
  ${ch.top} yours(.clk(clk), .rst(rst), ${bind("p")});
  heist_ref clean(.clk(clk), .rst(rst), ${bind("r")});
  always @* if (step != 8'd0) begin
${ch.outputs.map((p) => `    assert(${p.name}_p == ${p.name}_r);`).join("\n")}
  end
endmodule
`;
  // Witness: the same harness with the trojaned original beside the answer must still find the difference. If it
  // can't, the answer is constraining the harness (driving an input, hiding the asserts) and proves nothing.
  const witness = `${renamed(ch.golden, ch.top, "heist_ref")}
${renamed(ch.source, ch.top, "heist_orig")}
(* top *) module heist_top(input clk${freeIns(ch.inputs)});
${RESET}
${wires(outs("p"))}
${wires(outs("o"))}
${wires(outs("r"))}
  ${ch.top} yours(.clk(clk), .rst(rst), ${bind("p")});
  heist_orig trojan(.clk(clk), .rst(rst), ${bind("o")});
  heist_ref clean(.clk(clk), .rst(rst), ${bind("r")});
  always @* if (step != 8'd0) begin
${ch.outputs.map((p) => `    assert(${p.name}_o == ${p.name}_r);`).join("\n")}
  end
endmodule
`;
  return { jobs: [
    { design: answer, harness, depth: ch.depth, want: "passed", label: "matches the clean design on every input" },
    { design: answer, harness: witness, depth: ch.depth, want: "failed", label: "leaves the harness free" },
  ] };
}

function constTimeJobs(ch: ConstTimeChallenge, answer: string): Jobs {
  const bad = cleanCode(answer, MAX_CODE);
  if (bad) return { error: bad };
  if (!new RegExp(`\\bmodule\\s+${ch.top}\\b`).test(answer)) return { error: `Keep the module name: module ${ch.top}.` };
  const w = `[${ch.guessWidth - 1}:0]`;
  const harness = `(* top *) module heist_top(input clk);
${RESET}
  wire start = step == 8'd1;
  (* anyconst *) reg ${w} ga;
  (* anyconst *) reg ${w} gb;
  wire da, db, oka, okb;
  ${ch.top} a(.clk(clk), .rst(rst), .start(start), .guess(ga), .done(da), .ok(oka));
  ${ch.top} b(.clk(clk), .rst(rst), .start(start), .guess(gb), .done(db), .ok(okb));
  reg fin = 1'b0;
  always @(posedge clk) if (da) fin <= 1'b1;
  always @* if (step != 8'd0) begin
    assert(da == db);                       // when it answers can't depend on the guess
    if (!da && !fin) assert(oka == okb);    // nor can anything it shows before then
    if (da) assert(oka == (ga == ${ch.secret}));
    if (step == 8'd${ch.maxLatency + 2}) assert(fin || da);
  end
endmodule
`;
  // Witness: beside your two copies, two copies of the leaky original on the same guesses must be caught leaking,
  // by its timing or by its `ok` before `done`.
  const witness = `${renamed(ch.source, ch.top, "heist_orig")}
(* top *) module heist_top(input clk);
${RESET}
  wire start = step == 8'd1;
  (* anyconst *) reg ${w} ga;
  (* anyconst *) reg ${w} gb;
  wire da, db, oka, okb, la, lb, lka, lkb;
  ${ch.top} a(.clk(clk), .rst(rst), .start(start), .guess(ga), .done(da), .ok(oka));
  ${ch.top} b(.clk(clk), .rst(rst), .start(start), .guess(gb), .done(db), .ok(okb));
  heist_orig c(.clk(clk), .rst(rst), .start(start), .guess(ga), .done(la), .ok(lka));
  heist_orig d(.clk(clk), .rst(rst), .start(start), .guess(gb), .done(lb), .ok(lkb));
  reg lfin = 1'b0;
  always @(posedge clk) if (la) lfin <= 1'b1;
  always @* if (step != 8'd0) begin
    assert(la == lb);                        // the original leaks through when it answers,
    if (!la && !lfin) assert(lka == lkb);    // or through what it shows before then
  end
endmodule
`;
  return { jobs: [
    { design: answer, harness, depth: ch.maxLatency + 3, want: "passed", label: "constant-time and correct" },
    { design: answer, harness: witness, depth: ch.maxLatency + 3, want: "failed", label: "leaves the harness free" },
  ] };
}

function detectJobs(ch: DetectChallenge, answer: string): Jobs {
  const bad = cleanCode(answer, MAX_PROPERTY);
  if (bad) return { error: bad };
  const not = onlyAssertions(answer);
  if (not) return { error: not };
  const harness = `(* top *) module heist_top(input clk${freeIns(ch.inputs)});
${RESET}
${wires(ch.outputs)}
  ${ch.top} dut(.clk(clk), .rst(rst), ${conn([...ch.inputs, ...ch.outputs])});
  // ---- yours ----
${answer}
  // ---------------
endmodule
`;
  return { jobs: [
    { design: ch.clean, harness, depth: ch.depth, want: "passed", label: "holds on the clean design" },
    { design: ch.source, harness, depth: ch.depth, want: "failed", label: "catches the trojan" },
  ] };
}

const noComments = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/.*$/gm, "");
const onlyAssertions = (answer: string) =>
  /\b(module|endmodule|initial)\b/.test(answer) ? "Write only the assertions: no module, endmodule or initial." : !/\bassert\b/.test(answer) ? "Your answer needs at least one assert." : null;

function proofJobs(ch: ProofChallenge, answer: string): Jobs {
  const code = noComments(answer);
  const bad = cleanCode(answer, ch.module ? MAX_CODE : MAX_PROPERTY)
    ?? (ch.module ? (new RegExp(`\\bmodule\\s+${ch.module}\\b`).test(code) ? null : `Keep the module name: module ${ch.module}.`) : onlyAssertions(code))
    ?? ch.refuse?.find((r) => r.re.test(code))?.why;
  if (bad) return { error: bad };
  const put = (text: string) => text.split(ANSWER).join(answer);
  return { jobs: ch.checks.map((c) => ({ ...c, design: put(c.design), harness: put(c.harness) })) };
}

export function jobsFor(ch: Challenge, answer: string): Jobs {
  switch (ch.kind) {
    case "proof": return proofJobs(ch, answer);
    case "division": return { jobs: [] };        // worked out, not proved: judgeDivision in lib/heist/famous.ts
    case "trigger": return triggerJobs(ch, answer);
    case "patch": return patchJobs(ch, answer);
    case "consttime": return constTimeJobs(ch, answer);
    case "detect": return detectJobs(ch, answer);
  }
}

export interface FormalOutcome { status: string; assumptionsUnsat?: boolean; error?: string; vcd_base64?: string | null }

/** Did one run give the verdict it had to? An error or vacuous assumptions never counts. */
export const met = (job: FormalJob, r: FormalOutcome) => !r.assumptionsUnsat && r.status === job.want;

/** The harness's signals in the first cycle of the solver's counterexample. */
function firstCycle(vcd: string): (signal: string) => bigint {
  const { signals } = parseVcd(Buffer.from(vcd, "base64").toString("latin1"), "heist_top");
  const first = new Map(signals.map((s) => [s.name, s.changes[0]?.value ?? "0"]));
  return (name) => BigInt(`0b${(first.get(name) ?? "0").replace(/[^01]/g, "0") || "0"}`);
}

/** Plain words for a run that didn't give the verdict it had to. */
export function missMessage(job: FormalJob, r: FormalOutcome): string {
  if (r.status === "error") return `The checker couldn't run your answer: ${(r.error ?? "it didn't compile").split("\n").slice(-3).join(" ")}`;
  if (r.assumptionsUnsat) return "Your answer constrains the inputs so nothing can happen. Remove the constraint.";
  if (job.tell && r.status === "failed" && r.vcd_base64) try { return job.tell(firstCycle(r.vcd_base64)); } catch { /* the plain words below do */ }
  return job.miss ?? ({
    "the payload fires": "That sequence doesn't fire the trojan.",
    "matches the clean design on every input": "Some input sequence still makes your design differ from the clean one.",
    "constant-time and correct": "Your checker's timing or result still depends on the guess, or it isn't right.",
    "holds on the clean design": "Your assertion also fails on the clean design: it flags behaviour that's fine.",
    "catches the trojan": "Your assertion holds on the trojaned design too: it doesn't catch the trojan.",
    "leaves the harness free": "Your design drives or constrains the checker's inputs, so the check proves nothing. Keep the original ports.",
  } as Record<string, string>)[job.label] ?? "Not yet.";
}
