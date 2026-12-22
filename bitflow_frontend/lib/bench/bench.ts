/**
 * lib/bench/bench.ts — BitFlow Bench, the pure part: a task's prompt, its renamed twin, the testbench that runs an answer
 * in step with the reference, and how code is taken out of a model's reply. The tasks themselves are private
 * (lib/bench/server.ts, scripts/build-bench.ts); a few public ones in lib/bench/samples.ts show the format.
 * Self-check: scripts/bench.check.ts.
 */
export type Group = "write" | "test" | "debug";
export interface BenchTask {
  id: string; group: Group;
  /** The description. Names of ports are in `backticks`: those are what the twin renames. */
  spec: string;
  ref: string;
  /** How an input is driven, as a Verilog expression: SELF is its present value, cyc the cycle, any_bit a shared random bit, g. the reference's insides. */
  stim?: Record<string, string>;
  /** Compare an output only while this expression of the reference's ports is true. */
  care?: Record<string, string>;
  /** debug: edits that break the reference. */
  bug?: [from: string, to: string][];
  /** test: the broken copies a testbench must notice (made by scripts/build-bench.ts). */
  mutants?: { id: string; kind: string; line: number; description: string; code: string }[];
}

export interface Port { name: string; out: boolean; signed: boolean; width: number }
export const moduleOf = (ref: string) => /\bmodule\s+(\w+)/.exec(ref)![1];
export const header = (ref: string) => ref.slice(0, ref.indexOf(");") + 2);
export const portsOf = (ref: string): Port[] => [...header(ref).matchAll(/\b(input|output)\s+(?:wire|reg)?\s*(signed)?\s*(?:\[(\d+):0\])?\s*(\w+)/g)]
  .map((m) => ({ name: m[4], out: m[1] === "output", signed: !!m[2], width: m[3] ? Number(m[3]) + 1 : 1 }));

export const buggy = (t: BenchTask) => (t.bug ?? []).reduce((code, [from, to]) => code.replace(from, () => to), t.ref);

/** The same task with every name but clk and rst made meaningless, in the description and in the code. */
export function twin(t: BenchTask): BenchTask {
  const names = new Map([[moduleOf(t.ref), "unit_x"], ...portsOf(t.ref).filter((p) => p.name !== "clk" && p.name !== "rst").map((p, i): [string, string] => [p.name, `io_${i + 1}`])]);
  const code = (s: string) => s.replace(/(?<!')\b[A-Za-z_]\w*\b/g, (w) => names.get(w) ?? w);
  const keys = (r?: Record<string, string>) => r && Object.fromEntries(Object.entries(r).map(([k, v]) => [names.get(k) ?? k, code(v)]));
  return { ...t, id: `${t.id}-twin`, spec: t.spec.replace(/`[^`]+`/g, code), ref: code(t.ref), stim: keys(t.stim), care: keys(t.care), bug: t.bug?.map(([a, b]) => [code(a), code(b)]) };
}

const fence = (code: string) => "```verilog\n" + code + "\n```";
/** What a model is sent. The same for everyone, and shown on /bench for the sample tasks. */
export function prompt(t: BenchTask): string {
  const only = "Reply with the complete module in one Verilog code block, and nothing else. No testbench, no $display.";
  // Said outright: otherwise the habit of an asynchronous reset alone would decide most writing tasks.
  const reset = /\brst\b/.test(header(t.ref)) ? "`rst` is synchronous: it acts only at a rising edge of `clk`, and `always @(posedge clk or posedge rst)` is wrong here." : "";
  if (t.group === "write") return `Write a synthesizable Verilog module that does what this description says.\n\n${t.spec}\n\nUse exactly this interface (outputs may be reg or wire):\n${fence(header(t.ref))}${reset && `\n\n${reset}`}\n\n${only}`;
  if (t.group === "debug") return `This Verilog module has a mistake: it doesn't do what its description says. Fix it.\n\nDescription:\n${t.spec}\n\nThe module:\n${fence(buggy(t))}\n\nKeep the module's name and ports. ${only}`;
  return `Write a Verilog testbench for this module. The description and the module are both correct.\n\nDescription:\n${t.spec}\n\nThe module:\n${fence(t.ref)}\n\nYour testbench will be run with this module, and then with copies of it that each have one small mistake. It must accept the correct module and notice every mistake.\nRules: a module called tb without ports that instantiates the module above. If everything is right, print ALL TESTS PASSED once. If anything is wrong, print a line that contains FAIL and don't print ALL TESTS PASSED. End with $finish. Don't read or write files.\nReply with the complete testbench in one Verilog code block, and nothing else.`;
}

/** The Verilog in a model's reply: thinking left out (as <think> or as `ollama run` prints it), then the longest code block that has a module, or else the whole text. */
export function extract(reply: string): string {
  const said = reply.replace(/<think>[\s\S]*?(<\/think>|$)/g, "").replace(/^\s*Thinking\.\.\.\s*\n[\s\S]*?(\.\.\.done thinking\.|$)/, "");
  const blocks = [...said.matchAll(/```[^\n]*\n([\s\S]*?)(?:```|$)/g)].map((m) => m[1]).filter((b) => /\bmodule\b/.test(b));
  return (blocks.length ? blocks.reduce((a, b) => (b.length > a.length ? b : a)) : said).trim();
}

/**
 * A testbench that drives an answer and the reference with the same random inputs and compares them just before every rising
 * edge. Its own names are new each time, so an answer can't reach into it (Verilog looks names up through the instances above).
 */
export function lockstep(t: BenchTask, cycles = 4000, tag = Math.random().toString(36).slice(2, 12)): string {
  const ports = portsOf(t.ref), ins = ports.filter((p) => !p.out), outs = ports.filter((p) => p.out), top = moduleOf(t.ref);
  const range = (p: Port) => `${p.signed ? "signed " : ""}${p.width > 1 ? `[${p.width - 1}:0] ` : ""}`, clocked = ins.some((p) => p.name === "clk"), reset = ins.some((p) => p.name === "rst");
  const data = ins.filter((p) => p.name !== "clk" && p.name !== "rst"), pins = (pre: string) => ports.map((p) => `.${p.name}(${p.out ? pre : ""}${p.name})`).join(", ");
  const care = (p: Port) => (t.care?.[p.name] ? `(${t.care[p.name].replace(/\b[A-Za-z_]\w*\b/g, (w) => (outs.some((o) => o.name === w) ? `good_${w}` : w))}) && ` : "");
  return `\`timescale 1ns/1ps
module bench_tb_${tag};
${ins.map((p) => `  reg ${range(p)}${p.name} = 0;`).join("\n")}
${outs.map((p) => `  wire ${range(p)}good_${p.name}, seen_${p.name};`).join("\n")}
  integer cyc, wrong; reg any_bit;
  bench_gold_${tag} gold_${tag} (${pins("good_")});
  ${top} answer (${pins("seen_")});
  initial begin
    wrong = 0; any_bit = 0;
${clocked && reset ? "    rst = 1; repeat (2) begin #5 clk = 1; #5 clk = 0; end\n" : ""}    for (cyc = 0; cyc < ${cycles} && wrong == 0; cyc = cyc + 1) begin
      any_bit = $urandom;
${data.map((p) => `      ${p.name} = ${(t.stim?.[p.name] ?? "$urandom").replace(/\bSELF\b/g, p.name).replace(/\bg\./g, `gold_${tag}.`)};`).join("\n")}
${reset ? "      rst = ($urandom % 150) == 0;\n" : ""}      #4;
${outs.map((p) => `      if (${care(p)}seen_${p.name} !== good_${p.name}) wrong = 1;`).join("\n")}
      if (wrong) $display("FAIL at cycle %0d", cyc);
      #1${clocked ? " clk = 1; #5 clk = 0" : ""};
    end
    if (wrong == 0) $display("ALL TESTS PASSED");
    $finish;
  end
endmodule
${t.ref.replace(/\bmodule\s+\w+/, `module bench_gold_${tag}`)}
`;
}

/** 95% Wilson interval for k of n, in percent. */
export function interval(k: number, n: number): [low: number, high: number] {
  if (!n) return [0, 100];
  const z = 1.96, p = k / n, d = 1 + (z * z) / n, mid = (p + (z * z) / (2 * n)) / d, half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, 100 * (mid - half)), Math.min(100, 100 * (mid + half))];
}
