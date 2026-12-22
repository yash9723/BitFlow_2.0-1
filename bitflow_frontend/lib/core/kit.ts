/**
 * lib/core/kit.ts — the six-week CPU lab a teacher can start with one button (/core/teach, POST /api/classes { kit: "core" }):
 * what each week sets, what to do in class, and questions with their answers. Self-check: scripts/kit.check.ts.
 */
export interface Week {
  title: string; goal: string;
  /** Problem slugs and "core:" milestones (lib/lessons.ts): the week's assignment. */
  set: string[];
  /** An Academy chapter worth reading first. */
  read: string;
  inClass: string[];
  ask: { q: string; a: string }[];
}

export const KIT_NAME = "RISC-V CPU lab";
export const KIT: Week[] = [
  {
    title: "The ALU", goal: "Build the part that adds, subtracts, shifts and compares.", set: ["rv-alu"], read: "binary-arithmetic",
    inClass: ["Play Snake on the software CPU at /core. Pause it and step through a few instructions: what is the ALU being asked to do?",
              "When their ALU passes, students swap it in and play Snake on it."],
    ask: [{ q: "Why is -1 less than 1 for SLT but not for SLTU?", a: "The bits are the same. SLT reads the top bit as a sign; SLTU reads 0xFFFFFFFF as a very large number." },
          { q: "What does SRA do that SRL doesn't?", a: "It copies the sign bit into the gap, so dividing a negative number by a power of two still gives a negative number." }],
  },
  {
    title: "Registers and immediates", goal: "Give the CPU somewhere to keep values, and a way to read the constants inside instructions.", set: ["rv-regfile", "rv-immgen"], read: "registers",
    inClass: ["Pause a program at /core and watch the register table while stepping. Which register is the program using as a counter?"],
    ask: [{ q: "Why two read ports but only one write port?", a: "An instruction like add reads two registers and writes one, all in the same cycle." },
          { q: "The bits of a branch offset are scattered around the instruction. What never moves, and why does that help?", a: "The sign is always bit 31, and rs1, rs2 and rd stay where they are. The registers can be read before anyone knows what the instruction is." }],
  },
  {
    title: "Branches and a first datapath", goal: "Decide whether to jump, and connect the parts into a CPU that runs straight-line code.", set: ["rv-branch", "rv-datapath"], read: "combinational",
    inClass: ["Draw the path of one add from the program counter to the register it writes. Mark every multiplexer on the way.",
              "Use \"Break one gate\" at /core and find out from the message which part it was in."],
    ask: [{ q: "RISC-V has no \"branch if greater than\". How does a program get one?", a: "It swaps the operands: a > b is the same as b < a, so blt does the job." },
          { q: "Bit 30 tells add from sub. Why must addi ignore it?", a: "In addi that bit is part of the constant. Only srai uses it, because a shift amount leaves the upper bits free." }],
  },
  {
    title: "The whole CPU", goal: "Add memory, branches and jumps. When this passes, the CPU runs real programs.", set: ["rv-cpu"], read: "memory",
    inClass: ["Boot the finished CPU at /core and play Snake on it.", "Break one gate in it, then step to the instruction that goes wrong first."],
    ask: [{ q: "Follow an lw from the program counter to the register it writes. What does it pass through?", a: "Instruction memory, the register file, the ALU for the address, data memory, the write-back multiplexer, and the register file again." },
          { q: "Why does that path set the speed of the clock?", a: "Everything has to settle within one cycle, and this is the longest way through." }],
  },
  {
    title: "Race it", goal: "Measure the CPU as a chip and race it on the season's programs.", set: ["core:race"], read: "timing",
    inClass: ["Enter last week's CPU as it is. Then race it against BitFlow's own pipeline and compare the figures under the two screens."],
    ask: [{ q: "This CPU takes one cycle an instruction and a pipeline takes more. How can the pipeline still win?", a: "Each stage does less, so its clock is faster. Time is cycles multiplied by the clock period." },
          { q: "Which figure would you attack first, cycles or clock, and why?", a: "For a single-cycle CPU it's the clock: the cycles can't go below one an instruction." }],
  },
  {
    title: "Make it better", goal: "Change one thing on purpose, predict the effect, and measure it.", set: ["core:improve"], read: "rtl-to-gds",
    inClass: ["Pick one idea: split the work into stages, forward a result early, shorten the slowest path, or share a piece of hardware. Write down what you expect before you measure."],
    ask: [{ q: "What did you change, and which figure moved?", a: "Look for a prediction made before measuring and a reason for the result, also when it got worse." },
          { q: "In a pipeline, what happens when an instruction needs the word that the one before it is still loading?", a: "It waits a cycle. The word isn't there yet, so there is nothing to forward." }],
  },
];

const DAY = 86_400_000;
/** The six assignments for a class that starts at `start` (midnight where the teacher is): each due a minute before the next week begins. */
export const kitAssignments = (start: Date) => KIT.map((w, i) => ({ title: `Week ${i + 1}: ${w.title}`, slugs: w.set, dueAt: new Date(start.getTime() + (i + 1) * 7 * DAY - 60_000) }));

/** Why a start date can't be used, or null. */
export const startProblem = (start: Date, now = Date.now()) =>
  Number.isNaN(start.getTime()) ? "Pick the day the lab starts." : Math.abs(start.getTime() - now) > 366 * DAY ? "The lab has to start within a year of today." : null;
