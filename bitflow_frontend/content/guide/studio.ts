import type { Chapter, Step } from "@/lib/guide/types";

/** From a tool to the Sandbox, and run there. */
const SANDBOX: Step = { say: "Press **Open in Sandbox**. It asks first, because it replaces the code in your Sandbox.", at: { role: "button", name: "Open in Sandbox" }, do: "click", browser: { asks: "It replaces the code in your Sandbox editors" }, see: { role: "button", name: "Run simulation" } };
const RUN = (say: string, shot?: Step["shot"]): Step => ({ say, at: { role: "button", name: "Run simulation" }, do: "click", see: { text: "ALL TESTS PASSED" }, shot });
const ACCOUNT = { q: "Do I need an account?", a: "Not for the tool. The Sandbox, where you run the Verilog, needs a free account." };
const WIRING: Step = { say: "Drag a part to move it. To make a wire, drag from the small circle on the right of one part to a circle on the left of another." };

const ALARM = `module alarm (input door, input glass, input off, output bell);
  assign bell = (door | glass) & ~off;
endmodule`;
const COUNTER = `module counter (input wire clk, rst, en, output reg [3:0] count);
  always @(posedge clk)
    count <= rst ? 0 : count + en;
endmodule`;
const IN_RANGE = `module in_range (input [3:0] x, output yes);
  assign yes = x >= 4 && x <= 11;
endmodule`;

const chapter: Chapter = {
  slug: "studio",
  title: "Studio",
  about: "Small tools for one job each: circuits, state machines, timing diagrams, K-maps, number formats, pipelines and caches.",
  tasks: [
    {
      id: "draw-a-circuit", title: "Draw a circuit by hand", page: "/studio/circuit", who: "visitor", words: "gates schematic wire switch led logic editor simulate live",
      steps: [
        { say: "Press **New** for an empty page.", at: { role: "button", name: "New", exact: true }, do: "click", see: { text: "No inputs: add a switch" } },
        { say: "The parts are in the list on the left. Press **+ Switch** to add an input.", at: { role: "button", name: "+ Switch" }, do: "click", see: { role: "textbox", name: "Label" } },
        { say: "Give it a name in the box on the right. The name becomes a port of your Verilog.", at: { role: "textbox", name: "Label" }, do: { fill: "door" }, shot: "after" },
        { say: "Add an output with **+ LED**, a light. The list on the right says what's still missing: nothing reaches the light yet.", at: { role: "button", name: "+ LED" }, do: "click", see: { text: "isn't connected, so it reads 0" }, shot: "after" },
        WIRING,
        { say: "The circuit runs while you draw it. Click a switch to turn it on. Wires that carry a 1 turn green." },
        { say: "Your drawing is also Verilog, further down the page. **Open in Sandbox** takes it there, with a testbench that checks it.", at: { role: "heading", name: "Verilog", exact: true } },
      ],
      trouble: [
        { q: "I deleted something by mistake.", a: "Press **Undo** above the drawing, or Ctrl+Z." },
        { q: "The part is on top of another one.", a: "New parts land near the middle. Drag it to where you want it. **Fit** shows the whole circuit." },
        { q: "How do I keep a circuit?", a: "This browser keeps the last one. **Save…** puts it in your account, with earlier versions and a link to share." },
      ],
    },
    {
      id: "verilog-to-circuit", title: "Turn Verilog into a circuit drawing", page: "/studio/circuit", who: "visitor", words: "import schematic draw gates code see understand kmap",
      why: "A drawing is often the quickest way to see what a few lines of code really build.",
      steps: [
        { say: "Press **Import Verilog**.", at: { role: "button", name: "Import Verilog" }, do: "click", see: { role: "textbox", name: "Verilog to import" } },
        { say: "Paste a small module. This one rings a bell when the door or the glass is open, unless the alarm is off.", code: ALARM, at: { role: "textbox", name: "Verilog to import" }, do: { fill: ALARM } },
        { say: "Press **Import**. The tools download the first time, so it can take half a minute.", at: { role: "button", name: "Import", exact: true }, do: "click", see: { role: "button", name: "Download alarm.v" } },
        { say: "Here are your inputs, the gates and the output. Click the switch under **door**, and follow the green wires to the bell.", at: { text: "door", exact: true }, shot: true },
        { say: "Press **K-map** to see the same circuit as a map of all its inputs.", at: { role: "button", name: "K-map" }, do: "click", see: { role: "img", name: "K-map of bell" }, shot: "after" },
      ],
      trouble: [
        { q: "It says the design is too big.", a: "It draws up to 150 gates. Try one module of your design by itself. For bigger ones, use **Synth** in the Sandbox." },
        { q: "My old drawing is gone.", a: "The import replaced it. Press **Undo** to get it back." },
      ],
    },
    {
      id: "circuit-challenge", title: "Solve a circuit challenge", page: "/studio/challenges", who: "learner", words: "nand gates budget puzzle practice xp exercise",
      why: "You build a circuit from the parts you're given, with as few gates as the challenge allows.",
      steps: [
        { say: "Pick a challenge. Each card says what it's worth, how many gates you may use, and which ones.", at: { role: "link", name: "Even parity bit" }, do: "click", see: { role: "button", name: "Check my circuit" }, shot: true },
        { say: "The box at the top is what to build. The inputs and outputs are on the page already, and the list on the left only has the parts you're allowed.", at: { text: "with a 3-input gate counting as two" }, shot: true },
        { say: "Press **Check my circuit** whenever you like. It shows some inputs that give a wrong answer, and what should come out.", at: { role: "button", name: "Check my circuit" }, do: "click", see: { text: "With these inputs" }, shot: "after" },
        { say: "Write down the truth table first, then add gates from the list.", at: { role: "button", name: "+ XOR" }, do: "click", see: { role: "textbox", name: "Label" } },
        WIRING,
        { say: "If you're stuck, press **Hint**.", at: { role: "button", name: "Hint" }, do: "click", see: { role: "button", name: "Hide hint" } },
        { say: "Check it again. The first time it's right, you get the XP.", at: { role: "button", name: "Check my circuit" }, do: "click" },
      ],
      trouble: [
        { q: "It works, but it says I'm over the budget.", a: "It uses more gates than the challenge allows. Look for a gate that does the same work as another one, and share it." },
        { q: "I want to start again.", a: "**Start over** goes back to only the inputs and outputs. Ctrl+Z brings your circuit back." },
      ],
    },
    {
      id: "state-machine", title: "Design a state machine", page: "/studio/fsm", who: "visitor", words: "fsm moore mealy states transitions diagram minimize reset one-hot",
      why: "A state machine is a circuit that remembers which step it's at. It's easier to draw one than to write it.",
      steps: [
        { say: "Start from an example. **Reducible** has seven states and one input, `x`.", at: { role: "button", name: "Reducible" }, do: "click", see: { role: "button", name: "Download reducible.v" } },
        { say: "To draw your own, double-click an empty place to add a state. Click a state, then drag its green dot to another one to add an arrow. Click an arrow to say when it's taken.", at: { text: "Double-click the canvas to add a state." }, shot: true, wide: 1300 },
        { say: "Try it out. Type the input for each clock cycle, one after another.", at: { role: "textbox", name: "Inputs to run" }, do: { fill: "1011 0101" } },
        { say: "Press **Run**. The table shows the state, the input and the output in every cycle.", at: { role: "button", name: "Run", exact: true }, do: "click", see: { role: "button", name: "Open in timing diagram" }, shot: "after" },
        { say: "Press **Minimize states** to find states that do the same thing.", at: { role: "button", name: "Minimize states" }, do: "click", see: { role: "button", name: "Apply" }, shot: "after" },
        { say: "Press **Apply** to join them. Fewer states can mean fewer flip-flops.", at: { role: "button", name: "Apply" }, do: "click", see: { text: "Minimized from 7 states to 5" } },
        { say: "The Verilog follows your drawing. **Open in Sandbox** takes it there, with a testbench that checks every cycle.", at: { role: "heading", name: "Verilog", exact: true } },
      ],
      trouble: [
        { q: "Moore or Mealy?", a: "In a Moore machine the output depends only on the state. In a Mealy machine it also depends on the input right now, so you write the outputs on the arrows." },
        { q: "Two arrows are true at the same time.", a: "They're tried from top to bottom, and the first one that's true wins. Click the state to see the order and change it." },
        { q: "I have the Verilog already.", a: "Open **Import a state machine from Verilog** at the bottom of the page, and it draws the states and arrows for you." },
        ACCOUNT,
      ],
    },
    {
      id: "timing-diagram", title: "Check a design against a timing diagram", page: "/studio/timing", who: "learner", words: "waveform draw wavedrom svg png testbench signals cycles",
      why: "Many exercises give you a drawing of waves and ask for the circuit. Here the drawing becomes the test.",
      steps: [
        { say: "Start with **Counter with enable**. Each row is a signal, and each column is one clock cycle.", at: { role: "button", name: "Counter with enable" }, do: "click" },
        { say: "Click a cell to change it. Try `en` in cycle 1. The counter is still being reset there, so nothing else has to change.", at: { role: "button", name: "en, cycle 1: 0" }, do: "click", see: { role: "button", name: "en, cycle 1: 1" }, shot: "after" },
        { say: "Further down, choose **test my design**.", at: { role: "radio", name: "test my design" }, do: "click", see: { role: "textbox", name: "Your Verilog module" } },
        { say: "Paste your module. Its ports need the same names as the rows. To try it now, use this one.", code: COUNTER, at: { role: "textbox", name: "Your Verilog module" }, do: { fill: COUNTER }, see: { role: "button", name: "Open in Sandbox" } },
        SANDBOX,
        RUN("Press **Run**. It plays the input rows into your design and checks the output rows in every cycle.", "after"),
      ],
      trouble: [
        { q: "It says FAIL.", a: "The line says which cycle, what your drawing expects and what your design gave. Either one could be wrong." },
        { q: "One value doesn't matter.", a: "Click its cell until it shows X. An X in an output isn't checked." },
        { q: "I only want a picture for a report.", a: "**Download SVG** and **Download PNG** are beside the rows. With **+ label** and **+ arrow** you can write on it." },
      ],
    },
    {
      id: "simplify-logic", title: "Simplify a truth table with a K-map", page: "/studio/logic", who: "visitor", words: "karnaugh map sop pos minimise minimize boolean groups dont care quine mccluskey",
      why: "A K-map finds the smallest logic for a truth table. Here you can check one you did by hand.",
      steps: [
        { say: "Clear the table: beside **Set y to all**, press **0**.", at: { role: "button", name: "0", exact: true }, do: "click", see: { role: "button", name: "y at row 3: 0" } },
        { say: "Click a cell to make it 1. Start with row 5.", at: { role: "button", name: "y at row 5: 0" }, do: "click", see: { role: "button", name: "y at row 5: 1" } },
        { say: "And row 7. A third click on a cell gives X, for an input that never happens.", at: { role: "button", name: "y at row 7: 0" }, do: "click", see: { role: "button", name: "y at row 7: 1" } },
        { say: "The map puts neighbours next to each other and groups them. These two are one group, because only `b` changes between them.", at: { role: "img", name: "K-map of y" }, shot: true },
        { say: "So `b` drops out. The answer is written as algebra and as Verilog.", at: { text: "Sum of products" }, shot: true },
        { say: "Press **NAND only** to have it built from NAND gates in the circuit editor, where you can run it.", at: { role: "button", name: "NAND only" }, do: "click", see: { role: "heading", name: "Circuit editor" }, shot: "after" },
      ],
      trouble: [
        { q: "I need more inputs or outputs.", a: "Press **+ input** or **+ output**. It takes up to 6 inputs and 4 outputs." },
        { q: "How did it find the groups?", a: "Press **Play** under the map to see them one at a time. **Quine-McCluskey working** has the method in full." },
      ],
    },
    {
      id: "compare-expressions", title: "Check that two expressions are the same", page: "/studio/boolean", who: "visitor", words: "boolean algebra equivalent simplify de morgan minterms proof identity law",
      steps: [
        { say: "Type an expression in **Expression F**, as you'd write it on paper. `A'` means NOT A, `AB` means A AND B, and `+` means OR.", at: { role: "textbox", name: "Expression F" }, do: { fill: "AB + A'C + BC" } },
        { say: "Type the one you think is the same in **Expression G**.", at: { role: "textbox", name: "Expression G" }, do: { fill: "AB + A'C" }, see: { text: "F and G are equivalent" }, shot: "after" },
        { say: "Now try one that isn't. It tells you the inputs where they differ.", at: { role: "textbox", name: "Expression G" }, do: { fill: "AB + C" }, see: { text: "F ≠ G" }, shot: "after" },
        { say: "Below that is the simplest form of F, and its truth table.", at: { text: "Simplest two-level forms" } },
        { say: "Press **See the K-map groups** to see why it's the simplest.", at: { role: "button", name: "See the K-map groups" }, do: "click", see: { role: "heading", name: "Truth table & K-map" } },
      ],
      trouble: [{ q: "My names have more than one letter.", a: "Untick **one-letter names**. Then `en` is one name, and you write AND as `&` or `*`." }],
    },
    {
      id: "number-formats", title: "See how a number is stored", page: "/studio/numbers", who: "visitor", words: "binary hex convert twos complement signed fixed point float ieee 754 converter",
      steps: [
        { say: "Type a number, such as `-5`.", at: { role: "textbox", name: "Integer value" }, do: { fill: "-5" }, see: { text: "How -5 is stored" } },
        { say: "Negative numbers use two's complement: write 5, flip every bit, then add 1. The page shows each step.", at: { text: "How -5 is stored" }, shot: true },
        { say: "You can also go the other way. Click a bit to flip it, and the number changes.", at: { role: "button", name: "bit 0 is 1" }, do: "click", see: { role: "button", name: "bit 0 is 0" }, shot: "after" },
        { say: "The **Verilog** line is how you'd write it in your code.", at: { text: "8'shFA" } },
        { say: "Numbers with a decimal point have their own tabs. Open **Floating point**.", at: { role: "tab", name: "Floating point" }, do: "click", see: { role: "textbox", name: "Float value" } },
        { say: "It starts with 0.1, which can't be stored exactly. **stored exactly** is the number you really get.", at: { text: "stored exactly" }, shot: true },
      ],
      trouble: [{ q: "It says the number doesn't fit.", a: "Make **Width** bigger, or press **fewest bits**. With 8 bits, a signed number goes from -128 to 127." }],
    },
    {
      id: "generate-a-block", title: "Get a ready-made block of Verilog", page: "/studio/generators", who: "learner", words: "generator fifo uart lfsr crc spi pwm debounce sine vga library ip",
      why: "Some circuits are in every project. You choose the size, and get the code with a test for it.",
      steps: [
        { say: "Pick a block from the list. **Sine lookup table** holds one wave of a sine, which you could turn into a tone.", at: { role: "button", name: "Sine lookup table" }, do: "click", see: { role: "heading", name: "Sine lookup table" }, shot: "after" },
        { say: "Set its size. The code below changes as you type.", at: { role: "spinbutton", name: "Samples (power of 2)" }, do: { fill: "32" }, see: { text: "addr 8 is the peak" } },
        { say: "Choose the language of the design here.", at: { role: "button", name: "SystemVerilog", exact: true }, shot: true },
        SANDBOX,
        RUN("Press **Run**. The testbench that comes with it checks the outputs against a model of what they should be."),
      ],
      trouble: [{ q: "Can I use it in a problem or a contest?", a: "Those want your own work. Use a block in your own projects, or read one to learn how it's done." }],
    },
    {
      id: "write-a-testbench", title: "Get a testbench for your module", page: "/studio/testbench", who: "learner", words: "tb test bench generate self-checking random stimulus verify model",
      steps: [
        { say: "Paste your module. **Use my Sandbox design** brings in the one you're working on. To try it now, use this one: it says whether `x` is from 4 to 11.", code: IN_RANGE, at: { role: "textbox", name: "Your module" }, do: { fill: IN_RANGE }, see: { text: "Every input combination is tried." }, shot: "after" },
        { say: "It has found the ports, and the clock and reset if there are any. A small module gets every input. A bigger one gets random inputs, as many as you ask for.", at: { role: "spinbutton", name: "Random cycles" } },
        SANDBOX,
        { say: "It can't know what your module is meant to do, so you tell it. In `tb.v`, find `TODO` and write what the output should be, in another way than your design does.", code: "exp_yes = (x > 3) && (x < 12);", at: { text: "tb.v" }, do: { edit: ["exp_yes = 'bx;\n    end", "exp_yes = (x > 3) && (x < 12);\n    end"] } },
        RUN("Press **Run**. Every output is now checked against your line.", "after"),
      ],
      trouble: [
        { q: "It passed, but it says the reference model is still empty.", a: "Then it only checked that no output is X or Z, which means undefined or not connected. Fill in the `TODO` to check the values." },
        { q: "Can I do this inside the Sandbox?", a: "Yes. **Generate testbench** there does it for the design you have open." },
      ],
    },
    {
      id: "cpu-pipeline", title: "See why a CPU has to wait", page: "/studio/pipeline", who: "visitor", words: "pipeline hazard forwarding stall flush risc-v assembly cpi load-use branch",
      why: "A pipeline works on five instructions at once. Trouble starts when one needs a result that isn't ready.",
      steps: [
        { say: "Pick **Load-use hazard**. It's a short RISC-V program that uses a value straight after loading it from memory.", at: { role: "button", name: "Load-use hazard" }, do: "click", see: { text: "cycle 1 / 13" } },
        { say: "Go forward one clock cycle at a time. The five boxes are the stages, and each instruction moves one box to the right.", at: { role: "button", name: "Next cycle" }, do: "click", see: { text: "cycle 2 / 13" }, shot: "after" },
        { say: "Jump to the end. In the table, `add x7` is in **ID** for two cycles. It's waiting for the value: that's a stall.", at: { role: "button", name: "Last cycle" }, do: "click", see: { text: "match the ISA reference" }, shot: "after" },
        { say: "Choose **Stall only**. Results aren't passed straight on any more, so the same program takes 22 cycles and not 13.", at: { role: "radio", name: "Stall only" }, do: "click", see: { text: "cycle 1 / 22" } },
        { say: "Choose **No hazard handling**, where nothing waits.", at: { role: "radio", name: "No hazard handling" }, do: "click", see: { text: "cycle 1 / 12" } },
        { say: "Go to the end again. It was the quickest, but the answers are wrong, and it shows you which ones.", at: { role: "button", name: "Last cycle" }, do: "click", see: { text: "from the ISA reference:" }, shot: "after" },
      ],
      trouble: [{ q: "Can I run my own program?", a: "Yes. Type it in the box on the left. It takes the basic RV32I instructions, without the byte and half-word loads, and a few short forms such as `li` and `mv`." }],
    },
    {
      id: "cache-misses", title: "Find out why a cache misses", page: "/studio/cache", who: "visitor", words: "cache hit miss conflict capacity compulsory associativity amat tag index offset lru",
      why: "A cache is a small, fast memory that keeps what was used lately. A miss means going to the slow memory instead.",
      steps: [
        { say: "Pick **Conflict thrash**. It's a list of addresses that a program reads, one after another.", at: { role: "button", name: "Conflict thrash" }, do: "click", shot: true },
        { say: "Go to the start. The cache is empty.", at: { role: "button", name: "Start", exact: true }, do: "click", see: { text: "Empty cache." } },
        { say: "Go forward one read. The address splits into a tag, a set and an offset. It misses, because nothing has been loaded yet.", at: { role: "button", name: "Forward one access" }, do: "click", see: { text: "MISS (compulsory)" }, shot: "after" },
        { say: "Go to the end. No read was a hit. The two halves of the list want the same places, and keep pushing each other out: a **conflict** miss.", at: { role: "button", name: "End", exact: true }, do: "click", see: { text: "MISS (conflict)" } },
        { say: "Give each set room for two. Choose **2-way** in **Associativity**. The cache is the same size, and most reads are now hits.", at: { role: "combobox", name: "Associativity" }, do: { choose: "2-way" }, see: { text: "hit rate (24 / 32)" }, shot: "after" },
        { say: "**What if?** tries other shapes for you with the same list. **AMAT** is the average time of one read, in clock cycles.", at: { role: "heading", name: "What if?" } },
      ],
      trouble: [{ q: "Can I use my own addresses?", a: "Yes. Write one on each line: `R 0x1A2C` for a read, or `W 4096` for a write." }],
    },
    {
      id: "shape-transistors", title: "Pull a real transistor into shape", page: "/analog", who: "visitor", words: "analog circuit current mirror amplifier oscillator size width length ngspice sky130 spice simulate silicon",
      why: "In an analog circuit, the sizes of the transistors decide everything. Here you change them on the chip itself and see what the circuit does.",
      steps: [
        { say: "The left transistor gets exactly 10 µA, and the right one should copy it. The curve shows the copy. It has to stay inside the band, and at first it doesn't.", at: { role: "img", name: "copied current" } },
        { say: "**L** is the length of the transistor. Pull at it, or choose it and hold the right arrow key, and the curve gets flatter.", at: { role: "slider", name: "Length of M1 and M2" }, do: { press: "PageUp" }, shot: true, wide: 1366, tall: 760 },
        { say: "Press **Cut M2 open** to look inside. The current passes under the gate.", at: { role: "button", name: "Cut M2 open" }, do: "click", shot: "after", wide: 1366, tall: 760 },
        { say: "Press **Start over** to go back to the first sizes.", at: { role: "button", name: "Start over", exact: true }, do: "click", see: { text: "0.6 µm² of transistors" } },
      ],
      trouble: [
        { q: "The chip doesn't appear.", a: "Your browser or graphics card can't draw it. The curve, the drawing and the sliders under **All sizes** still work." },
        { q: "Is this the same as the transistor lab in the Studio?", a: "No. The lab uses a simple textbook model for a single gate. This page uses the models of a real factory." },
      ],
    },
    {
      id: "size-transistors", title: "See what a transistor's size does", page: "/studio/transistors", who: "visitor", words: "cmos inverter nmos pmos width delay voltage noise margin vtc sizing",
      why: "Every gate is a few transistors. Their widths decide how fast it switches and how much energy it takes.",
      steps: [
        { say: "This is an inverter, a gate with two transistors. The curve shows the output as the input rises. The dot is where the output crosses over.", at: { role: "img", name: "Transfer curve" }, shot: true },
        { say: "**Load** is what the gate has to drive: the wires and gates after it. Change it from 20 to 40.", at: { role: "spinbutton", name: "Load in fF" }, do: { fill: "40" } },
        { say: "Both delays have nearly doubled, and so has the energy.", at: { text: "Rising delay" }, shot: true },
        { say: "Now make the lower transistor wider: set **NMOS width** to 1. It pulls the output down, so the falling delay gets shorter.", at: { role: "spinbutton", name: "NMOS width in µm" }, do: { fill: "1" } },
        { say: "Then try a challenge from the row at the top. Change the widths until every target says **ok**, and press **Check my sizes**.", at: { role: "button", name: "Balance an inverter" }, do: "click", see: { role: "button", name: "Check my sizes" }, shot: "after" },
      ],
      trouble: [{ q: "Are these the numbers of a real chip?", a: "Not quite. It uses a simple model, and real transistors are slower. What gets faster or slower is right, but don't rely on the exact picoseconds." }],
    },
    {
      id: "share-a-drawing", title: "Send someone what you made in a Studio tool", page: "/studio/boolean", who: "visitor", words: "share link copy friend url",
      steps: [
        { say: "Make something first, in any Studio tool. Here, type an expression.", at: { role: "textbox", name: "Expression F" }, do: { fill: "A(B + C)" } },
        { say: "Press **See the K-map groups**. It opens the same thing in the K-map tool.", at: { role: "button", name: "See the K-map groups" }, do: "click", see: { role: "heading", name: "Truth table & K-map" } },
        { say: "Press **Share** at the top. The link is copied, and is also in the box at the bottom.", at: { role: "button", name: "Share", exact: true }, do: "click", see: { role: "textbox", name: "Share link" }, shot: "after" },
        { say: "Everything you made is inside the link itself, so nothing is uploaded. Whoever opens it is asked before it replaces their own work." },
      ],
      trouble: [
        { q: "It says the design is too big for a link.", a: "In the circuit editor, press **Save…** and then **Share link**, which works for any size. In the other tools, download the code and send that." },
        { q: "There's no **Share** button.", a: "The circuit challenges and the transistor lab don't have one." },
      ],
    },
  ],
};
export default chapter;
