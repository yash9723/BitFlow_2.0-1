/**
 * lib/compare.ts — what /compare says about other sites. Every fact comes from that site's own page, read on CHECKED, and links to it, and
 * `seen` holds the words there that back it up. What we looked for and didn't find is written as exactly that, never as something the site
 * can't do. scripts/compare.check.ts --live opens every page again and looks for those words: run it before changing CHECKED.
 */
export const CHECKED = "2026-12-25";
export interface Fact { text: string; from: string; /** Words on that page that say so; a|b where a page differs by country. Left out only for what we looked for and didn't find. */ seen?: string[] }
export interface Site { id: string; name: string; home: string; /** You'd be better off there if… */ pick: string; why: string; whySeen: Fact; facts: Record<Row, Fact> }
export const ROWS = { what: "What it is", price: "Price", problems: "Problems", languages: "Languages", verify: "Testing and proving", chip: "From code towards a chip" } as const;
export type Row = keyof typeof ROWS;

const HB = "https://hdlbits.01xz.net/wiki/Main_Page", CO = "https://codiode.com/", QS = "https://quicksilicon.in/", H2 = "https://hdl2chips.in/", EP = "https://eda-playground.readthedocs.io/en/latest/intro.html", EL = "https://eda-playground.readthedocs.io/en/latest/login.html";
const fact = (text: string, from: string, ...seen: string[]): Fact => ({ text, from, ...(seen.length ? { seen } : {}) });

export const SITES: Site[] = [
  {
    id: "hdlbits", name: "HDLBits", home: HB,
    pick: "You're writing your first Verilog",
    why: "Small steps from a single wire up to state machines. You can start without an account; one keeps your progress.",
    whySeen: fact("", HB, "track your progress", "finite-state machines"),
    facts: {
      what: fact("Small circuit exercises that start as a tutorial", HB, "small circuit design exercises", "Earlier problems follow a tutorial style"),
      price: fact("We found no prices on it", HB),
      problems: fact("178, counting its list", "https://hdlbits.01xz.net/wiki/Problem_sets", "Output Zero", "T flip-flop"),
      languages: fact("Verilog", HB, "using Verilog Hardware Description Language"),
      verify: fact("A few exercises on writing testbenches and reading simulations", HB, "Writing Testbenches", "Reading Simulations"),
      chip: fact("It checks your circuit by simulating it", HB, "simulating with a set of test vectors"),
    },
  },
  {
    id: "codiode", name: "Codiode", home: CO,
    pick: "You want as many problems as you can get",
    why: "It says it has more than 1,300, which is far more than we do, and you can draw a circuit as well as write one.",
    whySeen: fact("", CO, "1,300+ problems", "Draw it or write it"),
    facts: {
      what: fact("Practice problems, as circuits you draw or code you write", CO, "Draw the circuit or write the Verilog"),
      price: fact("Free to join, with free problems in every track. Pro is ₹499 a month in India, and $5 to $15 elsewhere", "https://codiode.com/shipping", "₹499/month", "$5–$15/month"),
      problems: fact("More than 1,300", CO, "1,300+ problems"),
      languages: fact("Verilog, SystemVerilog, VHDL, and drawn gates", CO, "Verilog, SystemVerilog and VHDL in the RTL editor"),
      verify: fact("The testbench is written for you", CO, "The test bench is already written"),
      chip: fact("A schematic and a synthesis report on every run", CO, "Every run also gives you a synthesis report", "Every run draws your module as a schematic"),
    },
  },
  {
    id: "quicksilicon", name: "QuickSilicon", home: QS,
    pick: "You want to be taught by an engineer from the industry",
    why: "Paid courses with videos, up to a RISC-V processor and a cache. The instructor has worked at ARM and Tenstorrent.",
    whySeen: fact("", QS, "RISC-V Processor Design", "VIPT Cache Design", "ARM and Tenstorrent"),
    facts: {
      what: fact("Courses in design and verification, with videos", QS, "Hands-on RTL Design & Verification", "Our two-part videos"),
      price: fact("22 free modules. All six paid courses are ₹2,999 a month in India, and $35 in the US", QS, "130 paid modules + 22 free", "₹2,999|$35", "All 6 paid courses in one plan"),
      problems: fact("152 modules, 22 of them free", QS, "130 paid modules + 22 free"),
      languages: fact("SystemVerilog, and other languages in its playground", QS, "SystemVerilog", "debug RTL in multiple HDLs"),
      verify: fact("A testbench course of 43 modules", QS, "Hands-on Testbench Design", "43 modules"),
      chip: fact("Area, cells and slack on a 7 nm library", QS, "ASAP7 7nm", "slack"),
    },
  },
  {
    id: "hdl2chips", name: "HDL2Chips", home: H2,
    pick: "You're practising SystemVerilog for a verification interview",
    why: "It has whole sections on constraints, assertions, randomization and coverage, and one on finding bugs.",
    whySeen: fact("", H2, "Randomization", "Constraints", "Assertions", "Coverage", "Bug Hunt"),
    facts: {
      what: fact("Practice problems for interviews", H2, "interview prep platform for hardware engineers"),
      price: fact("It calls its problems free. We found no prices on its front page", "https://hdl2chips.in/basic_gates", "Free Online Problems"),
      problems: fact("No total given. A learner it quotes finished more than 200", H2, "200+ Verilog problems"),
      languages: fact("Verilog, SystemVerilog", H2, "The online editor supports Verilog and SystemVerilog"),
      verify: fact("Sections on assertions, constraints and coverage", H2, "Write SystemVerilog assertions", "Write SystemVerilog constraints", "Write SystemVerilog coverage models"),
      chip: fact("Interview pages on timing analysis and physical design", H2, "STA, physical design"),
    },
  },
  {
    id: "eda-playground", name: "EDA Playground", home: "https://www.edaplayground.com/",
    pick: "You need a commercial simulator, or UVM",
    why: "It runs commercial simulators in your browser, free. Some of them need an email address from a company or a college.",
    whySeen: fact("", EL, "completely free of charge", "institutional email address"),
    facts: {
      what: fact("An editor for trying code out and sharing it", EP, "Share your code and simulation results with a web link"),
      price: fact("Free, some commercial simulators included", EL, "completely free of charge"),
      problems: fact("We found none. You type in your own code", EP),
      languages: fact("SystemVerilog, Verilog, VHDL, SystemC and more", EP, "SystemVerilog, Verilog, VHDL, C++/SystemC, and other HDLs"),
      verify: fact("UVM, SVUnit, plain Verilog or Python", EP, "UVM, SVUnit, plain Verilog, or Python"),
      chip: fact("Synthesis", EP, "simulating and synthesizing"),
    },
  },
];
export const CHIPDEV: Fact = fact("ChipDev has shut down.", "https://chipdev.io/", "ChipDev has shut down");

/** Our own column, held to the same rule: each one links to where you can see it. `problems` is counted when the page is made. */
export const OURS: Record<Exclude<Row, "problems">, Fact> = {
  what: { text: "Practice problems, and a workshop that goes from Verilog to a chip", from: "/" },
  price: { text: "Free for learners", from: "/terms" },
  languages: { text: "Verilog, SystemVerilog, VHDL, and tests in Python", from: "/guide/sandbox" },
  verify: { text: "Testbenches graded by the bugs they catch, and proofs that a rule can't be broken", from: "/guide/sandbox" },
  chip: { text: "A finished layout on SkyWater's 130 nm process, checked against the factory's rules, and a live chip that follows your typing", from: "/live" },
};
/** Where the others are ahead of us. */
export const BEHIND = [
  "Codiode and HDLBits both have more problems than we do.",
  "HDLBits lets you solve problems without an account. Here you can read every problem and try the live chip, but solving needs one.",
  "EDA Playground runs commercial simulators and UVM. We use Icarus Verilog, Verilator, GHDL and Yosys.",
  "QuickSilicon has an experienced engineer explaining each design on video. Our lessons are text, figures and short animations.",
  "We're new. Fewer people are here to ask.",
];
