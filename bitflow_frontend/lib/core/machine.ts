/**
 * lib/core/machine.ts — the little computer on /core: 1,024 words of program, 1,024 words of data, a 32 x 32 screen,
 * five buttons, and a RISC-V CPU that is software, partly the learner's hardware, or all theirs. Pure, no DOM.
 *
 *   byte address   what's there
 *   0x0000-0x0FFF  data memory
 *   0x2000-0x2FFF  screen: one word per pixel, colour 0-15, row by row (reads back what was written)
 *   0x4000         buttons held: 1 up, 2 down, 4 left, 8 right, 16 A
 *   0x4004         a random number, new on every instruction
 *   0x4008         instructions run so far
 *   0x400C         write: this frame is done, wait for the next.  read: the frame's number
 *   0x4010         write: the number shown as the score
 *
 * Cores: PartsCore runs instructions as the single-cycle CPU of the RISC-V track does, calling an ALU, a register file,
 * an immediate generator and a branch unit; each is software (lib/riscv/iss.ts) unless a compiled netlist takes its
 * place, and then every answer is checked against the software one. NetlistCore is a whole rv_cpu, checked instruction
 * by instruction against a software CPU running beside it. The first wrong answer is kept as `fault`.
 */
import { alu, branchTaken, immOf } from "@/lib/riscv/iss";
import type { Sim } from "@/lib/core/compile";

export const PROGRAM_WORDS = 1024, DATA_WORDS = 1024, SIDE = 32;
export const SCREEN = 0x2000, IO = 0x4000;
export const BUTTON = { up: 1, down: 2, left: 4, right: 8, a: 16 } as const;

export type PartName = "alu" | "regfile" | "immgen" | "branch";
/** The four parts that can be hardware, the RISC-V step that builds each, and the ports its module must have. */
export const PARTS: { name: PartName; slug: string; label: string; ports: string[] }[] = [
  { name: "alu", slug: "rv-alu", label: "ALU", ports: ["a", "b", "op", "y"] },
  { name: "regfile", slug: "rv-regfile", label: "Registers", ports: ["clk", "we", "rs1", "rs2", "rd", "wd", "rd1", "rd2"] },
  { name: "immgen", slug: "rv-immgen", label: "Immediates", ports: ["instr", "imm"] },
  { name: "branch", slug: "rv-branch", label: "Branch unit", ports: ["a", "b", "funct3", "take"] },
];
export const CPU_SLUG = "rv-cpu";

/** The first time hardware disagreed with the instruction set. `what` is what it was asked: "5 + 7", "x5", "the memory address". */
export interface Fault { part: PartName | "cpu"; step: number; pc: number; word: number; what: string; got: number; want: number }

/** What the instruction just run did: the same facts rv_cpu shows on its write-back and memory ports. */
export interface Retired { pc: number; word: number; wbEn: number; wbRd: number; wbData: number; we: number; addr: number; wdata: number }

export interface Bus { fetch(pc: number): number; load(addr: number): number; store(addr: number, value: number): void }
export interface Core { pc: number; fault: Fault | null; readonly last: Retired; reset(): void; step(bus: Bus): void; reg(n: number): number }

const ALU_ADD = 0;
const LUI = 0x37, AUIPC = 0x17, OPIMM = 0x13, OP = 0x33, LOAD = 0x03, STORE = 0x23, BRANCH = 0x63, JAL = 0x6f, JALR = 0x67;
const blank = (): Retired => ({ pc: 0, word: 0, wbEn: 0, wbRd: 0, wbData: 0, we: 0, addr: 0, wdata: 0 });
/** The ALU operations that exist, by {funct7[5], funct3}, and the branch comparisons, by funct3, as you'd write them. */
const ALU_SIGN: Record<number, string> = { 0: "+", 8: "-", 1: "<<", 2: "<", 3: "< (unsigned)", 4: "^", 5: ">>", 13: ">>>", 6: "|", 7: "&" };
const BRANCH_SIGN: Record<number, string> = { 0: "==", 1: "!=", 4: "<", 5: ">=", 6: "< (unsigned)", 7: ">= (unsigned)" };

export class PartsCore implements Core {
  pc = 0; fault: Fault | null = null; readonly last = blank();
  private x = new Uint32Array(32); private steps = 0;
  constructor(private hw: Partial<Record<PartName, Sim>> = {}) {}

  reset() {
    this.pc = 0; this.steps = 0; this.fault = null; this.x.fill(0); Object.assign(this.last, blank());
    // Real registers wake up with whatever they held; the game must not care, but "wrong" has to mean the same on both sides.
    const rf = this.hw.regfile;
    if (rf) { rf.set.we(1); rf.set.wd(0); for (let r = 1; r < 32; r++) { rf.set.rd(r); rf.settle(0); rf.clock(); } rf.set.we(0); }
  }
  reg(n: number) { return this.x[n]; }

  private wrong(part: PartName, what: string, got: number, want: number) {
    this.fault ??= { part, step: this.steps, pc: this.pc, word: this.last.word, what, got, want };
  }
  private alu(op: number, a: number, b: number): number {
    const want = op in ALU_SIGN ? alu(op, a, b) : 0, hw = this.hw.alu;
    if (!hw) return want;
    hw.set.a(a); hw.set.b(b); hw.set.op(op); hw.settle(0);
    const got = hw.get.y();
    if (got !== want) this.wrong("alu", `${a | 0} ${ALU_SIGN[op] ?? `(operation ${op})`} ${b | 0}`, got, want);
    return got;
  }

  step(bus: Bus) {
    const pc = this.pc, w = bus.fetch(pc), r = this.last, { immgen, regfile, branch } = this.hw;
    r.pc = pc; r.word = w; r.wbEn = 0; r.we = 0;
    const op = w & 0x7f, rd = (w >>> 7) & 31, f3 = (w >>> 12) & 7, rs1 = (w >>> 15) & 31, rs2 = (w >>> 20) & 31, alt = (w >>> 30) & 1;

    let imm = immOf(w) >>> 0;
    if (immgen && op !== OP) {
      immgen.set.instr(w); immgen.settle(0);
      const got = immgen.get.imm();
      if (got !== imm) { this.wrong("immgen", "the constant", got, imm); imm = got; }
    }
    let a = this.x[rs1], b = this.x[rs2];
    if (regfile) {
      regfile.set.rs1(rs1); regfile.set.rs2(rs2); regfile.settle(0);
      const ga = regfile.get.rd1(), gb = regfile.get.rd2();
      if (ga !== a) { this.wrong("regfile", `x${rs1}`, ga, a); a = ga; }
      if (gb !== b) { this.wrong("regfile", `x${rs2}`, gb, b); b = gb; }
    }

    let next = (pc + 4) >>> 0, value = 0, writes = true;
    switch (op) {
      case OP: value = this.alu((alt << 3) | f3, a, b); break;
      case OPIMM: value = this.alu(((f3 === 5 ? alt : 0) << 3) | f3, a, imm); break;
      case LUI: value = imm; break;
      case AUIPC: value = (pc + imm) >>> 0; break;
      case LOAD: r.addr = this.alu(ALU_ADD, a, imm); value = bus.load(r.addr); break;
      case STORE: r.addr = this.alu(ALU_ADD, a, imm); r.wdata = b; r.we = 1; bus.store(r.addr, b); writes = false; break;
      case BRANCH: {
        const want = branchTaken(f3, a, b);
        let take = want;
        if (branch) {
          branch.set.a(a); branch.set.b(b); branch.set.funct3(f3); branch.settle(0);
          take = branch.get.take() === 1;
          if (take !== want) this.wrong("branch", `${a | 0} ${BRANCH_SIGN[f3] ?? "?"} ${b | 0}`, +take, +want);
        }
        if (take) next = (pc + imm) >>> 0;
        writes = false;
        break;
      }
      case JAL: value = next; next = (pc + imm) >>> 0; break;
      case JALR: value = next; next = (a + imm & ~1) >>> 0; break;
      default: writes = false;                       // anything else runs as a no-op
    }
    if (writes) { r.wbEn = 1; r.wbRd = rd; r.wbData = value; if (rd) this.x[rd] = value; }
    if (regfile) { regfile.set.we(writes ? 1 : 0); regfile.set.rd(rd); regfile.set.wd(value); regfile.settle(0); regfile.clock(); }
    this.pc = next; this.steps++;
  }
}

/** Reads give both CPUs the same answer within one instruction, so the software one can follow without its own buttons. */
class Follower implements Bus {
  constructor(private main: Machine, private data: Uint32Array, private screen: Uint8Array) {}
  fetch(pc: number) { return this.main.fetch(pc); }
  load(addr: number) { return this.main.read(addr, this.data, this.screen); }
  store(addr: number, value: number) {
    const i = (addr & 0xfff) >>> 2, page = addr >>> 12;
    if (page === 0) this.data[i] = value; else if (page === SCREEN >>> 12) this.screen[i] = value & 15;
  }
}

/** Ports of rv_cpu, and the order in which its inputs arrive in a cycle (for compile()). */
export const CPU_ORDER = [["imem_data"], ["dmem_rdata"]];
export const CPU_PORTS = ["clk", "rst", "imem_addr", "imem_data", "dmem_addr", "dmem_wdata", "dmem_we", "dmem_rdata", "wb_en", "wb_rd", "wb_data"];

export class NetlistCore implements Core {
  pc = 0; fault: Fault | null = null; readonly last = blank();
  private model = new PartsCore(); private steps = 0; private follow: Follower | null = null;
  private data = new Uint32Array(DATA_WORDS); private screen = new Uint8Array(SIDE * SIDE);
  constructor(private sim: Sim) {}
  /** The registers of the software CPU beside it: a netlist doesn't say which flip-flop is x5. */
  reg(n: number) { return this.model.reg(n); }
  reset() {
    const s = this.sim;
    this.pc = 0; this.steps = 0; this.fault = null; this.follow = null; this.data.fill(0); this.screen.fill(0); this.model.reset(); Object.assign(this.last, blank());
    // Reset only zeroes the PC. The registers are cleared the way start-up code does it: addi x1, x0, 0 and so on.
    this.cycle(1, 0);
    for (let r = 1; r < 32; r++) this.cycle(0, ((r << 7) | OPIMM) >>> 0);
    this.cycle(1, 0);
    s.set.rst(0); s.settle(0);
    this.pc = s.get.imem_addr();
  }
  private cycle(rst: number, word: number) {
    const s = this.sim;
    s.set.rst(rst); s.set.imem_data(word); s.set.dmem_rdata(0);
    s.settle(0); s.settle(1); s.settle(2); s.clock();
  }

  step(bus: Bus) {
    const s = this.sim, r = this.last;
    r.pc = this.pc; r.word = bus.fetch(this.pc);
    s.set.imem_data(r.word); s.settle(1);
    r.addr = s.get.dmem_addr(); r.we = s.get.dmem_we();
    if (!r.we) { s.set.dmem_rdata((r.word & 0x7f) === LOAD ? bus.load(r.addr) : 0); }
    s.settle(2);
    r.wdata = s.get.dmem_wdata(); r.wbEn = s.get.wb_en(); r.wbRd = s.get.wb_rd(); r.wbData = s.get.wb_data();

    if (!this.fault) {
      this.follow ??= new Follower(bus as Machine, this.data, this.screen);
      this.model.step(this.follow);
      this.compare(this.model.last);
    }
    if (r.we) bus.store(r.addr, r.wdata);
    s.clock(); s.settle(0);
    this.pc = s.get.imem_addr(); this.steps++;
  }

  /** Only what a program can tell: x0 can't be written, and the address matters only for a load or store. */
  private compare(m: Retired) {
    const r = this.last, w = (x: Retired) => (x.wbEn && x.wbRd ? 1 : 0);
    const say = (what: string, got: number, want: number) => { if (got !== want) this.fault ??= { part: "cpu", step: this.steps, pc: m.pc, word: m.word, what, got, want }; };
    say("which instruction comes next", r.pc, m.pc);
    say("whether to write memory", r.we, m.we);
    if (m.we || (m.word & 0x7f) === LOAD) say("the memory address", r.addr, m.addr);
    if (m.we) say("the value to store", r.wdata, m.wdata);
    say("whether to write a register", w(r), w(m));
    if (w(m)) { say("which register to write", r.wbRd, m.wbRd); say(`the value for x${m.wbRd}`, r.wbData, m.wbData); }
  }
}

export class Machine implements Bus {
  readonly screen = new Uint8Array(SIDE * SIDE); readonly data = new Uint32Array(DATA_WORDS);
  buttons = 0; frame = 0; score = 0; steps = 0;
  /** The program has finished this frame and is waiting for the next. */
  waiting = false;
  /** Stores that landed outside the map: a program (or CPU) gone wrong. */
  strays = 0;
  private program = new Uint32Array(PROGRAM_WORDS);

  constructor(program: readonly number[], readonly core: Core, private seed = 1) {
    if (program.length > PROGRAM_WORDS) throw new Error(`The program is ${program.length} words; ${PROGRAM_WORDS} fit.`);
    this.program.set(program);
    this.reset();
  }
  reset() {
    this.screen.fill(0); this.data.fill(0);
    this.frame = this.score = this.steps = this.strays = 0; this.waiting = false;
    this.core.reset();
  }

  fetch(pc: number) { return this.program[(pc >>> 2) & (PROGRAM_WORDS - 1)]; }
  load(addr: number) { return this.read(addr, this.data, this.screen); }
  /** What `addr` holds right now, for a CPU with this data memory and screen. Nothing changes by reading. */
  read(addr: number, data: Uint32Array, screen: Uint8Array): number {
    const page = addr >>> 12, i = (addr & 0xfff) >>> 2;
    if (page === 0) return data[i];
    if (page === SCREEN >>> 12) return screen[i];
    if (page === IO >>> 12) return i === 0 ? this.buttons : i === 1 ? this.random() : i === 2 ? this.steps : i === 3 ? this.frame : i === 4 ? this.score : 0;
    return 0;
  }
  store(addr: number, value: number) {
    const page = addr >>> 12, i = (addr & 0xfff) >>> 2;
    if (page === 0) this.data[i] = value;
    else if (page === SCREEN >>> 12) this.screen[i] = value & 15;
    else if (page === IO >>> 12 && i === 3) this.waiting = true;
    else if (page === IO >>> 12 && i === 4) this.score = value;
    else this.strays++;
  }
  /** A function of the instruction count, so everything that reads it during one instruction gets the same number. */
  private random() {
    let t = (this.seed + Math.imul(this.steps, 0x6d2b79f5)) | 0;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  }

  step() { this.core.step(this); this.steps++; }
  /** Run until the program is done with its frame, or `max` instructions. Returns how many ran. */
  run(max: number): number {
    let n = 0;
    while (n < max && !this.waiting) { this.step(); n++; }
    return n;
  }
  nextFrame() { this.waiting = false; this.frame = (this.frame + 1) >>> 0; }
}
