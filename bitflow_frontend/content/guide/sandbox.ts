import type { Chapter, Step } from "@/lib/guide/types";

const RUN: Step = { say: "Press **Run**.", at: { role: "button", name: "Run simulation" }, do: "click", see: { text: "Simulation finished successfully" } };
/** A laptop's screen shows little of the waveform until this is done. */
const ROOM: Step[] = [
  { say: "On a laptop there isn't much room for it. Open the settings with the gear at the top.", at: { role: "button", name: "Editor and Sandbox settings" }, do: "click", see: { role: "button", name: "Output focus" } },
  { say: "Press **Output focus** to give the waveform most of the screen. **Balanced** puts it back.", at: { role: "button", name: "Output focus" }, do: "click" },
  { say: "Close the settings.", at: { role: "button", name: "Close settings" }, do: "click" },
];
const COUNTER = `module counter #(parameter WIDTH = 4)
  (input wire clk, rst, en, output reg [WIDTH-1:0] count);
  always @(posedge clk) count <= rst ? 0 : count + en;
endmodule`;

const chapter: Chapter = {
  slug: "sandbox",
  title: "The Sandbox",
  about: "Write Verilog, run it, and see what every signal did.",
  tasks: [
    {
      id: "first-simulation", title: "Run your first simulation", page: "/sandbox", who: "learner",
      why: "A simulation runs your design with made-up inputs, so you can see whether it does what you meant before it's ever a chip.",
      steps: [
        { say: "The Sandbox opens with a small counter to start from. Your design is on the left, in `design.v`. The code that tests it, the testbench, is on the right, in `tb.v`.", at: { role: "tab", name: "design.v" }, shot: true },
        { say: "Press **Run**, or Ctrl+Enter. It runs in your browser and takes a few seconds the first time.", at: { role: "button", name: "Run simulation" }, do: "click", see: { text: "Simulation finished successfully" }, shot: true },
        { say: "Look at **Output**. A green **PASS** means the simulation ran to its end. Anything the testbench prints is here too, such as `Final count: 4`.", at: { text: "PASS" }, shot: true },
        { say: "Below it, **Waves** shows every signal over time. Each row is one signal, and time runs from left to right.", at: { role: "tab", name: "Waves", exact: true } },
        { say: "On a laptop there isn't much room for it. Open the settings with the gear at the top.", at: { role: "button", name: "Editor and Sandbox settings" }, do: "click", see: { role: "button", name: "Output focus" } },
        { say: "Press **Output focus** to give the waveform most of the screen. **Balanced** puts it back.", at: { role: "button", name: "Output focus" }, do: "click", shot: true },
        { say: "Close the settings.", at: { role: "button", name: "Close settings" }, do: "click" },
        { say: "Press the line button beside **count** to draw the counter as a staircase. You can see it climb, hold still while `en` is 0, and wrap round to 0.", at: { role: "button", name: "Plot count as a line" }, do: "click", see: { role: "button", name: "Show count as values" }, shot: "after" },
      ],
      trouble: [
        { q: "The output is red and there's no waveform.", a: "Your code didn't compile. The first red line says which line to look at. Fix that one first, because later errors often come from it." },
        { q: "It says PASS, but the design is wrong.", a: "PASS only means the simulation finished. Whether the result is right is up to the testbench, so check the waveform or add checks to `tb.v`." },
        { q: "I can't see the waveform.", a: "It's below the output, and may be off the screen. Scroll down, drag the bar above **Output** upwards, or use **Output focus** as in step 6." },
      ],
    },
    {
      id: "fix-an-error", title: "Find and fix an error", page: "/sandbox", who: "learner", words: "syntax compile red wrong broken debug",
      steps: [
        { say: "Make a mistake on purpose. In `design.v`, delete the `;` at the end of the line that says `count <= count + 1'b1;`.", at: { role: "tab", name: "design.v" }, do: { edit: ["count + 1'b1;", "count + 1'b1"] } },
        { say: "Press **Run**.", at: { role: "button", name: "Run simulation" }, do: "click", see: { text: "syntax error" } },
        { say: "Read the **first** red line. It names the file and the line where the simulator got stuck, which is often one line after the mistake.", at: { text: "syntax error" }, shot: true },
        { say: "Put the `;` back.", at: { role: "tab", name: "design.v" }, do: { edit: ["count + 1'b1", "count + 1'b1;"] } },
        { say: "Press **Run** again.", at: { role: "button", name: "Run simulation" }, do: "click", see: { text: "Simulation finished successfully" } },
      ],
      trouble: [{ q: "There are twenty errors.", a: "Fix only the first and run again. One missing `;` or `end` often causes all of them." }],
    },
    {
      id: "read-a-waveform", title: "Find a moment in the waveform", page: "/sandbox", who: "learner", words: "waves signals zoom marker search value vcd",
      steps: [
        RUN, ...ROOM,
        { say: "Say what you're looking for: a signal, then `==`, then a value. Try `count == 9`.", at: { role: "textbox", name: "Find a value, e.g. count == 5" }, do: { fill: "count == 9" } },
        { say: "Press the arrow to jump to the next time it's true.", at: { role: "button", name: "Next match" }, do: "click", shot: "after" },
        { say: "Press **h** beside a signal to change how its number is written: hex, decimal or binary.", at: { role: "button", name: "h", exact: true }, do: "click" },
        { say: "With a lot of signals, type part of a name to show only those.", at: { role: "textbox", name: "Filter signals by name" }, do: { fill: "count" }, shot: "after" },
        { say: "In the chart itself, scroll to zoom, click to place marker A, and Shift+click to place marker B. The time between them is shown above.", at: { role: "tab", name: "Waves", exact: true } },
      ],
    },
    {
      id: "debugger", title: "Step through time with the debugger", page: "/sandbox", who: "learner", words: "time travel why value cycle",
      steps: [
        RUN, ...ROOM,
        { say: "Open the **Debugger**, beside Waves.", at: { role: "tab", name: "Debugger" }, do: "click", see: { role: "button", name: "Start debugging" } },
        { say: "Start it. It runs your design again and keeps every clock cycle.", at: { role: "button", name: "Start debugging" }, do: "click", see: { role: "button", name: "Next cycle" } },
        { say: "Go forward one clock cycle at a time, or drag the slider. If a check failed, **First failure** takes you to it.", at: { role: "button", name: "Next cycle" }, do: "click", shot: true },
        { say: "Click a signal to ask why it has that value. You get the line that set it and what that line read, and you can keep following it back.", at: { role: "button", name: "Why is count" }, do: "click", shot: "after" },
      ],
    },
    {
      id: "more-files", title: "Split a design into files", page: "/sandbox", who: "learner", words: "module multiple add file readmemh rom",
      steps: [
        { say: "Press **+** beside `design.v` and give the file a name, such as `alu.v`. For data to load with `$readmemh`, use a name like `rom.hex`.", at: { role: "button", name: "Add a design file" }, do: "click", browser: { asks: "New file name", answer: "alu.v" }, see: { role: "tab", name: "alu.v" } },
        { say: "Each file has its own tab. When you run, they're all compiled together, so a module in one can use a module in another.", at: { role: "tab", name: "alu.v" }, shot: true },
      ],
    },
    {
      id: "generate-a-testbench", title: "Get a testbench written for you", page: "/sandbox", who: "learner", words: "tb test generate self-checking",
      steps: [
        { say: "Press **Generate testbench**. It reads the ports of the top module in `design.v`, and asks before it replaces what's in `tb.v`.", at: { role: "button", name: "Generate testbench" }, do: "click", browser: { asks: "Replace tb.v with a generated testbench" }, shot: true },
        RUN,
        { say: "It resets your design, tries many inputs and checks that nothing is left undefined. It can't know what the right answers are, so search it for `TODO` and fill in what should come out.", at: { text: "Testbench" } },
      ],
    },
    {
      id: "start-from-a-template", title: "Start from a template", page: "/sandbox", who: "learner", words: "example starter uart fsm adder",
      steps: [
        { say: "Open **Template** and pick one. There are adders, a flip-flop, a state machine, a UART and more, each with a testbench.", at: { role: "combobox", name: "Load a Verilog template" }, do: { choose: "FSM Skeleton" }, shot: true },
        RUN,
      ],
      trouble: [{ q: "Will I lose my code?", a: "A template replaces both editors. If you've changed anything, it asks first. Save your project before you say yes." }],
    },
    {
      id: "other-languages", title: "Use SystemVerilog, VHDL or Python", page: "/sandbox", who: "learner", server: true, words: "vhdl cocotb python systemverilog ghdl verilator language",
      steps: [
        { say: "The design and the testbench each have a language. Verilog and SystemVerilog share one setting.", at: { role: "combobox", name: "Design language" } },
        { say: "The quickest start is a template. Pick **VHDL: 4-bit ALU**, or the **cocotb** one for a testbench in Python.", at: { role: "combobox", name: "Load a Verilog template" }, do: { choose: "VHDL: 4-bit ALU" }, see: { text: "design.vhd" }, shot: "after" },
        { say: "Press **Run**. These run on our servers and not in your browser, so they take a few seconds more.", at: { role: "button", name: "Run simulation" }, do: "click", see: { text: "Simulation finished successfully" } },
      ],
    },
    {
      id: "see-the-gates", title: "See your design as gates", page: "/sandbox", who: "learner", words: "synthesis synth yosys schematic fsm fpga latch lut",
      why: "Synthesis turns your code into real hardware parts. It's how you find out whether what you wrote can be built, and how big it is.",
      steps: [
        { say: "Press **Synth**. The tools download the first time, about 6 MB, and then run in your browser.", at: { role: "button", name: "Synth" }, do: "click", see: { text: "Cells by type" } },
        { say: "The summary counts gates and flip-flops. **Latches** should nearly always be 0: a latch usually means an `if` or `case` that forgot something.", at: { text: "Latches" }, shot: true },
        { say: "**Schematic** draws the circuit.", at: { role: "tab", name: "Schematic" }, do: "click", see: { role: "img", name: "Schematic of" }, shot: "after" },
        { say: "**FPGA** shows how much of a real chip it would use. If you wrote a state machine, **FSM** draws its states.", at: { role: "tab", name: "FPGA" }, do: "click" },
      ],
    },
    {
      id: "virtual-board", title: "Try it on a virtual board", page: "/sandbox", who: "learner", words: "board switches leds buttons interactive",
      steps: [
        { say: "Press **Board**. Your design becomes gates, and its ports become switches and lights.", at: { role: "button", name: "Board", exact: true }, do: "click", see: { role: "button", name: "Power cycle" } },
        { say: "Turn on `en`, so the counter counts.", at: { role: "button", name: "en[0]" }, do: "click" },
        { say: "Press **Step** for one clock cycle, and watch the outputs.", at: { role: "button", name: "Step", exact: true }, do: "click", shot: true },
        { say: "Press **Run** to let the clock go by itself. You can change its speed beside it.", at: { role: "button", name: "Run", exact: true }, do: "click", see: { role: "button", name: "Pause", exact: true }, shot: "after" },
      ],
    },
    {
      id: "prove-it", title: "Prove a design can't go wrong", page: "/sandbox", who: "learner", server: true, words: "formal verification assert assume cover solver",
      why: "A testbench tries some inputs. A proof covers every possible one.",
      steps: [
        { say: "Press **Prove**.", at: { role: "button", name: "Prove" }, do: "click", see: { role: "button", name: "Load a working example" } },
        { say: "You say what must always be true, with `assert`. Load the example, a counter that must never go past 9. It's checked straight away.", at: { role: "button", name: "Load a working example" }, do: "click", browser: { asks: "Replace both editors with the formal example" }, see: { text: "Every assertion holds" }, shot: true },
        { say: "**Proved** means there is no input that breaks it, ever. If there is one, you get the shortest way to reach it, as a waveform. After you change something, press **Run again**.", at: { text: "Every assertion holds" }, shot: true },
      ],
    },
    {
      id: "clock-crossings", title: "Check signals that cross between clocks", page: "/sandbox", who: "learner", words: "cdc clock domain crossing metastability synchroniser",
      steps: [
        { say: "Press **CDC**. It finds every place where a signal made by one clock is used by another.", at: { role: "button", name: "CDC" }, do: "click", see: { text: "nothing crosses between clocks" } },
        { say: "The counter has one clock, so there's nothing to find. In a design with two, each crossing is listed with its line, and marked safe or not.", at: { text: "nothing crosses between clocks" }, shot: true },
      ],
    },
    {
      id: "same-behaviour", title: "Check that a change kept the behaviour", page: "/sandbox", who: "learner", server: true, words: "equivalence equiv compare refactor versions",
      steps: [
        { say: "Press **Equiv** after you've tidied up a design that already worked.", at: { role: "button", name: "Equiv" }, do: "click", see: { role: "textbox", name: "Reference design code" } },
        { say: "Paste the version to compare with. In a saved project you can pick an earlier version instead. To try it now, paste this: the same counter, written another way.", code: COUNTER, at: { role: "textbox", name: "Reference design code" }, do: { fill: COUNTER } },
        { say: "Press **Check equivalence**.", at: { role: "button", name: "Check equivalence" }, do: "click", see: { text: "Proven equivalent" } },
        { say: "**Proven equivalent** means no input can tell them apart. If they differ, you see the first clock cycle where they do.", at: { text: "Proven equivalent" }, shot: true },
      ],
    },
    {
      id: "live-chip", title: "Watch your code become a chip", page: "/live", who: "visitor", words: "live chip layout place route cells wires sky130 try",
      why: "The live chip lays your design out again after every change, so you can see what a line of code costs in cells and wires.",
      steps: [
        { say: "The page opens on a small design that's already a chip, and running: it works out Fibonacci numbers. Every bar is a real cell. It flashes when its output changes.", at: { role: "img", name: "The chip of fibonacci" }, shot: true, wide: 1100 },
        { say: "Pick another design under **Start from**, or type your own. The tools download the first time, about 6 MB.", at: { role: "combobox", name: "Start from" }, do: { choose: "Rule 90" }, see: { role: "img", name: "The chip of rule90" }, shot: "after", wide: 1100 },
        { say: "Press **One clock tick** to stop it and follow it one step at a time. **Run** starts it again.", at: { role: "button", name: "One clock tick" }, do: "click" },
        { say: "Press **Copy a link to this** to show somebody. The code travels inside the link and isn't sent to us.", at: { role: "button", name: "Copy a link to this" } },
      ],
      trouble: [
        { q: "It stopped letting me type.", a: "Without an account you get five minutes. Your code is kept: create a free account and it opens in the Sandbox." },
        { q: "Is this the chip a factory would make?", a: "No. It's laid out by simplified rules, so you can see the idea at once. For a layout that's checked against the factory's rules, see [Turn it into a chip](#chip-numbers)." },
      ],
    },
    {
      id: "live-chip-beside-your-code", title: "Watch a chip follow your code", page: "/sandbox", who: "learner", words: "live chip layout place route cells wires",
      steps: [
        { say: "Press **Live chip**, above the testbench. The chip of your design takes the testbench's place. The tools download the first time, about 6 MB.", at: { role: "button", name: "Live chip" }, do: "click", see: { role: "img", name: "The chip of" }, shot: "after", wide: 1100 },
        { say: "Type in your design, and the chip follows a moment later. If a line has a mistake, the last good chip stays and the line is named below it.", at: { role: "tab", name: "design.v" } },
        { say: "Press **Back to the testbench** when you're done.", at: { role: "button", name: "Back to the testbench" }, do: "click", see: { role: "button", name: "Generate testbench" } },
      ],
    },
    {
      id: "chip-numbers", title: "Turn it into a chip", page: "/sandbox", who: "learner", server: true, words: "asic layout gds sky130 area timing fmax power tapeout openroad",
      steps: [
        { say: "Press **ASIC**. It builds your design from the cells of a real process, SkyWater's 130 nm.", at: { role: "button", name: "ASIC" }, do: "click", see: { role: "region", name: "Summary" } },
        { say: "**Area** is how big it is, and **Fmax** is the fastest clock it could run at. These are estimates, from before the wires are drawn.", at: { role: "region", name: "Summary" }, shot: true },
        { say: "**Critical path** is the slowest route through it. Click a line there to jump to the code.", at: { role: "region", name: "Critical path" } },
        { say: "Press **Lay out** to have every cell placed and every wire drawn. A small design takes a minute or two. You get 10 layouts a day.", at: { role: "button", name: "Lay out" }, do: "click", untested: "It would start a real layout.", shot: true },
      ],
    },
    {
      id: "save-a-project", title: "Save your work", page: "/sandbox", who: "learner", words: "project version history open rename",
      steps: [
        { say: "Press **Not saved**.", at: { role: "button", name: "Not saved" }, do: "click", see: { role: "menuitem", name: "Save as a project" }, shot: "after" },
        { say: "Pick **Save as a project** and give it a name.", at: { role: "menuitem", name: "Save as a project" }, do: "click", browser: { asks: "Name for this project", answer: "My counter" }, see: { role: "button", name: "My counter" } },
        { say: "From now on, Ctrl+S saves a new version. Open this menu again for **History**, where you can go back to any of them.", at: { role: "button", name: "My counter" }, do: "click", see: { role: "menuitem", name: "History" }, shot: "after" },
      ],
      trouble: [{ q: "I closed the tab before saving.", a: "Open the Sandbox again in the same browser. It keeps what was in the editors." }],
    },
    {
      id: "regression-tests", title: "Keep several tests and run them all", page: "/sandbox", who: "learner", words: "regression suite tests",
      steps: [
        { say: "Tests belong to a project, so save yours first. Press **Not saved**.", at: { role: "button", name: "Not saved" }, do: "click", see: { role: "menuitem", name: "Save as a project" } },
        { say: "Pick **Save as a project**.", at: { role: "menuitem", name: "Save as a project" }, do: "click", browser: { asks: "Name for this project", answer: "My counter" }, see: { role: "button", name: "My counter" } },
        { say: "Press **Tests**.", at: { role: "button", name: "Tests" }, do: "click", see: { role: "textbox", name: "New test name" } },
        { say: "Name what this testbench checks.", at: { role: "textbox", name: "New test name" }, do: { fill: "counts and wraps" } },
        { say: "Add it. Do the same for each behaviour you want to keep working.", at: { role: "button", name: "Add the current testbench as a test" }, do: "click", see: { role: "button", name: "Run all 1" } },
        { say: "Press **Run all** after every change. Each run is kept, so you can see which version broke something.", at: { role: "button", name: "Run all 1" }, do: "click", see: { text: "all passing" }, shot: "after" },
      ],
    },
    {
      id: "share-a-link", title: "Share a design with a link", page: "/sandbox", who: "learner", words: "send publish fork copy url",
      steps: [
        { say: "Press **Share**. You get a link that anyone can open, even without an account. They see your code and can copy it, but can't change yours.", at: { role: "button", name: "Share", exact: true }, do: "click", browser: { asks: "Anyone with this link can view and fork this design" }, shot: true },
      ],
      trouble: [{ q: "I shared it, then changed the code.", a: "The link shows the design as it was when you shared it. If it's a saved project, press **Share** again and the same link gets the new version." }],
    },
    {
      id: "work-in-pairs", title: "Work on it together, live", page: "/sandbox", who: "learner", words: "pair collaborate friend live session",
      steps: [
        { say: "Save the project first. Press **Not saved**.", at: { role: "button", name: "Not saved" }, do: "click", see: { role: "menuitem", name: "Save as a project" } },
        { say: "Pick **Save as a project**.", at: { role: "menuitem", name: "Save as a project" }, do: "click", browser: { asks: "Name for this project", answer: "My counter" }, see: { role: "button", name: "Pair: invite someone" } },
        { say: "Press **Pair** and send the link to one other person. You both type in the same editors, and only you can save.", at: { role: "button", name: "Pair: invite someone" }, do: "click", untested: "It needs the live service, which test runs don't have.", shot: true },
      ],
    },
    {
      id: "ask-the-ai", title: "Ask the AI helper", page: "/sandbox", who: "learner", words: "assistant chat explain error help bitstorm",
      steps: [
        { say: "Press **AI**. It can see the code in your editors and the last output.", at: { role: "button", name: "Open AI assistant" }, do: "click", see: { role: "textbox", name: "Ask about your design" } },
        { say: "**Explain errors** and **Explain waveform** are the two quickest ways to use it.", at: { role: "button", name: "Explain errors" }, shot: true },
        { say: "Or ask something yourself, then press Enter. It can be wrong, so run what it suggests before you trust it.", at: { role: "textbox", name: "Ask about your design" }, do: { fill: "Why does count wrap to 0 after 15?" } },
      ],
    },
    {
      id: "set-up-the-editor", title: "Set up the editor how you like it", page: "/sandbox", who: "learner", words: "settings theme font size tabs wrap dark light",
      steps: [
        { say: "Press the gear at the top.", at: { role: "button", name: "Editor and Sandbox settings" }, do: "click", see: { role: "slider", name: "Font size" } },
        { say: "Colours, font, size and tabs change as you pick them, and stay that way in every editor on the site.", at: { role: "slider", name: "Font size" }, shot: true },
        { say: "**Layout** gives more room to your code or to the output. You can also drag the bars between the panels.", at: { role: "button", name: "Code focus" }, do: "click" },
        { say: "Close it when you're done.", at: { role: "button", name: "Close settings" }, do: "click" },
      ],
    },
    {
      id: "make-a-report", title: "Make a lab report", page: "/sandbox", who: "learner", words: "pdf print college assignment document",
      steps: [
        RUN,
        { say: "Press **Report**. Your code, the output and the waveform are already in it.", at: { role: "button", name: "Report", exact: true }, do: "click", see: { role: "dialog", name: "Lab report" } },
        { say: "Give it a title, and write the aim and what you found.", at: { role: "textbox", name: "Report title" }, do: { fill: "Lab 1: a 4-bit counter" }, shot: "after" },
        { say: "Press **Print / Save as PDF**. In the box that opens, choose **Save as PDF** as the printer.", at: { role: "button", name: "Print / Save as PDF" }, do: "click", untested: "It opens the computer's own print box." },
      ],
    },
    {
      id: "download-files", title: "Take your files with you", page: "/sandbox", who: "learner", words: "zip export download vcd png gtkwave",
      steps: [
        RUN,
        { say: "**ZIP** has your design, the testbench and the waveform.", at: { role: "button", name: "ZIP" }, shot: true },
        { say: "**PNG** is a picture of the run, for a post or a slide.", at: { role: "button", name: "PNG" } },
        { say: "**WAVE.VCD** is the waveform by itself. GTKWave and most other viewers can open it.", at: { role: "button", name: "WAVE.VCD" } },
      ],
    },
  ],
};
export default chapter;
