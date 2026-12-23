/**
 * scripts/core.check.ts — the computer of /core (lib/core): compiled netlists against GateSim on random designs, netlists
 * that aren't from Yosys are refused before they become code, the software CPU against the instruction-set simulator, a
 * wrong part is caught and named, and the four programs assemble, fit, keep to their memory and their time, and do what
 * they say (the Game of Life against a plain one; the games by playing them).
 */
import assert from "node:assert/strict";
import { GateSim, type Bit, type BoardNetlist } from "../lib/gate-sim";
import { breakGate, compile, type Sim } from "../lib/core/compile";
import { BUTTON, Machine, NetlistCore, PARTS, PartsCore, PROGRAM_WORDS, SIDE } from "../lib/core/machine";
import { PROGRAMS } from "../lib/core/programs";
import { assemble } from "../lib/riscv/asm";
import { run } from "../lib/riscv/iss";

let seed = 3;
const rnd = (n: number) => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return Math.floor((seed / 0x80000000) * n); };

// ── Compiled against GateSim: random logic between registers, some with resets, a few on the falling edge ──
const LOGIC = ["$_BUF_", "$_NOT_", "$_AND_", "$_NAND_", "$_OR_", "$_NOR_", "$_XOR_", "$_XNOR_", "$_ANDNOT_", "$_ORNOT_", "$_MUX_", "$_NMUX_"];
function design(gates: number, edge: "P" | "N"): BoardNetlist {
  const early = Array.from({ length: 6 }, (_, i) => 4 + i), late = Array.from({ length: 5 }, (_, i) => 10 + i);
  const q = Array.from({ length: 8 }, (_, i) => 20 + i), known: Bit[] = [...early, ...late, ...q, "0", "1", "x"], cells: BoardNetlist["cells"] = [];
  const pick = () => [known[rnd(known.length)]];
  for (let i = 0; i < gates; i++) {
    const y = 100 + i;
    cells.push({ type: LOGIC[rnd(LOGIC.length)], conn: { A: pick(), B: pick(), S: pick(), Y: [y] } });
    known.push(y);
  }
  q.forEach((n, i) => cells.push({ type: i % 3 ? `$_DFF_${edge}_` : `$_DFF_${edge}P${i % 2}_`, conn: { D: pick(), C: [2], Q: [n], ...(i % 3 ? {} : { R: [3] }) } }));
  return { ports: { clk: { direction: "input", bits: [2] }, rst: { direction: "input", bits: [3] }, a: { direction: "input", bits: early }, b: { direction: "input", bits: late },
                    y: { direction: "output", bits: Array.from({ length: 32 }, () => known[rnd(known.length)]) } }, cells };
}
const bits = (v: number, n: number) => Array.from({ length: n }, (_, i) => (v >>> i) & 1);
for (let t = 0; t < 120; t++) {
  const net = design(5 + rnd(900), t % 10 ? "P" : "N"), slow = new GateSim(net), quick = compile(net, [["a"], ["b"]]);
  assert.equal(quick.slow, t % 10 === 0, "the falling edge goes the careful way");
  for (let c = 0; c < 25; c++) {
    const a = rnd(64), b = rnd(32), rst = c < 2 || rnd(12) === 0 ? 1 : 0;
    quick.set.rst(rst); quick.settle(0); quick.set.a(a); quick.settle(1); quick.set.b(b); quick.settle(2);
    slow.set("rst", [rst]); slow.set("a", bits(a, 6)); slow.set("b", bits(b, 5));
    assert.deepEqual(bits(quick.get.y(), 32), slow.get("y"), `design ${t}, cycle ${c}`);
    quick.clock(); slow.set("clk", [1]); slow.set("clk", [0]);
  }
}

// ── Only what Yosys writes may become code ──
const ok = design(5, "P");
for (const bad of ["1;globalThis.hacked=1", "2", 1.5, -1, NaN, 1e12, null, {}] as unknown as Bit[]) {
  assert.throws(() => compile({ ...ok, cells: [{ type: "$_NOT_", conn: { A: [bad], Y: [50] } }] }), /Yosys/, String(bad));
  assert.throws(() => compile({ ...ok, ports: { ...ok.ports, z: { direction: "output", bits: [bad] } } }), /Yosys/);
}
assert.throws(() => compile({ ...ok, cells: [{ type: "x^=(alert(1))", conn: { A: [2], Y: [50] } }] }), /can't simulate/);
assert.throws(() => compile({ ...ok, cells: [{ type: "$_NOT_", conn: { A: [50], Y: [51] } }, { type: "$_NOT_", conn: { A: [51], Y: [50] } }] }), /combinational loop/);

// ── The software CPU against lib/riscv/iss.ts ──
for (let t = 0; t < 400; t++) {
  const src: string[] = [], R = () => `x${rnd(12)}`, mem = () => `${4 * rnd(250)}(x0)`;
  for (let i = 0; i < 60; i++) {
    const k = rnd(9);
    if (k < 3) src.push(`${["add", "sub", "sll", "slt", "sltu", "xor", "srl", "sra", "or", "and"][rnd(10)]} ${R()}, ${R()}, ${R()}`);
    else if (k < 5) src.push(`${["addi", "slti", "sltiu", "xori", "ori", "andi"][rnd(6)]} ${R()}, ${R()}, ${rnd(4096) - 2048}`);
    else if (k === 5) src.push(rnd(2) ? `lui ${R()}, ${rnd(1 << 20)}` : `auipc ${R()}, ${rnd(1 << 20)}`);
    else if (k === 6) src.push(rnd(2) ? `sw ${R()}, ${mem()}` : `lw ${R()}, ${mem()}`);
    else if (k === 7) src.push(`${["beq", "bne", "blt", "bge", "bltu", "bgeu"][rnd(6)]} ${R()}, ${R()}, ${4 * (1 + rnd(5))}`);
    else src.push(rnd(2) ? `jal ${R()}, ${4 * (1 + rnd(5))}` : `${["slli", "srli", "srai"][rnd(3)]} ${R()}, ${R()}, ${rnd(32)}`);
  }
  for (let i = 0; i < 6; i++) src.push("halt");
  const words = assemble(src.join("\n")), want = run(words.words, 500), m = new Machine(words.words, new PartsCore());
  assert.equal(words.errors.length, 0);
  for (let i = 0; i < want.steps; i++) m.step();
  assert.deepEqual(Array.from({ length: 32 }, (_, r) => m.core.reg(r)), want.regs, `program ${t}`);
  assert.deepEqual([...m.data.slice(0, 256)], want.dmem, `program ${t}, memory`);
}

// ── Wrong hardware is caught at its first wrong answer, and named ──
const word = (from: number) => Array.from({ length: 32 }, (_, i) => from + i);
const wrongBranch: BoardNetlist = { ports: { a: { direction: "input", bits: word(2) }, b: { direction: "input", bits: word(40) }, funct3: { direction: "input", bits: [80, 81, 82] }, take: { direction: "output", bits: [90] } },
  cells: [{ type: "$_XOR_", conn: { A: [2], B: [3], Y: [90] } }] };
assert.deepEqual(PARTS.find((p) => p.name === "branch")!.ports.filter((p) => !(p in wrongBranch.ports)), []);
{
  const m = new Machine(assemble("addi x1, x0, 1\naddi x2, x0, 2\nbeq x1, x2, 8\naddi x3, x0, 3\nhalt").words, new PartsCore({ branch: compile(wrongBranch) }));
  m.run(4);
  assert.deepEqual(m.core.fault, { part: "branch", step: 2, pc: 8, word: m.fetch(8), what: "1 == 2", got: 1, want: 0 });
  assert.equal(m.core.reg(3), 0, "and the program really did go the wrong way");
  assert.equal(new GateSim(breakGate(wrongBranch, 0, 1)).get("take")[0], 1, "a stuck gate keeps its value");
}
{ // a whole CPU that does nothing: the first instruction it should have written back gives it away
  const ports: Record<string, number> = { clk: 1, rst: 1, imem_addr: 32, imem_data: 32, dmem_addr: 32, dmem_wdata: 32, dmem_we: 1, dmem_rdata: 32, wb_en: 1, wb_rd: 5, wb_data: 32 }, zero = () => 0;
  const dead = { set: {}, get: {}, gates: 0, ffs: 0, slow: false, settle() {}, clock() {}, reset() {} } as Sim;
  for (const p of Object.keys(ports)) { dead.set[p] = zero; dead.get[p] = zero; }
  const m = new Machine(assemble("addi x1, x0, 1\nhalt").words, new NetlistCore(dead));
  m.step();
  assert.equal(m.core.fault?.part, "cpu");
  assert.match(m.core.fault!.what, /write a register/);
}

// ── The programs ──
/** Frames a second times this must stay within what a slow phone's gate-level CPU manages. */
const MOST = { snake: 4_000, breakout: 4_000, life: 12_000, plasma: 4_500 } as Record<string, number>;
for (const p of PROGRAMS) {
  const code = assemble(p.src);
  assert.deepEqual(code.errors, [], p.id);
  assert.ok(code.words.length <= PROGRAM_WORDS && p.colours.length === 16, p.id);
  const m = new Machine(code.words, new PartsCore(), 7);
  let best = 0;
  for (let f = 0; f < 3000; f++) {
    m.nextFrame();
    m.buttons = p.autopilot?.(m.screen) ?? 0;
    m.run(MOST[p.id]);
    assert.ok(m.waiting, `${p.id}: frame ${f} took more than ${MOST[p.id]} instructions`);
    best = Math.max(best, m.score);
  }
  assert.equal(m.strays, 0, `${p.id} writes only where something is`);
  if (p.autopilot) assert.ok(best >= 20, `${p.id} plays itself to ${best}`);
}
{ // Snake: held against the wall it dies, and starts again from nothing
  const m = new Machine(assemble(PROGRAMS[0].src).words, new PartsCore(), 7);
  const heads = new Set<number>();
  for (let f = 0; f < 300; f++) { m.nextFrame(); m.buttons = BUTTON.up; m.run(5000); heads.add(m.screen.indexOf(10)); }
  assert.ok([...heads].every((h) => h < 0 || (h > SIDE && h < SIDE * (SIDE - 1) && h % SIDE > 0 && h % SIDE < SIDE - 1)), "never inside the wall");
  assert.ok(heads.has(-1) || heads.size < 40, "and it did run into it");
}
{ // Life: every generation against the plain rules
  const m = new Machine(assemble(PROGRAMS.find((p) => p.id === "life")!.src).words, new PartsCore(), 9);
  const alive = () => Array.from(m.screen, (c) => (c ? 1 : 0));
  const settle = (g: number) => { while (m.score < g) { m.nextFrame(); m.run(20_000); } };
  settle(1);
  for (let g = 2, was = alive(); g < 60; g++) {
    settle(g);
    const want = was.map((c, i) => {
      const x = i % SIDE, y = Math.floor(i / SIDE); let n = 0;
      for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) if (dx || dy) n += was[((y + dy + SIDE) % SIDE) * SIDE + ((x + dx + SIDE) % SIDE)];
      return n === 3 || (n === 2 && c) ? 1 : 0;
    });
    was = alive();
    assert.deepEqual(was, want, `generation ${g}`);
  }
}
console.log("core ok");
