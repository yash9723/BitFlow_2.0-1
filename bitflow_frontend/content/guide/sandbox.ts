import type { Chapter } from "@/lib/guide/types";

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
  ],
};
export default chapter;
