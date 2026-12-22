/**
 * lib/core/race.ts — the Core League's race, the pure part: how a CPU is driven, what it's judged against, and the
 * random programs that look for its mistakes. The server side is lib/core/league-server.ts.
 *
 * The rules in one place:
 *   - A CPU is a module rv_cpu with the ports of the RISC-V track's last step. Any design will do (one cycle an
 *     instruction, several, a pipeline) as long as registers and memory change in the order the program says.
 *   - What races is the gates it synthesises to (lib/core/compile.ts), the same design the clock is measured on. Delays,
 *     initial values and anything else that only means something to a simulator are gone by then.
 *   - Two streams are compared with the software CPU (lib/core/machine.ts): the registers written and the words stored.
 *     Each must be the same, in the same order. How far apart in time the two are is the CPU's own business.
 *   - Time = cycles x clock period, from the end of reset to the store that ends the program.
 * Self-check: scripts/race.check.ts.
 */
import type { Sim } from "@/lib/core/compile";
import { DATA_WORDS, Machine, PartsCore, PROGRAM_WORDS } from "@/lib/core/machine";
import { NOP, assemble } from "@/lib/riscv/asm";

/** A store here ends the program (the same address ends a frame on /core). */
export const END = 0x400c;
/** Cycles a CPU may take for each instruction before it's called stuck. */
export const MAX_CPI = 16;
/** Cycles after the end for writes still on their way through a pipeline. */
const DRAIN = 24;

export interface RaceProgram { id: string; name: string; about: string; src: string }

interface Change { pc: number; step: number; key: number; value: number }
/** What a program does to registers (key: which one) and memory (key: the address), from the software CPU. */
export interface Trace { writes: Change[]; stores: Change[]; jumps: { pc: number; step: number }[]; steps: number }

export function expected(words: readonly number[], max = 200_000): Trace {
  const t: Trace = { writes: [], stores: [], jumps: [], steps: 0 }, m = new Machine(words, new PartsCore());
  while (!m.waiting && t.steps < max) {
    m.step();
    const r = m.core.last;
    if (r.wbEn && r.wbRd) t.writes.push({ pc: r.pc, step: t.steps, key: r.wbRd, value: r.wbData });
    if (((r.word & 0x7f) | 0xc) === 0x6f) t.jumps.push({ pc: r.pc, step: t.steps });     // branches, jal, jalr
    if (r.we) t.stores.push({ pc: r.pc, step: t.steps, key: r.addr, value: r.wdata });
    t.steps++;
  }
  if (!m.waiting) throw new Error("The program never ends.");
  return t;
}

// ── Random programs ───────────────────────────────────────────────────────────
/** A small generator with a seed, so a verdict can be repeated. */
export function dice(seed: number) {
  let s = seed >>> 0 || 1;
  return (n: number) => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s % n; };
}

/**
 * A program that leans on what CPUs get wrong: results used by the very next instruction, loads used at once, branches
 * on fresh values both ways, calls, loops, and stores read back. Few registers, so everything depends on everything.
 */
export function randomProgram(seed: number, length = 220): number[] {
  const roll = dice(seed), pick = <T,>(a: readonly T[]) => a[roll(a.length)], R = () => `x${roll(9)}`, W = () => `x${1 + roll(8)}`;
  const out: string[] = [];
  for (let r = 1; r < 32; r++) out.push(`li x${r}, ${roll(4) ? roll(0x7fffffff) - 0x3fffffff : roll(200) - 100}`);
  out.push("li x20, 256");                                   // x20 points into data memory, x21 counts loops
  let label = 0;
  const op = () => {
    const k = roll(20);
    if (k < 7) out.push(`${pick(["add", "sub", "sll", "slt", "sltu", "xor", "srl", "sra", "or", "and"])} ${W()}, ${R()}, ${R()}`);
    else if (k < 11) out.push(`${pick(["addi", "slti", "sltiu", "xori", "ori", "andi"])} ${W()}, ${R()}, ${roll(4096) - 2048}`);
    else if (k === 11) out.push(`${pick(["slli", "srli", "srai"])} ${W()}, ${R()}, ${roll(32)}`);
    else if (k === 12) out.push(roll(2) ? `lui ${W()}, ${roll(1 << 20)}` : `auipc ${W()}, ${roll(1 << 20)}`);
    else if (k < 16) { const r = W(); out.push(`lw ${r}, ${4 * roll(8)}(x20)`); if (roll(2)) out.push(`${pick(["add", "xor", "sltu"])} ${W()}, ${r}, ${R()}`); }
    else if (k < 19) out.push(`sw ${R()}, ${4 * roll(8)}(x20)`);
    else out.push(`addi x0, ${R()}, ${roll(100)}`);           // x0 must stay 0
  };
  while (out.length < length) {
    const k = roll(12);
    if (k < 7) op();
    else if (k < 10) {                                        // skip forwards, on values just made
      const to = `f${label++}`;
      op();
      out.push(`${pick(["beq", "bne", "blt", "bge", "bltu", "bgeu"])} ${R()}, ${R()}, ${to}`);
      for (let i = 1 + roll(3); i > 0; i--) op();
      out.push(`${to}:`);
    } else if (k === 10) {                                    // a short loop, ending in a branch backwards
      const top = `f${label++}`;
      out.push(`addi x21, x0, ${2 + roll(4)}`, `${top}:`);
      for (let i = 1 + roll(4); i > 0; i--) op();
      out.push("addi x21, x21, -1", `bnez x21, ${top}`);
    } else {                                                  // a call and its return, and a jump through a register
      const f = `f${label++}`, back = `f${label++}`;
      out.push(`jal x22, ${f}`);
      op();
      out.push(`j ${back}`, `${f}:`);
      op();
      out.push(roll(2) ? "jalr x0, x22, 0" : `jalr ${W()}, x22, 1`, `${back}:`);
    }
  }
  return finish(out.join("\n"));
}

/**
 * Jumps far enough to use every bit of an offset, which short programs never do: branches of nearly 4 KB both ways, and
 * jal and jalr so far out that only auipc and the return address can tell where the CPU went. The words in between
 * change a register, so landing anywhere else shows.
 */
export function farProgram(): number[] {
  const trap = (n: number) => Array.from({ length: n }, () => "addi x9, x9, 1").join("\n");
  return finish(`
    addi x9, x0, 0
    addi x1, x0, 1
    beq  x1, x1, a          # forwards, over 2 KB
back:
    auipc x2, 0
    jal  x3, 20488          # 5 pages and 8 bytes on: the same words, another pc
    ${trap(1)}
    auipc x4, 0
    jal  x5, -36856         # and 9 pages back
    ${trap(1)}
    auipc x6, 0
    li   x7, 0x12345000
    add  x7, x7, x6
    jalr x8, x7, 20
    auipc x10, 0
    lui  x11, 0
    jal  x12, 1024
    ${trap(255)}
    auipc x13, 0
    bltu x13, x0, back
    bne  x1, x0, end
    ${trap(300)}
a:
    auipc x14, 0
    addi x15, x9, 0
    bgeu x14, x1, back      # and backwards
    ${trap(60)}
end:
    auipc x16, 0
    sw   x9, 0(x0)`);
}

/** Source to words, with the ending every race program has, and a self-loop the CPU stays in afterwards. */
export function finish(src: string): number[] {
  const a = assemble(`${src}\n    li   x31, 0x4000\n    sw   x0, 12(x31)\n    halt\n`);
  if (a.errors.length) throw new Error(`line ${a.errors[0].line}: ${a.errors[0].message}`);
  if (a.words.length > PROGRAM_WORDS) throw new Error("The program is too long.");
  return a.words;
}

// ── Running a CPU ─────────────────────────────────────────────────────────────
export interface Run { ended: boolean; cycles: number; writes: [reg: number, value: number][]; stores: [addr: number, value: number][] }

/** Drive `cpu` (compiled with CPU_ORDER) through a program. Stops at the end, or when it has had `limit` cycles. */
export function drive(cpu: Sim, words: readonly number[], limit: number): Run {
  const { set, get } = cpu, rom = new Uint32Array(PROGRAM_WORDS).fill(NOP), ram = new Uint32Array(DATA_WORDS), run: Run = { ended: false, cycles: 0, writes: [], stores: [] };
  rom.set(words);
  /** Everything settled for this cycle. The memories answer at once, so a design may even fetch from an address it has just loaded. */
  const settle = () => {
    for (let turn = 0; turn < 8; turn++) {
      cpu.settle(0);
      const ia = get.imem_addr();
      set.imem_data(rom[(ia >>> 2) & (PROGRAM_WORDS - 1)]); cpu.settle(1);
      const da = get.dmem_addr();
      set.dmem_rdata(da >>> 12 ? 0 : ram[da >>> 2]); cpu.settle(2);
      if (get.imem_addr() === ia && get.dmem_addr() === da) return;
    }
  };
  set.rst(1);
  for (let i = 0; i < 4; i++) { settle(); cpu.clock(); }
  set.rst(0);
  for (let left = DRAIN; left > 0 && run.cycles < limit;) {
    settle();
    if (get.wb_en() && get.wb_rd()) run.writes.push([get.wb_rd(), get.wb_data()]);
    if (!run.ended) run.cycles++; else left--;
    if (get.dmem_we() && !run.ended) {
      const addr = get.dmem_addr(), value = get.dmem_wdata();
      run.stores.push([addr, value]);
      cpu.clock();                                 // the memory takes the word on the edge, like the registers
      if (addr >>> 12 === 0) ram[addr >>> 2] = value;
      if (addr === END) run.ended = true;
    } else cpu.clock();
  }
  return run;
}

const hex8 = (n: number) => (n >>> 0).toString(16).padStart(8, "0");

/** `after`: a branch or jump just before it, which may be the real culprit. */
export interface Wrong { pc: number; after?: number; what: string; got: string; want: string }
/** Where a run first left the program: which instruction, and what the CPU did instead. Null when it's right. */
export function firstWrong(run: Run, want: Trace): Wrong | null {
  const first = (got: [number, number][], ref: Change[]) => {
    for (let i = 0; i < Math.max(got.length, ref.length); i++) {
      if (got[i]?.[0] === ref[i]?.key && got[i]?.[1] === ref[i]?.value) continue;
      // Past the end of the program there is no instruction to blame but the last.
      return { at: ref[i] ?? { ...ref[ref.length - 1], step: want.steps }, got: got[i], want: ref[i] && ([ref[i].key, ref[i].value] as [number, number]) };
    }
    return null;
  };
  const w = first(run.writes, want.writes), s = first(run.stores, want.stores);
  if (!w && !s) return run.ended ? null : { pc: 0, what: "ending the program", got: "it never got there", want: "the last store" };
  // The earlier instruction is the cause; the other stream usually went wrong because of it.
  const reg = !s || (w && w.at.step <= s.at.step), off = (reg ? w : s)!;
  const jump = want.jumps.filter((j) => j.step < off.at.step).pop();
  const say = (x?: [number, number]) => (!x ? "nothing" : reg ? `x${x[0]} = 0x${hex8(x[1])}` : `[0x${hex8(x[0])}] = 0x${hex8(x[1])}`);
  return { pc: off.at.pc, ...(jump && off.at.step - jump.step <= 2 ? { after: jump.pc } : {}), what: reg ? "the register it writes" : "the word it stores", got: say(off.got), want: say(off.want) };
}

// ── The clock ─────────────────────────────────────────────────────────────────
/**
 * rv_cpu with stand-ins for its two memories, for static timing. The memories themselves aren't part of the CPU, but
 * reading one takes time, and a path from an address to the data and on through the CPU has to fit in one clock. Every
 * data bit goes through the same five layers of gates from the address, whatever the CPU is: about 3 ns, which is what a
 * 1,024-word memory of flip-flops measured in the same flow. It is kept apart so no tool can optimise it into a CPU.
 */
export function timingWrapper(): string {
  const layer = (from: string, to: string, spin: number) =>
    `  assign ${to} = ${from} ^ {${from}[${spin - 1}:0], ${from}[31:${spin}]} ^ ({${from}[${spin + 6}:0], ${from}[31:${spin + 7}]} & {${from}[${spin + 12}:0], ${from}[31:${spin + 13}]});`;
  const memory = `(* keep_hierarchy *)
module league_memory (input wire [31:0] addr, input wire [31:0] seed, output wire [31:0] data);
  wire [31:0] a0 = {22'd0, addr[11:2]} ^ seed, a1, a2, a3, a4, a5;
${layer("a0", "a1", 5)}
${layer("a1", "a2", 11)}
${layer("a2", "a3", 3)}
${layer("a3", "a4", 13)}
${layer("a4", "a5", 7)}
  assign data = a5;
endmodule`;
  return `${memory}
module league_timing (input wire clk, input wire rst, input wire [31:0] seed_i, input wire [31:0] seed_d,
                      output wire dmem_we, output wire [31:0] dmem_wdata, output wire wb_en, output wire [4:0] wb_rd, output wire [31:0] wb_data);
  wire [31:0] ia, id, da, dr;
  league_memory rom (.addr(ia), .seed(seed_i), .data(id));
  league_memory ram (.addr(da), .seed(seed_d), .data(dr));
  rv_cpu cpu (.clk(clk), .rst(rst), .imem_addr(ia), .imem_data(id), .dmem_addr(da), .dmem_wdata(dmem_wdata), .dmem_we(dmem_we), .dmem_rdata(dr), .wb_en(wb_en), .wb_rd(wb_rd), .wb_data(wb_data));
endmodule
`;
}
