import type { Chapter } from "@/lib/guide/types";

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
    #12 rst = 0;
    #50;
    if (q === 5) $display("ALL TESTS PASSED");
    else         $display("FAIL: q is %0d, not 5", q);
    $finish;
  end
endmodule
`;
const MANIFEST = `{
  "sources": ["counter.v"],
  "tests": [{ "name": "counts", "testbench": "counter_tb.v" }],
  "checks": { "sta": { "clockPeriodNs": 10, "clock": "clk" } }
}
`;
const WORKFLOW = `name: BitFlow
on: [push, pull_request]
permissions:
  contents: read
  pull-requests: write
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: yash9723/bitflow-check@v1
        with:
          token: \${{ secrets.BITFLOW_TOKEN }}
`;
const PROJECT = [
  { say: "For a small example, make a design.", file: ["counter.v", COUNTER] as [string, string] },
  { say: "Make a testbench that prints `ALL TESTS PASSED` when all is well, and `FAIL` when something is wrong. That's how BitFlow tells.", file: ["counter_tb.v", COUNTER_TB] as [string, string] },
  { say: "List both in a file called `bitflow.json`. `sta` checks the timing, here for a clock of 10 nanoseconds.", file: ["bitflow.json", MANIFEST] as [string, string] },
];

const chapter: Chapter = {
  slug: "checks",
  title: "Checks for your repository",
  about: "Have BitFlow test, lint, synthesise and time your hardware project, from your terminal or on every push to GitHub.",
  tasks: [
    {
      id: "run-checks", title: "Check a whole project", page: "/tokens", who: "learner", server: true, words: "ci lint verilator testbench cdc synthesis timing sta sky130 bitflow.json manifest regression",
      why: "One command runs the linter and every testbench, looks for signals that cross between clocks, turns the design into gates and measures its speed.",
      steps: [
        ...PROJECT,
        { say: "Run the checks. Your token needs **Run check runs** ticked.", run: "bitflow check", prints: "✓ Lint (Verilator): Clean.\n✓ Testbenches: All 1 passed.\n✓ Clock-domain crossings: …\n✓ Synthesis: … gates, 4 flip-flop bits, …\n✓ Sky130 timing and area: … Fmax … MHz.\n…\nPASS  …/checks/…" },
        { say: "The last line is the address of the full report. Only you can open it." },
      ],
      trouble: [
        { q: "How do I leave a check out?", a: 'Set it to false in `bitflow.json`: `"checks": { "cdc": false }`. `lint`, `cdc` and `synth` always run otherwise. `sta` and `equivalence` run only when you give them.' },
        { q: "How big can a project be?", a: "50 design files and 20 tests, 512 KB for one file and 2 MB in all. You can run the checks 30 times an hour." },
        { q: "Can I compare my design with an older version of it?", a: 'Yes: add `"equivalence": { "reference": "ref/counter.v" }` under `checks`. It looks for an input that makes the two behave differently.' },
      ],
    },
    {
      id: "read-a-run", title: "Read a report", page: "/tokens", who: "learner", setup: true, words: "check run result failed findings errors",
      steps: [
        { say: "Your latest runs are at the bottom of this page, newest first. Press the one you want to read.", at: { role: "link", name: "Check run" }, do: "click", see: { role: "region", name: "Testbenches" } },
        { say: "Each check has a box of its own. Below the tests is what went wrong, with the file and the line.", at: { role: "region", name: "Testbenches" }, shot: true },
        { say: "**Synthesis** says how big the design is: its gates, its flip-flops, and the longest chain of gates between two of them.", at: { role: "region", name: "Synthesis" } },
      ],
      trouble: [{ q: "Can I show a report to someone?", a: "Its page is only for you. `bitflow check --summary report.md` writes the same report to a file that you can send." }],
    },
    {
      id: "compare", title: "See what a change did", page: "/tokens", who: "learner", server: true, words: "baseline label compare regression area gates fmax difference report markdown junit",
      why: "Did the last edit make the design bigger or slower? Give a run a name, and compare the next one with it.",
      steps: [
        ...PROJECT,
        { say: "Run the checks and give the run a name with `--label`.", run: "bitflow check --label counter@before", prints: "PASS  …" },
        { say: "Change the design. This counter starts again after 9.", file: ["counter.v", COUNTER.replace("q <= q + 1;", "q <= q == 9 ? 0 : q + 1;")] },
        { say: "Run them again, compare with the first run, and write a report.", run: "bitflow check --label counter@after --baseline counter@before --summary report.md", prints: "PASS  …" },
        { say: "Open `report.md`. It has a table with the gates, area and speed before and after, and the change in percent." },
      ],
      trouble: [{ q: "My other tools want a test report.", a: "`--junit results.xml` writes one in the JUnit format, which most of them can read." }],
    },
    {
      id: "github", title: "Run the checks on every push to GitHub", page: "/tokens", who: "learner", words: "github action workflow pull request ci continuous integration secret annotations comment",
      why: "What's wrong shows up on the changed lines, and each pull request gets one comment with the change in tests, gates, area and speed.",
      steps: [
        { say: "Make a token with only **Run check runs** ticked, as in **Make an access token**. Then it can't do anything else, even if it leaks." },
        { say: "On GitHub, open your repository's **Settings**, then **Secrets and variables** and **Actions**. Press **New repository secret**, call it `BITFLOW_TOKEN` and paste the token." },
        { say: "Put your `bitflow.json` at the top of the repository, as in **Check a whole project**." },
        { say: "Add this file.", file: [".github/workflows/bitflow.yml", WORKFLOW] },
        { say: "Commit and push. The run appears under **Actions**, and on the pull request." },
      ],
      trouble: [
        { q: "The pull request has no comparison.", a: "It compares with the branch you're merging into, so that branch has to be checked once first. Push something to it." },
        { q: "There's no comment.", a: "The comment needs `pull-requests: write`, as in the file above. The other results work without it." },
        { q: "A pull request from a fork fails.", a: "GitHub doesn't give your secrets to forks, which protects your token. Check those yourself with `bitflow check`." },
      ],
    },
    {
      id: "badge", title: "Show a badge in your README", page: "/settings/privacy", who: "learner", words: "badge shield readme status passing",
      steps: [
        { say: "Your profile has to be public, or the badge only says unknown. Turn on **Public profile**.", at: { role: "switch", name: "Public profile" }, do: "click", see: { text: "Your profile link" } },
        { say: "Put this in your README, with your BitFlow username and your repository's name. It shows the latest run of that branch.", code: "![BitFlow](https://bitflowvlsi.com/api/badge?user=your-username&label=github:owner/repo@main)" },
      ],
    },
    {
      id: "revoke-a-token", title: "Turn a token off", page: "/tokens", who: "learner", setup: true, words: "revoke delete remove leaked stolen token security",
      steps: [
        { say: "Each token shows when it was last used, so you can tell which ones you still need. Press **Revoke** beside the one to turn off.", at: { role: "button", name: "Revoke" }, do: "click", browser: { asks: "stops working at once" }, see: { text: "revoked", exact: true }, shot: "after", wide: 1000 },
      ],
      trouble: [{ q: "Can I turn it on again?", a: "No. Make a new one, and put it wherever the old one was." }],
    },
  ],
};
export default chapter;
