/**
 * lib/compare.ts — what /compare says about other sites. Every fact comes from that site's own page, read on CHECKED, and links to it. What a
 * site doesn't mention is written as exactly that, never as something it can't do. Read them all again before changing CHECKED.
 * Self-check: scripts/compare.check.ts.
 */
export const CHECKED = "2026-12-25";
export interface Fact { text: string; from: string }
export interface Site { id: string; name: string; home: string; /** You'd be better off there if… */ pick: string; why: string; facts: Record<Row, Fact> }
export const ROWS = { what: "What it is", price: "Price", problems: "Problems", languages: "Languages", verify: "Testing and proving", chip: "From code towards a chip" } as const;
export type Row = keyof typeof ROWS;

const HB = "https://hdlbits.01xz.net/wiki/Main_Page", CO = "https://codiode.com/", QS = "https://quicksilicon.in/", H2 = "https://hdl2chips.in/", EP = "https://eda-playground.readthedocs.io/en/latest/intro.html", EL = "https://eda-playground.readthedocs.io/en/latest/login.html";

export const SITES: Site[] = [
  {
    id: "hdlbits", name: "HDLBits", home: HB,
    pick: "You're writing your first Verilog",
    why: "Small steps from a single wire up to state machines, in a good order. You can start without an account; one only keeps your progress.",
    facts: {
      what: { text: "Small circuit exercises, with a tutorial at the start", from: HB }, price: { text: "Free. Nothing on it is for sale", from: HB },
      problems: { text: "178 in its list", from: "https://hdlbits.01xz.net/wiki/Problem_sets" }, languages: { text: "Verilog", from: HB },
      verify: { text: "A few exercises on writing testbenches and reading simulations", from: HB }, chip: { text: "Mentions simulation only", from: HB },
    },
  },
  {
    id: "codiode", name: "Codiode", home: CO,
    pick: "You want as many problems as you can get",
    why: "It has over ten times as many as we do, and you can draw a circuit as well as write one.",
    facts: {
      what: { text: "Practice problems, as circuits you draw or code you write", from: CO }, price: { text: "Free to join, with free problems in every track. Pro is ₹499 a month in India, and $5 to $15 elsewhere", from: "https://codiode.com/shipping" },
      problems: { text: "More than 1,300", from: CO }, languages: { text: "Verilog, SystemVerilog, VHDL, and drawn gates", from: CO },
      verify: { text: "The testbench is written for you", from: CO }, chip: { text: "A schematic and a synthesis report on every run", from: CO },
    },
  },
  {
    id: "quicksilicon", name: "QuickSilicon", home: QS,
    pick: "You want to be taught by an engineer from the industry",
    why: "Paid courses with videos, up to a RISC-V processor and a cache, from somebody with more than ten years in chip design.",
    facts: {
      what: { text: "Courses in design and verification, with videos", from: QS }, price: { text: "22 free modules. Everything is $35 a month or $229 a year", from: QS },
      problems: { text: "152 modules, 22 of them free", from: QS }, languages: { text: "SystemVerilog, and other languages in its playground", from: QS },
      verify: { text: "A testbench course of 43 modules", from: QS }, chip: { text: "Area, cells and slack on a 7 nm library", from: QS },
    },
  },
  {
    id: "hdl2chips", name: "HDL2Chips", home: H2,
    pick: "You're practising SystemVerilog for a verification interview",
    why: "It has whole sections on constraints, assertions, randomization and coverage, and one on finding bugs.",
    facts: {
      what: { text: "Practice problems for interviews", from: H2 }, price: { text: "Its front page doesn't say", from: H2 },
      problems: { text: "Its front page doesn't say", from: H2 }, languages: { text: "Verilog, SystemVerilog", from: H2 },
      verify: { text: "Sections on assertions, constraints and coverage", from: H2 }, chip: { text: "Its front page doesn't mention it", from: H2 },
    },
  },
  {
    id: "eda-playground", name: "EDA Playground", home: "https://www.edaplayground.com/",
    pick: "You need a commercial simulator, or UVM",
    why: "It runs the big companies' simulators in your browser, free. Some of them need an email address from a company or a college.",
    facts: {
      what: { text: "An editor for trying code out and sharing it", from: EP }, price: { text: "Free, commercial simulators included", from: EL },
      problems: { text: "None. You bring your own code", from: EP }, languages: { text: "SystemVerilog, Verilog, VHDL, SystemC and more", from: EP },
      verify: { text: "UVM, SVUnit, plain Verilog or Python", from: EP }, chip: { text: "Synthesis", from: EP },
    },
  },
];

/** Our own column, held to the same rule: each one links to where you can see it. `problems` is counted when the page is made. */
export const OURS: Record<Exclude<Row, "problems">, Fact> = {
  what: { text: "Practice problems, and a workshop that goes from Verilog to a chip", from: "/" },
  price: { text: "Free", from: "/terms" },
  languages: { text: "Verilog, SystemVerilog, VHDL, and tests in Python", from: "/guide/sandbox" },
  verify: { text: "Testbenches graded by the bugs they catch, and proofs that a rule can't be broken", from: "/guide/sandbox" },
  chip: { text: "A finished layout on SkyWater's 130 nm process, checked against the factory's rules, and a live chip that follows your typing", from: "/live" },
};
/** Where the others are ahead of us. */
export const BEHIND = [
  "Codiode has over ten times as many problems, and HDLBits has more than we do too.",
  "HDLBits lets you solve problems without an account. Here you can read every problem and try the live chip, but solving needs one.",
  "EDA Playground runs commercial simulators and UVM. We use Icarus Verilog, Verilator, GHDL and Yosys.",
  "QuickSilicon has an experienced engineer explaining each design on video. Our lessons are text, figures and short animations.",
  "We're new. Fewer people are here to ask.",
];
