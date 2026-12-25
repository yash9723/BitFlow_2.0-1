import type { Chapter } from "@/lib/guide/types";
import { CLI_FILE } from "@/lib/site";

const COUNTER = `module counter(input clk, input rst, output reg [3:0] q);
  always @(posedge clk)
    if (rst) q <= 0;
    else     q <= q + 1;
endmodule
`;
const COUNTER_TB = `module tb;
  reg clk = 0, rst = 1;
  wire [3:0] q;
  counter dut(.clk(clk), .rst(rst), .q(q));
  always #5 clk = ~clk;
  initial begin
    $dumpfile("wave.vcd");
    $dumpvars(0, tb);
    #12 rst = 0;
    #50 $display("q is %0d", q);
    $finish;
  end
endmodule
`;
const CLAIM = `module counter(input clk, input rst, output reg [3:0] q);
  always @(posedge clk)
    if (rst) q <= 0;
    else     q <= q + 1;

\`ifdef FORMAL
  always @(posedge clk)
    if (!rst) assert (q != 5);
\`endif
endmodule
`;

const chapter: Chapter = {
  slug: "cli",
  title: "The command line",
  part: "For developers",
  about: "Solve problems and simulate your own files from a terminal, with the same simulator, tests and XP as on the website.",
  tasks: [
    {
      id: "install", title: "Install the bitflow command", page: "/tokens", who: "visitor", words: "cli terminal npm node download setup shell command line tool npx",
      steps: [
        { say: "You need Node.js 18 or newer. This shows the version you have.", run: "node --version" },
        { say: "Install the command. It's one small package and needs no others.", run: `npm install -g ${CLI_FILE}` },
        { say: "Check that it works. This lists everything it can do.", run: "bitflow --help", prints: "…\n  bitflow login …\n  bitflow check …\n…" },
      ],
      trouble: [
        { q: "npm says permission denied, or EACCES.", a: `On Linux and macOS, npm's folder can belong to the administrator. You don't have to install anything: write \`npx -y ${CLI_FILE}\` wherever this guide says \`bitflow\`.` },
        { q: "How do I update it?", a: "Run the install command on this page again. It's always the newest version." },
      ],
    },
    {
      id: "make-a-token", title: "Make an access token", page: "/tokens", who: "learner", words: "api key personal access token scopes permission secret create",
      why: "A token lets a program act as you without knowing your password. You choose what it may do.",
      steps: [
        { say: "Give it a name you'll recognise later, such as the computer it's for.", at: { role: "textbox", name: "Token name" }, do: { fill: "my laptop" } },
        { say: "Tick what it may do. For this chapter and for the editor extensions, tick **Read your problems**, **Run simulations**, **Submit answers** and **Run formal checks**.", at: { role: "checkbox", name: "Run simulations" }, do: "click", shot: true, wide: 1000 },
        { say: "Press **Make a token**.", at: { role: "button", name: "Make a token" }, do: "click", see: { role: "textbox", name: "Your new token" } },
        { say: "Copy it now, because it's never shown again. Treat it like a password: don't put it in your code or in a chat.", at: { role: "textbox", name: "Your new token" } },
      ],
      trouble: [
        { q: "I lost the token.", a: "Make a new one and revoke the old one. Nobody can look it up for you, and neither can we." },
        { q: "A command says you aren't signed in, but I am.", a: "The token may not be allowed to do that. What it may do can't be changed afterwards, so make a new one with the right boxes ticked." },
      ],
    },
    {
      id: "sign-in", title: "Sign in from the terminal", page: "/tokens", who: "learner", words: "login logout token paste credentials BITFLOW_TOKEN",
      steps: [
        { say: "Run this, paste your token and press Enter. It's saved in your own settings folder, so you do this once on each computer.", run: "bitflow login", prints: "Saved to …" },
        { say: "Check that it works: this shows your streak, today's daily challenge and how many flashcards are due.", run: "bitflow today", prints: "Streak: …\nDaily: …\nFlashcards due: …" },
      ],
      trouble: [
        { q: "I'm on a server or in a script, where I can't paste.", a: "Put the token in an environment variable called `BITFLOW_TOKEN`. It's used before the saved one." },
        { q: "How do I sign out?", a: "`bitflow logout` deletes the saved token from this computer. To make it useless everywhere, revoke it on the tokens page." },
      ],
    },
    {
      id: "solve", title: "Solve a problem in your own editor", page: "/problems", who: "learner", server: true, words: "practice open submit hidden tests offline vim emacs folder",
      why: "A Submit from here counts exactly like one on the website: XP, streak and league.",
      steps: [
        { say: "List the problems. The first word on each line is the problem's short name.", run: "bitflow problems", prints: "…\nthe-first-wire  … The First Wire\n…" },
        { say: "Open one by its short name. You get a folder with `design.v` to write in, the tests you can see in `tb.v`, and the task in `README.md`.", run: "bitflow open the-first-wire\ncd the-first-wire", prints: "Opened The First Wire in …" },
        { say: "Write your answer in `design.v`, in any editor.", file: ["design.v"] },
        { say: "Try it with the tests you can see. Inside the folder, the command knows which files to use.", run: "bitflow sim", prints: "=== First Wire Test ===\n…\nFinished; waveform in wave.vcd." },
        { say: "Submit it. It's tried with hidden tests as well.", run: "bitflow submit", prints: "Accepted (…)…" },
      ],
      trouble: [
        { q: "It says it's not overwriting my `design.v`.", a: "You've opened that problem in this folder before. Carry on there, or run the command in another folder." },
        { q: "Can I do contests or mock interviews here?", a: "Not from a terminal. Those are timed on the website." },
      ],
    },
    {
      id: "own-files", title: "Simulate files of your own", page: "/sandbox", who: "learner", server: true, words: "simulate verilog testbench waveform vcd wave terminal iverilog",
      steps: [
        { say: "Make a design. This one counts clock ticks.", file: ["counter.v", COUNTER] },
        { say: "Make a testbench for it. `$dumpfile` and `$dumpvars` record the signals.", file: ["counter_tb.v", COUNTER_TB] },
        { say: "Run them.", run: "bitflow sim counter.v --tb counter_tb.v", prints: "q is 5\n…\nFinished; waveform in wave.vcd." },
        { say: "Look at the signals without leaving the terminal. The arrow keys move along, **+** and **-** zoom, and **q** closes it.", run: "bitflow wave wave.vcd", prints: "q     │x   │0        │1        │2        │3        │4        │5\nclk   ▁▁▁▁▁▔▔▔▔▔▁▁▁▁▁▔▔▔▔▔▁▁▁▁▁▔▔▔▔▔▁▁▁▁▁▔▔▔▔▔▁▁▁▁▁▔▔▔▔▔▁▁▁▁▁▔▔▔▔▔▁…\nrst   ▔▔▔▔▔▔▔▔▔▔▔▔▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁▁…" },
      ],
      trouble: [
        { q: "It says it didn't finish.", a: "The lines above say why: usually a compile error with its file and line, or a testbench that never reaches `$finish`." },
      ],
    },
    {
      id: "formal", title: "Prove something about your design", page: "/sandbox", who: "learner", server: true, words: "formal assert sva bounded model check proof counterexample bmc cover",
      why: "A test tries the cases you thought of. A formal check tries every case, up to a number of clock ticks.",
      steps: [
        { say: "Write what must always be true as an `assert`. This one says the counter never reaches 5, which is wrong.", file: ["counter.v", CLAIM] },
        { say: "Check it for 20 clock ticks. It finds the case that breaks your claim.", run: "bitflow formal counter.v --depth 20", prints: "Formal (bmc, depth 20): failed\n…\nCounterexample trace in counterexample.vcd …", exit: 1 },
        { say: "Look at that case, tick by tick. A formal check also tries every value the counter could start with, so this one starts at 5 already.", run: "bitflow wave counterexample.vcd", prints: "clk       ▔▔▔▔▔▁▁▁▁▁▔▔▔▔▔▁▁▁▁▁▔…\nq         │5        │6…" },
        { say: "`--mode prove` tries to show that a claim holds forever, not only for some ticks. `--mode cover` finds a way to reach something." },
      ],
    },
    {
      id: "scripts", title: "Use it in a script", page: "/tokens", who: "learner", server: true, words: "json exit code automate pipe jq machine readable",
      steps: [
        { say: "Add `--json` to `problems`, `sim`, `submit`, `formal` or `today`, and the answer is for a program to read.", run: "bitflow today --json", prints: '{"daily":{…"streak":…' },
        { say: "Every command ends with a number: 0 when it passed, 1 when it failed, and 2 when it couldn't run. An unknown command, for example, ends with 2.", run: "bitflow nonsense", exit: 2 },
      ],
    },
  ],
};
export default chapter;
