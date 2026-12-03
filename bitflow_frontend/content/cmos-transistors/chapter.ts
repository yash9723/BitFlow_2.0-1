import { p, ul } from "@/lib/academy/draw";
import type { AcademyTopic } from "@/lib/academy-types";

const chapter: AcademyTopic = {
  slug: "cmos-transistors",
  title: "CMOS at Transistor Level",
  summary: "Open up a gate: how a MOSFET's current sets where a gate switches, how fast it drives a load and how much energy each switch costs, and how to size NAND and NOR transistors.",
  icon: "⊸",
  difficulty: "advanced",
  order: 22,
  estimatedMinutes: 40,
  prerequisites: ["logic-families"],
  sections: [
    {
      id: "mosfet",
      heading: "A transistor is a switch with a current limit",
      blocks: [
        p("Chapter 5 treated transistors as switches: on or off. That's enough to get the logic right, but not to say how fast a gate is or where exactly it switches. For that you need to know **how much current** a transistor passes, and that depends on three things: the gate voltage, the drain voltage and the transistor's shape."),
        p("An NMOS turns on once its gate is more than a **threshold voltage** V_T above its source. The amount above, V_GS − V_T, is the **overdrive**. With a small drain voltage the transistor acts like a resistor (the **linear** region). Once the drain is more than the overdrive above the source, the channel pinches off and the current stops growing: the transistor is **saturated**."),
        { kind: "formula", text: "I_D = (k′/2) · (W/L) · (V_GS − V_T)²", note: "The square law for a saturated transistor. k′ is the process's strength (µ·Cox), W the channel's width and L its length." },
        { kind: "anim", id: "mos-iv" },
        { kind: "anim", id: "fig-mos-sluice" },
        { kind: "anim", id: "vid-mosfet" },
        p("Two of those letters are the designer's to choose: **W** and **L**. L is almost always the shortest the process allows (0.15 µm in sky130), because a short channel is fast. So **width is the knob**: twice the width, twice the current, and twice the capacitance."),
        { kind: "example", title: "A saturated NMOS", problem: "An NMOS is 0.42 µm wide and 0.15 µm long, with k′ = 200 µA/V², V_T = 0.45 V and its gate at 1.8 V. How much current does it pass when saturated?", steps: ["W/L = 0.42 ÷ 0.15 = 2.8.", "Overdrive = 1.8 − 0.45 = 1.35 V, squared is 1.8225 V².", "I_D = 100 µA/V² × 2.8 × 1.8225 V²."], answer: "About **0.51 mA**." },
        p("A PMOS works the same way, upside down: it turns on when its gate is more than |V_T| **below** its source, which sits at VDD. Its carriers are holes, which move about **2.5 times** more slowly than electrons here, so a PMOS of the same size passes about 2.5 times less current."),
      ],
    },
    {
      id: "inverter",
      heading: "Sizing an inverter",
      blocks: [
        p("An inverter is one PMOS pulling up and one NMOS pulling down. At its **switching threshold** V_M the output equals the input, both transistors are saturated, and they carry the same current. Setting the two square-law currents equal gives V_M."),
        { kind: "formula", text: "V_M = (V_Tn + r·(VDD − |V_Tp|)) ÷ (1 + r),  r = √(k′p·Wp ÷ k′n·Wn)", note: "r compares the two transistors' strengths. When r = 1 they're equally strong and V_M is half the supply." },
        p("With equal widths the PMOS is weaker, r = √(1 ÷ 2.5) ≈ 0.63, and the inverter switches at about **0.80 V** instead of 0.9 V. Making the PMOS **2.5 times wider** makes r = 1 and centres the threshold. A centred threshold gives equal noise margins on both sides and equal rising and falling delays."),
        { kind: "anim", id: "mos-sizing" },
        { kind: "practice", question: "Electrons are 2.5 times as mobile as holes. An inverter's NMOS is 0.5 µm wide. How wide should the PMOS be for V_M = VDD/2?", options: ["0.2 µm", "0.5 µm", "1.25 µm", "2.5 µm"], correctIndex: 2, explanation: "The PMOS must be 2.5 times wider to pass the same current: 0.5 × 2.5 = **1.25 µm**." },
        { kind: "callout", tone: "note", text: "Real standard cells often use a smaller ratio, around 1.5 to 2. The next sections show why: a wider PMOS also costs area and input capacitance." },
      ],
    },
    {
      id: "stacks",
      heading: "Stacks: why NAND beats NOR",
      blocks: [
        p("In a 2-input NAND the two NMOS are in **series**: current to ground has to pass through both. Two transistors in series behave like one twice as long, so the pull-down is **half as strong**. The two PMOS are in **parallel**, and only one needs to turn on to pull up, so the pull-up is as strong as an inverter's."),
        p("To make a NAND drive as hard as an inverter, each series NMOS must be **twice as wide**. A NOR is the other way round: its two PMOS are in series, so they must be twice as wide, and PMOS are already the wide ones."),
        { kind: "table", headers: ["Gate", "NMOS width", "PMOS width", "Input capacitance", "vs. inverter"], rows: [
          ["Inverter", "1", "2.5", "1 + 2.5 = 3.5", "1"],
          ["2-input NAND", "2", "2.5", "2 + 2.5 = 4.5", "≈ 1.29"],
          ["2-input NOR", "1", "5", "1 + 5 = 6", "≈ 1.71"],
        ], caption: "Widths for equal drive, in units of the inverter's NMOS. The last column is the gate's logical effort: how much more input capacitance it needs to drive as well as an inverter." },
        p("That ratio is called **logical effort**, and it's why chip designers prefer NAND to NOR. A NOR with the same drive presents a bigger load to whatever drives it, and takes more area. Synthesis tools know this and pick NANDs when they can."),
        { kind: "practice", question: "Unsized, with every transistor the same width, which gate has the slower falling output?", options: ["The inverter", "The 2-input NAND", "The 2-input NOR", "They are the same"], correctIndex: 1, explanation: "The NAND pulls down through **two NMOS in series**, which is like one transistor twice as long. The NOR pulls down through either NMOS alone." },
      ],
    },
    {
      id: "delay",
      heading: "Delay: charging a capacitor",
      blocks: [
        p("A gate's output drives the gates of the next stage, plus wires. All of it is **capacitance** C. Switching the output means moving charge C·ΔV with the current the transistors can deliver. So delay is simply **charge divided by current**."),
        { kind: "formula", text: "t_p ≈ C · (VDD/2) ÷ I_D", note: "The time to move the output halfway, at the transistor's saturation current. A rough estimate, but it shows every trend." },
        { kind: "example", title: "How fast is an inverter?", problem: "The NMOS from the first example (0.51 mA when saturated) discharges a 20 fF load from 1.8 V. Estimate the falling delay.", steps: ["The output has to fall by half the supply: 0.9 V.", "Charge to remove: 20 fF × 0.9 V = 18 fC.", "Time: 18 fC ÷ 0.51 mA."], answer: "About **35 ps**. The transistor lab's simulator gets 35.1 ps for the same inverter." },
        ul(
          "**More load, more delay**: delay grows in proportion to C. That's why fan-out costs time.",
          "**Wider transistors, less delay**, but only up to a point. A wider transistor also has more drain capacitance on its own output (**self-load**), and more gate capacitance for the stage before it to charge.",
          "**Higher supply, much less delay**: current grows with the square of the overdrive. Lowering VDD to save power slows every gate.",
        ),
        p("A fair way to compare designs is the **FO4 delay**: an inverter driving four copies of itself. Because the load grows with the inverter's own size, the FO4 delay hardly depends on how big it is. It does depend on the PMOS-to-NMOS ratio, and the best ratio isn't the 2.5 that centres V_M. It's about **√2.5 ≈ 1.58**: a narrower PMOS rises a little slower but loads the stage before it less. In the transistor lab that takes the FO4 delay from **15.4 ps** down to **14.7 ps**."),
        { kind: "practice", gate: true, question: "Doubling both transistor widths of an inverter that drives a large fixed load roughly…", options: ["doubles its delay", "halves its delay", "leaves its delay unchanged", "quarters its delay"], correctIndex: 1, explanation: "Twice the width gives twice the current into the same load, so **about half the delay**. The gain shrinks as the inverter's own capacitance becomes a bigger share of the load." },
      ],
    },
    {
      id: "energy",
      heading: "Energy per switch",
      blocks: [
        p("Each time the output rises, the PMOS charges the load from VDD: the supply delivers C·VDD² of energy. Half of it is stored in the capacitor, half is burned in the PMOS. When the output falls, the NMOS dumps the stored half to ground. So one full up-and-down cycle costs **C·VDD²**, whatever the transistor sizes."),
        { kind: "formula", text: "E = C · VDD² per cycle,   P = α · C · VDD² · f", note: "α is the activity factor: the fraction of clock cycles in which the node switches." },
        { kind: "example", title: "Energy of one node", problem: "A 20 fF node at 1.8 V switches in 10% of the cycles of a 1 GHz clock. What does it cost per cycle, and on average?", steps: ["Per up-and-down cycle: 20 fF × 1.8² = 64.8 fJ.", "Average power: 0.1 × 64.8 fJ × 1 GHz."], answer: "**64.8 fJ** per cycle and **6.48 µW** on average." },
        p("Two more costs ride on top. While the input is half way, both transistors conduct for a moment and current flows straight from VDD to ground: **short-circuit current**. It grows with slow input edges, which is one reason timing tools limit slew. And the transistors' own drain capacitance is part of C, so oversized transistors waste energy on every switch."),
        { kind: "practice", question: "A chip's supply drops from 1.8 V to 1.2 V, with the same capacitance, activity and clock. Its dynamic power becomes about…", options: ["67% of before", "44% of before", "33% of before", "the same"], correctIndex: 1, explanation: "Power goes with VDD²: (1.2 ÷ 1.8)² = 0.444, so about **44%**." },
      ],
    },
    {
      id: "cells",
      heading: "From sizing to standard cells",
      blocks: [
        p("You won't size transistors gate by gate in a digital design. The foundry's **standard cell library** has done it for you, in several **drive strengths**: in sky130, `sky130_fd_sc_hd__inv_1`, `inv_2`, `inv_4` and so on are the same inverter with wider and wider transistors. Synthesis and placement pick the strength each net needs: big cells for long wires and heavy fan-out, small ones elsewhere to save area and power."),
        p("Every number in this chapter appears in the cell's timing file: delay as a function of input slew and output load, input capacitance, and energy per switch. That's what static timing analysis (chapter 17) reads, and what the place-and-route flow (chapter 21) optimises."),
        { kind: "link", href: "/studio/transistors", label: "Transistor lab", text: "Size an inverter, NAND and NOR yourself, against five challenges graded by simulation." },
        { kind: "callout", tone: "tip", text: "After a layout run in the Sandbox, open the Interactive view and point at a cell: the names tell you which drive strength the tools chose where." },
      ],
    },
  ],
  quiz: [
    { id: "q1", question: "In saturation, how does an NMOS's current depend on its overdrive V_GS − V_T?", options: ["Linearly", "With its square", "Exponentially", "Not at all"], correctIndex: 1, explanation: "The square law: I_D = (k′/2)(W/L)(V_GS − V_T)²." },
    { id: "q2", question: "Which dimension does a digital designer usually change to make a transistor stronger?", options: ["Its length L", "Its width W", "Its threshold voltage", "Its oxide thickness"], correctIndex: 1, explanation: "L stays at the minimum for speed; W sets the current." },
    { id: "q3", question: "Why is a PMOS made wider than the NMOS in an inverter?", options: ["Holes are less mobile than electrons", "To lower the threshold voltage", "To reduce capacitance", "PMOS can't be minimum size"], correctIndex: 0, explanation: "Holes are slower, so a PMOS needs more width to pass the same current." },
    { id: "q4", question: "With equal NMOS and PMOS widths, where is the inverter's switching threshold?", options: ["Exactly VDD/2", "Below VDD/2", "Above VDD/2", "At VDD"], correctIndex: 1, explanation: "The weaker PMOS loses the tug of war sooner, so the output drops at a lower input: below half the supply." },
    { id: "q5", question: "To drive as hard as an inverter, each NMOS in a 2-input NAND must be…", options: ["the same width", "twice as wide", "half as wide", "four times as wide"], correctIndex: 1, explanation: "Two in series act like one twice as long, so each needs twice the width." },
    { id: "q6", question: "Why do designers prefer NAND gates to NOR gates in CMOS?", options: ["NOR gates can't be built in CMOS", "A NOR's series PMOS must be very wide", "NAND gates use fewer transistors", "NOR gates leak more"], correctIndex: 1, explanation: "A NOR stacks the slow PMOS in series, so for equal drive they must be twice as wide again: more area and input capacitance." },
    { id: "q7", question: "A gate's delay is roughly proportional to…", options: ["C ÷ I", "I ÷ C", "C × I", "VDD ÷ C"], correctIndex: 0, explanation: "Moving charge C·ΔV with current I takes time C·ΔV/I." },
    { id: "q8", question: "What energy does one full up-and-down switching cycle of a node take from the supply?", options: ["½·C·VDD²", "C·VDD²", "2·C·VDD²", "C·VDD"], correctIndex: 1, explanation: "Charging takes C·VDD² from the supply; half is stored and later dumped to ground on the way down." },
    { id: "q9", question: "What is the FO4 delay?", options: ["The delay of four gates in a row", "An inverter driving four copies of itself", "The fourth clock edge", "A gate with four inputs"], correctIndex: 1, explanation: "A fan-out-of-4 inverter: a standard yardstick for a process's speed, almost independent of size." },
    { id: "q10", question: "Why does making a transistor ever wider eventually stop speeding up a gate?", options: ["The threshold voltage rises", "Its own drain capacitance grows with it", "Wider transistors leak less", "The supply can't deliver the current"], correctIndex: 1, explanation: "Self-load: the drain capacitance grows with width, so the gate ends up mostly charging itself." },
  ],
  flashcards: [
    { id: "f1", front: "Square law (saturated MOSFET)", back: "I_D = (k′/2)(W/L)(V_GS − V_T)²" },
    { id: "f2", front: "Switching threshold V_M", back: "Where V_out = V_in; both transistors saturated and carrying equal current." },
    { id: "f3", front: "PMOS-to-NMOS width ratio for V_M = VDD/2", back: "The mobility ratio µn/µp, about 2.5 here." },
    { id: "f4", front: "Transistors in series", back: "Act like one transistor that is as long as both together: half the current for two." },
    { id: "f5", front: "Logical effort", back: "A gate's input capacitance divided by an inverter's, for the same drive. NAND2 about 4/3, NOR2 about 5/3 (with a mobility ratio of 2)." },
    { id: "f6", front: "Gate delay", back: "t_p ≈ C·(VDD/2) ÷ I_D: charge over current." },
    { id: "f7", front: "Energy per switching cycle", back: "C·VDD², independent of transistor size." },
    { id: "f8", front: "Short-circuit current", back: "Flows while both transistors conduct during an input edge; grows with slow edges." },
    { id: "f9", front: "Drive strength (_1, _2, _4)", back: "The same standard cell with wider transistors: more current, more input capacitance." },
  ],
  videos: [],
};

export default chapter;
