/** lib/studio/tools.ts — the Design Studio's tools (hub tiles, sitemap). Add one per shipped tool. */

export interface StudioTool { href: string; title: string; blurb: string; icon: string }

export const STUDIO_TOOLS: StudioTool[] = [
  {
    href: "/core", title: "Boot your CPU", icon: "▣",
    blurb: "Play Snake, Breakout and the Game of Life on a RISC-V processor, then replace it part by part with the hardware you design. Break a gate and see which instruction goes wrong.",
  },
  {
    href: "/core/league", title: "Core League", icon: "⚑",
    blurb: "Race your own RISC-V processor against everyone else's on the same programs. Boards for the fastest, the smallest and the best balance, and one new program every week.",
  },
  {
    href: "/sumo", title: "Gate Sumo", icon: "◎",
    blurb: "Write a robot's brain in ten lines of Verilog and push the other robot out of the ring. Three weight classes, counted in logic gates. Practise without an account.",
  },
  {
    href: "/wave", title: "Wave of the Day", icon: "∿",
    blurb: "Two minutes, one waveform, one line of Verilog. Work out which circuit made the output, in six tries and as few gates as you can. A new one every day, no account needed.",
  },
  {
    href: "/live", title: "The live chip", icon: "▤",
    blurb: "Type Verilog and a chip lays itself out beside it: real SkyWater cells, wired up and running, a moment after every change. It all happens in your browser, and you can try it without an account.",
  },
  {
    href: "/chip", title: "The Living Chip", icon: "▦",
    blurb: "One shared chip where every tile is somebody's design, laid out for real and running live. Zoom in until you can watch single logic cells switch, then add a tile of your own.",
  },
  {
    href: "/bench", title: "BitFlow Bench", icon: "≟",
    blurb: "How well do AI models write, test and debug Verilog? Forty tasks that are published nowhere, graded by simulation. Run any model yourself and add it to the board.",
  },
  {
    href: "/studio/challenges", title: "Circuit challenges", icon: "✓",
    blurb: "Build circuits against a gate budget, from XOR out of four NANDs to a 101 sequence detector. Each is checked by simulation and earns XP.",
  },
  {
    href: "/studio/transistors", title: "Transistor lab", icon: "⊸",
    blurb: "Size the transistors of an inverter, NAND or NOR and watch its transfer curve, delays, noise margins and energy change. Five sizing challenges, checked by simulation, earn XP.",
  },
  {
    href: "/studio/circuit", title: "Circuit editor", icon: "⏚",
    blurb: "Wire gates, flip-flops, switches and LEDs on a canvas and watch the circuit run live, then export Verilog with a testbench.",
  },
  {
    href: "/studio/fsm", title: "FSM designer", icon: "◎",
    blurb: "Draw a Moore or Mealy state machine, step it clock by clock, and get Verilog with a testbench that checks every cycle.",
  },
  {
    href: "/studio/timing", title: "Timing diagram", icon: "⎍",
    blurb: "Draw waveforms cycle by cycle (or sample them from a simulation), export SVG, PNG or WaveJSON, and test a design against them.",
  },
  {
    href: "/studio/logic", title: "Truth table & K-map", icon: "⊞",
    blurb: "Fill in a truth table to get the K-map groups, the minimal sum-of-products and product-of-sums, and Verilog with a testbench that checks every row.",
  },
  {
    href: "/studio/pipeline", title: "CPU pipeline", icon: "⫸",
    blurb: "Write RISC-V assembly and step a 5-stage pipeline cycle by cycle: forwarding, load-use stalls and branch flushes, with CPI and a check against the ISA.",
  },
  {
    href: "/studio/testbench", title: "Testbench generator", icon: "⊳",
    blurb: "Paste a Verilog or SystemVerilog module and get a self-checking testbench: clock and reset, exhaustive or random stimulus, X/Z checks and a slot for your reference model.",
  },
  {
    href: "/studio/generators", title: "Verilog generators", icon: "⚙",
    blurb: "LFSR, CRC, FIFOs (including an asynchronous one), UART receiver, SPI master, arbiter, CDC synchronisers, VGA timing, 7-segment driver, sine table and more, in Verilog or SystemVerilog, each with a self-checking testbench.",
  },
  {
    href: "/studio/boolean", title: "Boolean algebra", icon: "∧",
    blurb: "Type an expression like A'B + AB' and get its truth table, minimal SOP and POS, canonical forms, and an equivalence check against another expression.",
  },
  {
    href: "/studio/numbers", title: "Number formats", icon: "#",
    blurb: "Two's complement in any width, fixed-point Q formats and IEEE-754 half/single/double, bit by bit, with Verilog literals.",
  },
  {
    href: "/studio/cache", title: "Cache simulator", icon: "▦",
    blurb: "Run an address trace through a direct-mapped or set-associative cache: tag/index/offset, hits, the 3 Cs of misses, write-backs and AMAT.",
  },
];

/** The localStorage drafts a share link carries, per tool page (components/studio/ShareControl.tsx). */
export const SHARE_KEYS: Record<string, string[]> = {
  "/studio/circuit": ["bitflow_studio_circuit"],
  "/studio/fsm": ["bitflow_studio_fsm"],
  "/studio/timing": ["bitflow_studio_timing", "bitflow_studio_timing_mode", "bitflow_studio_timing_module", "bitflow_studio_timing_design"],
  "/studio/logic": ["bitflow_studio_logic", "bitflow_studio_logic_form", "bitflow_studio_logic_module"],
  "/studio/pipeline": ["bitflow_studio_pipeline"],
  "/studio/testbench": ["bitflow_studio_testbench"],
  "/studio/generators": ["bitflow_studio_generators"],
  "/studio/boolean": ["bitflow_studio_boolean"],
  "/studio/numbers": ["bitflow_studio_numbers"],
  "/studio/cache": ["bitflow_studio_cache"],
};
