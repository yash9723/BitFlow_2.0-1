/**
 * lib/path/curriculum.ts — how the Learning path (/learn) ties the Academy's chapters to the
 * practice modules. Each module reads its chapters first, then practises with its problems.
 *
 * Nothing here changes an id, a URL or an unlock rule: chapters keep /academy/<slug> and stay open
 * to everyone, problems keep /problems/<slug> and the module locks in lib/path/state.ts.
 * scripts/learning-path.check.ts checks that every chapter appears exactly once.
 */
import { BEGINNER_MODULE_DEFS, INTERMEDIATE_MODULE_DEFS, ADVANCED_MODULE_DEFS } from "@/lib/problems/modules";
import type { LearningLevel, PathModule } from "@/lib/problem-types";

export type ModuleDef = Omit<PathModule, "problems">;

export interface LevelDef {
  id: string;
  title: string;
  /** Problems with this learningLevel are grouped into this level's modules (as /learn always did). */
  learningLevel: LearningLevel;
  blurb: string;
  modules: ModuleDef[];
}

export const LEVELS: LevelDef[] = [
  { id: "lvl_beginner", title: "Beginner", learningLevel: "Verilog Beginner",
    blurb: "From what a bit is to your first flip-flop.", modules: BEGINNER_MODULE_DEFS },
  { id: "lvl_intermediate", title: "Intermediate", learningLevel: "Verilog Intermediate",
    blurb: "Circuits that remember: latches, registers, counters and memory.", modules: INTERMEDIATE_MODULE_DEFS },
  { id: "lvl_advanced", title: "Advanced", learningLevel: "Verilog Advanced",
    blurb: "Control logic, protocols, a CPU, and how RTL becomes a chip.", modules: ADVANCED_MODULE_DEFS },
];

/** The Academy chapters each module reads before its problems, in reading order. */
export const MODULE_READING: Record<string, string[]> = {
  mod_logic_gates:       ["what-is-digital", "number-systems", "gates", "boolean-algebra", "logic-families"],
  mod_combinational:     ["binary-arithmetic", "codes", "karnaugh-maps", "quine-mccluskey", "adders-comparators", "combinational", "arithmetic-circuits"],
  mod_sequential_basics: ["sequential"],
  mod_shift_registers:   ["registers"],
  mod_sequential_design: ["counters"],
  mod_memory:            ["memory", "adc-dac"],
  mod_sv:                ["gates-to-verilog"],
  mod_fsm_basics:        ["fsms"],
  mod_fsm_advanced:      ["timing"],
  mod_capstone:          ["rtl-to-gds", "cmos-transistors"],
};

/** A chapter worth rereading for a practice-only module (a link, not a lesson of that module). */
export const MODULE_REREAD: Record<string, string> = {
  mod_latches:    "sequential",
  mod_flip_flops: "sequential",
};

/** What a learner can do once the module is done. */
export const MODULE_OUTCOME: Record<string, string> = {
  mod_logic_gates:       "Read a truth table, simplify it, and write every basic gate in Verilog.",
  mod_combinational:     "Design adders, multiplexers, decoders and comparators that work on whole words.",
  mod_sequential_basics: "Store a bit with a flip-flop and build a simple register.",
  mod_latches:           "Build SR and D latches and explain when they change.",
  mod_flip_flops:        "Write SR, JK, D and T flip-flops that change only on a clock edge.",
  mod_shift_registers:   "Move bits in and out serially or in parallel, in either direction.",
  mod_sequential_design: "Design synchronous counters and clock dividers for any sequence.",
  mod_flip_flops_ext:    "Use resets, enables and other flip-flop variants correctly.",
  mod_sequential_utils:  "Detect edges, synchronise inputs and build small pipeline stages.",
  mod_counters_advanced: "Build up/down, modulo-N and Gray code counters.",
  mod_memory:            "Size and describe RAM, ROM and FIFOs, and read data from them.",
  mod_sv:                "Write SystemVerilog with always_comb, always_ff, enums and structs.",
  mod_fsm_basics:        "Turn a word description into a Moore or Mealy machine and test it.",
  mod_fsm_advanced:      "Build protocol controllers such as SPI, I²C and an arbiter.",
  mod_capstone:          "Design a complete system from several modules, as in an interview.",
  mod_riscv:             "Build a RISC-V CPU that runs loops and function calls, then play Snake on it.",
};

/** Chapters whose lesson page carries an interactive Anatomy figure (components/figures). */
export const CHAPTERS_WITH_FIGURE = new Set(["gates", "logic-families", "sequential", "registers", "counters", "memory", "cmos-transistors", "fsms", "rtl-to-gds", "timing"]);

export const ALL_MODULES: ModuleDef[] = LEVELS.flatMap((l) => l.modules);
