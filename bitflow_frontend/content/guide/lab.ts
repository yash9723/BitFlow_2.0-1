import type { Chapter, Step } from "@/lib/guide/types";

const RUN: Step = { say: "Press **Run the bench**. Your Verilog is turned into logic gates in your browser, and the gates drive the parts. The first time takes longer, because about 6 MB of tools download.", at: { role: "button", name: "Run the bench" }, do: "click", see: { role: "button", name: "Pause", exact: true } };
const start = (label: string, part: string, say: string): Step => ({ say, at: { role: "combobox", name: "Start from" }, do: { choose: label }, see: { role: "button", name: `Remove ${part}` } });
const LOST = { q: "It asks whether to replace what's on the bench.", a: "You've changed the code. A ready-made bench replaces it, so save yours first with **Save or share** if you want to keep it." };

const chapter: Chapter = {
  slug: "lab",
  title: "Board Lab and the Bench",
  about: "Run your Verilog on a 3D board, wire up parts of your own, and put a design on a real board.",
  tasks: [
    {
      id: "first-lesson", title: "Do your first Board Lab lesson", page: "/lab", who: "learner", words: "led beginner start fpga check goals xp course",
      why: "Each lesson is one small circuit. You write it, watch it work on a board, and have it checked.",
      steps: [
        { say: "The lessons go from one light to a robot. Open the first, **Light an LED**. An LED is a small light on the board.", at: { role: "link", name: "Light an LED" }, do: "click", see: { role: "button", name: "Check my design" } },
        { say: "**Goals** says what your design has to do. The text at the top of the page explains the Verilog you need for it.", at: { role: "region", name: "Goals" }, shot: true },
        { say: "Your code goes in `lab.v`. Change it so that it does what the goals ask. If you're stuck, open **Hints** under the goals.", at: { text: "lab.v" }, do: "code" },
        { say: "Press **Run on the board** and look at the lights. The first time takes longer, because the tools download.", at: { role: "button", name: "Run on the board" }, do: "click", see: { role: "button", name: "Reload the design" } },
        { say: "Press **Check my design**. It tries your design against each goal. The first time you finish a lesson, you get 20 XP.", at: { role: "button", name: "Check my design" }, do: "click", see: { text: "lesson complete" }, shot: "after", wide: 560 },
        { say: "A link to the next lesson appears beside the button.", at: { role: "link", name: "Next: Button to LED" } },
      ],
      trouble: [
        { q: "A goal has a red cross.", a: "The line under it says what your design did instead. Change the code and press **Check my design** again. You can try as often as you like." },
        { q: "I want my first code back.", a: "Press **Start over** above the editor. It puts back what the lesson started with." },
        { q: "Do I need an account?", a: "No. Without one, your code and the lessons you've finished are kept in this browser only, and there's no XP." },
      ],
    },
    {
      id: "use-the-board", title: "Use the 3D board", page: "/lab/bench", who: "visitor", words: "switch button press turn zoom rotate camera robot look",
      steps: [
        start("Remote-control robot", "robot", "This bench has a robot that you drive with the switches. Pick **Remote-control robot** in **Start from**."),
        RUN,
        { say: "Drag the board to turn it, and scroll to zoom in or out. You can click the switches and buttons on the board itself." },
        { say: "The same switches are under the board as plain buttons, for the keyboard. Turn on **SW3**, which drives the left wheel forwards.", at: { role: "button", name: "SW3 off" }, do: "click", see: { role: "button", name: "SW3 on" }, shot: "after" },
        { say: "Turn on **SW1** for the right wheel. With both on, the robot goes straight.", at: { role: "button", name: "SW1 off" }, do: "click", see: { role: "button", name: "SW1 on" } },
        { say: "Press **Look at the robot** to see it close up.", at: { role: "button", name: "Look at the robot" }, do: "click", see: { role: "button", name: "Show the whole bench" }, shot: "after" },
        { say: "If it has driven off, put it back.", at: { role: "button", name: "Put the robot back at the start" }, do: "click" },
      ],
      trouble: [
        { q: "Nothing happens when I press a switch.", a: "The design has to be running. Press **Run the bench**, or **Resume** if you paused it. Also look in the code: a switch only does something if your design uses `sw`." },
        { q: "It says it's running at less than full speed.", a: "Your computer can't work out every clock cycle in time, so the bench runs slower than a real board would. The results are the same." },
        LOST,
      ],
    },
    {
      id: "choose-a-board", title: "Run your design on another board", page: "/lab", who: "visitor", words: "boards basys nexys arty de10 tang nano icebreaker icestick ulx3s orangecrab fomu tinyfpga upduino pico-ice icepi zero cynthion glasgow butterstick olimex tiny tapeout supercon badge gallery look closely",
      why: "The lessons start on BitFlow's own board, but your design runs the same on any of the others. Pick the one you own, or the one you'd like to.",
      steps: [
        { say: "Under the lessons you'll find all the boards. Pick **Basys 3**.", at: { role: "link", name: "Basys 3" }, do: "click", see: { role: "radio", name: "Basys 3" } },
        { say: "Drag the board to turn it, and scroll to look closer. Everything is where it is on the real one, down to the pin names printed beside the lights and switches.", at: { role: "img", name: "Basys 3 in 3D, with its lights, buttons and the parts beside it" }, shot: true },
        { say: "Press **Run on the board**. Your design now drives this board's lights, and you can press its buttons.", at: { role: "button", name: "Run on the board" }, do: "click", see: { role: "button", name: "Reload the design" } },
        { say: "Change boards with the strip of pictures above. Your code stays, and so does what's running.", at: { role: "radio", name: "iCEstick" }, do: "click", see: { role: "img", name: "iCEstick in 3D, with its lights, buttons and the parts beside it" } },
      ],
      trouble: [
        { q: "Some of my lights are missing.", a: "Boards differ. The iCEstick has five LEDs and no buttons, and few boards have a display. A note on the picture says what's missing, and the **Lab board** has everything." },
        { q: "Can I put it on the real one?", a: "On many of them, yes. **Build a lesson for a real board**, further down, shows how." },
      ],
    },
    {
      id: "run-a-bench", title: "Run a ready-made bench", page: "/lab/bench", who: "visitor", words: "example screen vga knob picture monitor sound speaker demo",
      why: "The Bench is a table with a board, a box of parts and your own Verilog. Starting from one that works is the quickest way to see what it can do.",
      steps: [
        { say: "**Start from** has four benches that already work: a picture on a screen, a synthesizer, a robot and a light matrix. Pick **Rings and a knob**.", at: { role: "combobox", name: "Start from" }, do: { choose: "Rings and a knob" }, shot: true },
        RUN,
        { say: "The code on the left works out every dot of the picture. Press **Look at the screen**.", at: { role: "button", name: "Look at the screen" }, do: "click", see: { role: "button", name: "Show the whole bench" }, shot: "after" },
        { say: "Turn the knob with this slider, or on the bench. The rings move faster.", at: { role: "slider", name: "Knob" }, do: { fill: "200" }, see: { text: "200", exact: true } },
        { say: "Press **Pause** to stop the clock and hold everything still.", at: { role: "button", name: "Pause", exact: true }, do: "click", see: { role: "button", name: "Resume" } },
        { say: "Now change something in the code and press **Reload the design** to see what it does.", at: { role: "button", name: "Reload the design" }, shot: true },
      ],
      trouble: [LOST, { q: "Can I get a ready-made bench back after changing it?", a: "Yes. Pick it again in **Start from**." }],
    },
    {
      id: "add-a-part", title: "Add a part and wire it up", page: "/lab/bench", who: "visitor", words: "buzzer wire connect pin port component drag sound",
      steps: [
        start("Knob synthesizer", "speaker", "Pick **Knob synthesizer** in **Start from**. It makes a note, and the knob changes how high it is."),
        { say: "The parts are under the bench. Drag one onto the table, or click it. Add a **Buzzer**.", at: { role: "button", name: "+ Buzzer" }, do: "click", see: { text: "Buzzer: buzz isn't wired" } },
        { say: "Every part is listed under **Wiring**, with a box for each of its pins. Wire the buzzer's `buzz` to `audio[7]`, the top bit of the sound.", at: { role: "combobox", name: "buzz" }, do: { choose: "audio[7]" }, see: { text: "Every wire makes sense." }, shot: "after" },
        RUN,
        { say: "Sound is off until you ask for it. Press **Turn sound on**.", at: { role: "button", name: "Turn sound on" }, do: "click", see: { role: "button", name: "Sound on (click to mute)" }, shot: "after" },
        { say: "Turn the knob to change the note.", at: { role: "slider", name: "Knob" }, do: { fill: "200" }, see: { text: "200", exact: true } },
      ],
      trouble: [
        { q: "Can a part wire itself?", a: "Yes, if your design has a port with the name it looks for. With a port called `buzz`, a new buzzer connects to it by itself. The lights, buttons and switches on the board work this way too, with `led`, `btn` and `sw`." },
        { q: "It won't let me add another part.", a: "A bench holds 12 parts, and only one screen and one robot. Press **remove** beside a part you don't need." },
        { q: "I can't find my port in the list.", a: "The list only has ports that fit. A part that listens needs an `output` of your design, and a part that sends, such as the knob, needs an `input`." },
      ],
    },
    {
      id: "fix-a-wire", title: "Find out what's wrong with a wire", page: "/lab/bench", who: "visitor", words: "error wiring problem port bits mismatch not working debug",
      steps: [
        { say: "**Wiring** checks every wire as you work, before you run anything. When there's nothing to say, you see this line.", at: { text: "Every wire makes sense." } },
        { say: "Make a mistake on purpose. Wire the screen's `hs` pin, which has 1 bit, to `vga_rgb`, which has 6.", at: { role: "combobox", name: "hs" }, do: { choose: "vga_rgb [5:0]" }, see: { text: "hs has 1 bit and vga_rgb has 6" }, shot: "after" },
        { say: "The message names the part, the pin and the problem. Put it right again.", at: { role: "combobox", name: "hs" }, do: { choose: "vga_hs" }, see: { text: "Every wire makes sense." } },
        { say: "It reads your code too. In `bench.v`, change the port `knob` in the first line of the module to `dial`.", at: { text: "bench.v" }, do: { edit: ["input [7:0] knob,", "input [7:0] dial,"] }, see: { text: "your design has no port called knob" }, shot: "after" },
        { say: "Red lines with a cross are wires that can't work. Grey lines are only things to know. Change the name back, and both go.", at: { text: "bench.v" }, do: { edit: ["input [7:0] dial,", "input [7:0] knob,"] }, see: { text: "Every wire makes sense." } },
      ],
      trouble: [{ q: "The wires are right, but it doesn't work.", a: "Then the fault is in the code, or in the clock. A screen needs the clock that says **the screen** in the **Clock** list. To see what each wire really does, use the logic analyser." }],
    },
    {
      id: "logic-analyser", title: "Look at signals with the logic analyser", page: "/lab/bench", who: "visitor", words: "waveform probe trigger capture oscilloscope record debug measure analyzer",
      why: "A logic analyser records what wires do over time. It's how engineers find faults in real hardware.",
      steps: [
        start("Remote-control robot", "robot", "Pick **Remote-control robot** in **Start from**."),
        RUN,
        { say: "Get the logic analyser out.", at: { role: "button", name: "Get it out" }, do: "click", see: { role: "button", name: "Capture the latest" } },
        { say: "Coloured clips show which wires are being recorded. You can add more, 8 at most, with **clip a probe on**.", at: { role: "button", name: "Take the probe off motor_l" }, shot: true },
        { say: "Say which moment you want. In **Stop when**, pick `motor_l`, the left wheel. Beside it, leave **goes up**.", at: { role: "combobox", name: "Stop when" }, do: { choose: "motor_l" }, see: { role: "button", name: "Waiting for it" }, shot: "after" },
        { say: "Now make it happen: turn on **SW3**. The recording appears at the bottom of the page.", at: { role: "button", name: "SW3 off" }, do: "click", see: { text: "3 signals" }, shot: "after" },
        { say: "Marker A is at the moment you waited for. Scroll in the chart to zoom, and press **Wait for the next one** to record again.", at: { role: "button", name: "Wait for the next one" } },
      ],
      trouble: [
        { q: "It keeps waiting.", a: "What you chose hasn't happened. Check that the bench is running, or choose **I say so** and press **Capture the latest** to see what the wires are doing now." },
        { q: "The bench is slower with the analyser out.", a: "Recording takes work. Press **Put it away** when you've finished." },
      ],
    },
    {
      id: "open-the-chip", title: "Open the chip and see your gates", page: "/lab/bench", who: "visitor", words: "inside fpga cells lut place route nextpnr critical path timing",
      why: "Your Verilog becomes small logic cells at real places on a chip. Here you can watch them work.",
      steps: [
        start("Smile on 16 wires", "matrix", "Pick **Smile on 16 wires** in **Start from**. It's a small design, so it's easy to look round."),
        RUN,
        { say: "Press **Open the chip**. The tools that place your design download the first time, about 10 MB, so it can take up to a minute.", at: { role: "button", name: "Open the chip" }, do: "click", see: { role: "button", name: "Close the chip" }, shot: "after" },
        { say: "Bright cells hold a 1. Drag to move and scroll to zoom, or click a cell or a wire. To go straight to one signal, pick it in **Find a signal**.", at: { role: "combobox", name: "Find a signal" }, do: { choose: "row[0]" }, see: { text: "A flip-flop. At each clock edge it takes" }, shot: "after" },
        { say: "**Go to line** shows the Verilog that this cell came from.", at: { role: "button", name: "Go to line" }, do: "click" },
        { say: "**Slowest path** lights up the longest way between two flip-flops. It decides how fast the clock can be.", at: { role: "button", name: "Slowest path" }, do: "click", see: { text: "The longest way from one flip-flop to the next" }, shot: "after" },
        { say: "Close it to go back to the bench. Lessons have the same button once your design is running.", at: { role: "button", name: "Close the chip" }, do: "click", see: { role: "button", name: "Open the chip" } },
      ],
      trouble: [
        { q: "There's no **Open the chip** button.", a: "It shows once the design is running. If you've changed the code since, press **Reload the design** first." },
        { q: "It says the chip has nothing to work out.", a: "Every output of your design is a fixed 0 or 1, so no logic is needed. Use an input or a register, and cells appear." },
      ],
    },
    {
      id: "save-and-share", title: "Save a bench and share it", page: "/lab/bench", who: "learner", words: "link send friend publish keep project copy history",
      steps: [
        { say: "Give your bench a name.", at: { role: "textbox", name: "Name of this bench" }, do: { fill: "My first bench" } },
        { say: "Press **Save or share**.", at: { role: "button", name: "Save or share" }, do: "click", see: { role: "button", name: "Save as new" } },
        { say: "Press **Save as new**. It's kept in your account, so you can open it on any computer.", at: { role: "button", name: "Save as new" }, do: "click", see: { text: "Saved as My first bench." }, shot: "after" },
        { say: "Press **Share link**. The link is copied for you, and is also in the box.", at: { role: "button", name: "Share link" }, do: "click", see: { role: "textbox", name: "Share link" }, shot: "after" },
        { say: "Anyone with the link can run your bench, even without an account. They can keep a copy, but can't change yours." },
        { say: "After more changes, press **Save**. **History** has the earlier versions.", at: { role: "button", name: "History" }, do: "click", see: { role: "button", name: "Hide history" } },
      ],
      trouble: [
        { q: "I changed the bench after sharing it.", a: "The link shows it as it was. Press **Share link** again and the same link gets the new version." },
        { q: "I closed the page without saving.", a: "Open the Bench again in the same browser. It keeps the last one you worked on." },
        { q: "It says a parent or guardian needs to approve.", a: "If you're under 18, a parent or guardian has to agree to your account before you can share." },
      ],
    },
    {
      id: "build-for-a-board", title: "Build a lesson for a real board", page: "/lab/light-an-led", who: "visitor", words: "bitstream icestick tang nano ulx3s hardware bin fs download fpga",
      why: "A bitstream is the file that tells an FPGA what to be. You can make one here, with nothing to install.",
      steps: [
        { say: "Do the lesson first, so that your design works. This is the first one, but every lesson has the same box.", at: { role: "heading", name: "Put it on a real board" } },
        { say: "Pick the board you have.", at: { role: "combobox", name: "Board" }, do: { choose: "Lattice iCEstick (iCE40-HX1K)" }, see: { text: "The clock is set to the board's 12 MHz" }, shot: true },
        { say: "Press **Build for this board**. The tools for your board download the first time, so it can take a minute or two.", at: { role: "button", name: "Build for this board" }, do: "click", see: { role: "button", name: "Open the flasher" }, shot: "after" },
        { say: "**Open the flasher** opens a new tab with the file already in it. That's where you put it on the board.", at: { role: "button", name: "Open the flasher" }, do: "click", untested: "It opens another tab. The task about programming a board starts there." },
        { say: "Or keep the file, for another tool.", at: { role: "button", name: "Download light-an-led-icestick.bin" } },
      ],
      trouble: [
        { q: "My board isn't in the list.", a: "It has the boards whose files can be made in a browser. The others can't be built from a lesson." },
        { q: "There's no button to open the flasher.", a: "The UPduino, pico-ice, Cynthion, iCE40HX8K-EVB and TinyFPGA BX are programmed with their makers' own tools. Download the file, then run the command shown under the button." },
        { q: "My board doesn't have a part that the lesson uses.", a: "A line under the button says so. Those ports go to the board's header pins, where you can wire the part yourself." },
      ],
    },
    {
      id: "program-a-board", title: "Put a design on a real FPGA board over USB", page: "/flash", who: "visitor", words: "flash program usb hardware driver zadig bitstream serial tang nano icestick upload",
      steps: [
        { say: "Use Chrome or Edge on a computer. Plug the board in, then pick it here.", at: { role: "combobox", name: "Board" }, do: { choose: "Sipeed Tang Nano 9K (Gowin GW1NR-9)" }, see: { role: "radio", name: "Until power-off" }, shot: true },
        { say: "If you came from a lesson or from the Sandbox, your file is here already. If not, choose the bitstream file you built.", at: { text: "Bitstream (.fs)" } },
        { say: "Some boards give you a choice. **Until power-off** is quick, and good for trying things. **Keep it** stays on the board when you unplug it.", at: { role: "radio", name: "Keep it" }, do: "click" },
        { say: "**Set up this computer** says what yours needs. Windows needs a small driver once, and Linux one setting. A Mac or a Chromebook needs nothing.", at: { role: "heading", name: "Set up this computer" }, shot: true },
        { say: "Press **Connect the board and program it**, and pick your board in the box the browser opens. It says **Done** when your design is running.", at: { role: "button", name: "Connect the board and program it" }, do: "click", untested: "It needs a real board, and the browser asks which one." },
        { say: "If your design sends text on `tx`, read it with the **Serial monitor** further down. Set the same speed as in your design, then connect.", at: { role: "button", name: "Connect a serial port" }, do: "click", untested: "It needs a real board, and the browser asks which port." },
      ],
      trouble: [
        { q: "The box the browser opens is empty.", a: "The browser can't see the board. Try another USB cable, because some only charge. An OrangeCrab has to be plugged in while you hold its button." },
        { q: "It can't open the board's programming interface.", a: "On Windows, the driver is missing. Follow **Set up this computer**, then try again." },
        { q: "It stops part of the way.", a: "Close anything else that uses the board, such as the maker's own program or another tab. The red message repeats the last thing the tool said, which often tells you why." },
        { q: "Can I use Firefox or Safari?", a: "They can't use USB from a web page. The page shows a command that does the same thing from a terminal." },
      ],
    },
  ],
};
export default chapter;
