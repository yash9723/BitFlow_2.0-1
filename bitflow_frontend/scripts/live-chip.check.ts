/**
 * scripts/live-chip.check.ts — is a live chip (lib/live) really the design, wired up with nothing touching?
 *   npx tsx scripts/live-chip.check.ts                                 made-up netlists: placed, wired and judged by lib/live/check.ts
 *   npx tsx scripts/live-chip.check.ts <yowasp bundle.js> 2000 0 4     made-up Verilog too, all the way: 2,000 designs, part 0 of 4;
 *                                                                      the laid-out cells against the Verilog for 20,000 cycles each.
 *                                                                      Every second one starts from the chip of the same code before an edit.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { CELLS, pinsOf, toNet, widthOf } from "@/lib/chip/tile";
import { compile } from "@/lib/core/compile";
import { layOut, type LiveChip } from "@/lib/live/chip";
import { faultsIn } from "@/lib/live/check";
import { EXAMPLES, START, fromHash, toHash } from "@/lib/live/code";
import { SHAPES, dice } from "@/lib/live/grid";
import { toCells, type Mapped } from "@/lib/live/map";
import first from "@/lib/live/start.json";
import { synthesize, type RunYosys } from "@/lib/synth/run";

const CYCLES = 20_000, fail = (what: string) => { console.error("✗", what); process.exitCode = 1; };
const KINDS = Object.keys(SHAPES).map((s) => [s.slice(0, s.lastIndexOf("_")), s.slice(s.lastIndexOf("_") + 1)]).filter(([k, d]) => d === "1" && CELLS[k].i.length && widthOf(k, d) > 0);

/** Cells picked at random, each reading nets that already exist: no loops, and a few nets that go to many places. */
function netlist(seed: number): Mapped {
  const roll = dice(seed), pick = (n: number) => Math.floor(roll() * n), ins = 2 + pick(12), nets = Array.from({ length: ins }, (_, i) => i + 2), clock = 2, cells: Mapped["cells"] = [], n = 3 + pick(roll() < 0.2 ? 300 : 90); let next = ins + 2;
  for (let i = 0; i < n; i++) { const [kind, drive] = KINDS[pick(KINDS.length)], c = CELLS[kind], near = () => (roll() < 0.15 ? nets[pick(ins)] : nets[Math.max(0, nets.length - 1 - pick(24))]), pins = pinsOf(kind).map((p) => (p in c.o ? next++ : /^CLK/.test(p) ? clock : near())); nets.push(...pins.slice(c.i.length)); cells.push({ kind, drive, nets: pins, name: `c${i}` }); }
  return { cells, ports: { clk: { direction: "input", bits: [2] }, in: { direction: "input", bits: nets.slice(1, ins) }, out: { direction: "output", bits: nets.slice(-1 - pick(16)) } }, nets: next, top: "t", clock };
}

/** A module made up from a number: registers and wires of odd widths, and most of what people write between them. */
export function verilog(seed: number): { code: string; clock: string | null; reset: string | null; /** The reset is on when it's 0. */ low: boolean } {
  const roll = dice(seed * 7919 + 13), pick = (n: number) => Math.floor(roll() * n), of = <T,>(l: T[]) => l[pick(l.length)], clocked = roll() < 0.85, async_ = clocked && roll() < 0.25, low = async_ && roll() < 0.5, big = roll() < 0.12 ? 3 : 1;
  const inputs = Array.from({ length: 1 + pick(4) }, (_, i) => ({ n: `i${i}`, w: 1 + pick(8) })), regs = clocked ? Array.from({ length: 1 + pick(4 * big) }, (_, i) => ({ n: `r${i}`, w: 1 + pick(10) })) : [], wires: { n: string; w: number }[] = [], lines: string[] = [];
  const known = () => [...inputs, ...regs, ...wires], num = () => { const w = 1 + pick(8); return `${w}'d${pick(2 ** w)}`; };
  const e = (d: number): string => { if (d <= 0 || roll() < 0.12) { const s = of(known()); return roll() < 0.12 ? num() : roll() < 0.25 && s.w > 1 ? `${s.n}[${pick(s.w)}]` : s.n; }
    const a = () => e(d - 1); switch (pick(12)) { case 0: return `(${a()} + ${a()})`; case 1: return `(${a()} - ${a()})`; case 2: return `(${a()} & ${a()})`; case 3: return `(${a()} | ${a()})`; case 4: return `(${a()} ^ ${a()})`; case 5: return `(~${a()})`; case 6: return `(${a()} ? ${a()} : ${a()})`; case 7: return `(${a()} ${of(["==", "<", ">=", "!="])} ${a()})`; case 8: return `(${a()} ${of(["<<", ">>"])} ${pick(4)})`; case 9: return `{${a()}, ${a()}}`; case 10: return `(${of(["^", "&", "|", "!"])}${a()})`; default: return roll() < 0.15 * big ? `(${of(known()).n} * ${of(known()).n})` : `(${a()} ^ ${a()})`; } };
  for (let i = 0, n = pick(4 * big); i < n; i++) { const w = { n: `w${i}`, w: 1 + pick(9) }; lines.push(`wire [${w.w - 1}:0] ${w.n} = ${e(2)};`); wires.push(w); }
  const outs = Array.from({ length: 1 + pick(3) }, (_, i) => ({ n: `o${i}`, w: 1 + pick(10) }));
  if (clocked) { const zero = regs.map((r) => `${r.n} <= ${pick(2 ** r.w)};`).join(" "), next = regs.map((r) => (roll() < 0.3 ? `if (${e(1)}) ${r.n} <= ${e(2)};` : `${r.n} <= ${e(2)};`)).join(" "); lines.push(`always @(posedge clk${async_ ? ` or ${low ? "negedge" : "posedge"} rst` : ""}) if (${low ? "!" : ""}rst) begin ${zero} end else begin ${next} end`); }
  for (const o of outs) lines.push(`assign ${o.n} = ${e(2)};`);
  const start = () => (roll() < 0.2 ? ` = ${pick(4)}` : "");
  return { clock: clocked ? "clk" : null, reset: clocked ? "rst" : null, low, code: `module t(${clocked ? "input clk, input rst, " : ""}${inputs.map((i) => `input [${i.w - 1}:0] ${i.n}`).join(", ")}, ${outs.map((o) => `output [${o.w - 1}:0] ${o.n}`).join(", ")});\n${regs.map((r) => `reg [${r.w - 1}:0] ${r.n}${start()};`).join("\n")}\n${lines.join("\n")}\nendmodule\n` };
}

/** The same code before somebody changed a sign or a number in it. */
const earlier = (code: string, seed: number) => { const spots = [...code.matchAll(/ [+^&|-] |'d\d+/g)].filter((m) => m.index! > code.indexOf(");")), m = spots[seed % Math.max(1, spots.length)]; return m ? code.slice(0, m.index) + (m[0].startsWith("'d") ? "'d1" : m[0] === " + " ? " - " : " + ") + code.slice(m.index! + m[0].length) : code; };

/** The first difference between the laid-out cells and the design's own gates, on random inputs. */
async function differs(run: RunYosys, code: string, chip: LiveChip, { clock, reset, low }: ReturnType<typeof verilog>, cycles = CYCLES): Promise<string | null> {
  const want = (await synthesize(run, "board", code)) as any; if (!want.ok) return `the Verilog: ${want.error}`;
  const a = compile(want), b = compile(toNet(chip.tile, chip.io)), names = Object.keys(want.ports), ins = names.filter((p) => want.ports[p].direction === "input" && p !== clock), outs = names.filter((p) => want.ports[p].direction === "output"), roll = dice(11);
  if (chip.failed.length) return `${chip.failed.length} nets without a wire`;
  const bad = faultsIn(chip.job, chip.at, chip.raw); if (bad.length) return bad.slice(0, 3).join("; ");
  for (let i = 0; i < cycles; i++) {
    for (const p of ins) { const v = p === reset ? Number((i < 3 || (i < cycles / 4 && roll() < 0.005)) !== low) : Math.floor(roll() * 2 ** want.ports[p].bits.length); a.set[p](v); b.set[p](v); }
    a.settle(0); b.settle(0); for (const p of outs) if (a.get[p]() !== b.get[p]()) return `${p} is ${b.get[p]()} and should be ${a.get[p]()} in cycle ${i}`;
    if (clock) { a.clock(); b.clock(); }
  }
  return null;
}

async function main() {
  const [bundle, count = "0", part = "0", of = "1"] = process.argv.slice(2), t = Date.now(); let wired = 0, cells = 0;
  for (let s = 1; s <= 60; s++) { const m = netlist(s), c = layOut(m, 0.1), bad = faultsIn(c.job, c.at, c.raw); if (bad.length || c.failed.length) fail(`netlist ${s} (${m.cells.length} cells): ${c.failed.length} nets without a wire; ${bad.slice(0, 3).join("; ")}`); else wired++; cells += m.cells.length; }
  // the judge has to notice a chip that's broken
  const c = layOut(netlist(5), 0.1), long = [...c.raw.entries()].filter(([, p]) => p.length > 8), cut = new Map(c.raw).set(long[0][0], long[0][1].slice(0, -4)), touch = new Map(c.raw).set(long[1][0], [...long[1][1], ...long[2][1].slice(0, 2)]), over = { x: c.at.x.slice(), row: c.at.row.slice() }; over.x[0] = over.x[1]; over.row[0] = over.row[1];
  if (!faultsIn(c.job, c.at, cut).length || !faultsIn(c.job, c.at, touch).length || !faultsIn(c.job, over, c.raw).length) fail("the judge missed a chip broken on purpose");
  console.log(`✓ ${wired} of 60 made-up netlists (${cells} cells) placed and wired with nothing touching, ${((Date.now() - t) / 1000).toFixed(1)} s`);
  // the examples: none is a problem's answer, as far as its name and its problem's go; and the chip the page opens on is the first one's
  const problems = ["prisma", "content", "lib/problems", "lib/arena", "lib/heist", "lib/studio"].flatMap((d) => readdirSync(join(__dirname, "..", d), { recursive: true }).map(String).filter((f) => /\.ts$/.test(f) && !/announcements|guide/.test(f)).map((f) => readFileSync(join(__dirname, "..", d, f), "utf8"))).join("\n");
  if (!/slug: *"up-down-counter"/.test(problems)) fail("the examples aren't being compared with the problems any more: where did they go?");
  for (const e of EXAMPLES) { const top = /module (\w+)/.exec(e.code)![1]; if (new RegExp(`(slug|title): *["'\\x60][^"'\\x60]*${top}`, "i").test(problems)) fail(`the example ${e.name} is one of our problems`); }
  if (EXAMPLES[0].code !== START || !Object.keys(first.io).every((p) => START.includes(p))) fail("lib/live/start.json isn't the first example: run scripts/make-live-start.ts");
  const again = await fromHash(await toHash(EXAMPLES[3].code)); if (again !== EXAMPLES[3].code || (await fromHash("#v=!!")) !== null || (await fromHash("#v=AAAA")) !== null) fail("a share link doesn't bring its code back, or takes nonsense");
  if (!bundle) return;
  const run = (await import(pathToFileURL(bundle).href)).runYosys as RunYosys; let good = 0, refused = 0, done = 0, most = 0, edits = 0, carried = 0; const wrong: string[] = [], why = new Map<string, number>();
  for (let s = Number(part) + 1; s <= Number(count); s += Number(of)) {
    const v = verilog(s); done++; let said: string | null; try { const m = await toCells(run, v.code); if (!m.ok) { refused++; const w = m.error.split("\n")[0].slice(0, 80); why.set(w, (why.get(w) ?? 0) + 1); continue; } most = Math.max(most, m.cells.length);
      const old = s % 2 ? null : await toCells(run, earlier(v.code, s)), chip = layOut(m, 0.3, old?.ok ? layOut(old, 0.1) : undefined); if (old?.ok) { edits++; if (chip.from.some((o) => o >= 0)) carried++; }
      said = await differs(run, v.code, chip, v); } catch (err) { said = String(err).slice(0, 200); }
    if (said) { wrong.push(`design ${s}: ${said}`); fail(wrong[wrong.length - 1]); } else good++;
  }
  console.log(`${wrong.length ? "✗" : "✓"} part ${part}: ${good} of ${done} designs are the same as their Verilog for ${CYCLES.toLocaleString("en")} cycles; ${wrong.length} wrong, ${refused} refused ${JSON.stringify([...why])}; the largest has ${most} cells; ${edits} were edits of an earlier chip and ${carried} of those took cells over from it; ${((Date.now() - t) / 1000).toFixed(0)} s`);
}
if (/live-chip\.check\.ts$/.test(process.argv[1] ?? "")) void main();
