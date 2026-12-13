// tests/fake-bitflow.mjs: stands in for the `bitflow` CLI in the Neovim self-check (tests/run.lua), with canned
// --json answers shaped like cli/bitflow.mjs's, so the plugin is tested without a site, backend or token.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const [cmd, ...args] = process.argv.slice(2);
const say = (o) => console.log(JSON.stringify(o));
const VCD = "$timescale 1ns $end\n$scope module tb $end\n$var reg 1 ! clk $end\n$upscope $end\n$enddefinitions $end\n#0\n0!\n#5\n1!\n#10\n";

if (cmd === "problems") say([{ slug: "the-first-wire", title: "The First Wire", difficulty: "Easy", category: "Basics", problemType: "design" }]);
else if (cmd === "open") {
  const dir = resolve(args[0]);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, ".bitflow-problem"), `${args[0]}\ndesign\n`);
  writeFileSync(join(dir, "design.v"), "module the_first_wire(input in, output out);\nendmodule\n");
  writeFileSync(join(dir, "tb.v"), "module tb; endmodule\n");
  console.error(`Opened ${args[0]}.`);
} else if (cmd === "sim") {
  writeFileSync(resolve("wave.vcd"), VCD);
  say({ success: false, status: "compile_error", stderr: "", waveFile: resolve("wave.vcd"),
        stdout: "design.v:3: syntax error\n%Warning-WIDTHTRUNC: tb.v:5:3: Operator ASSIGN expects 1 bits\n" });
} else if (cmd === "submit") say({ accepted: false, passed: 1, total: 2, xpEarned: 0,
  verdicts: [{ description: "in=0", passed: true }, { description: "in=1", passed: false, error: "out stayed 0" }] });
else if (cmd === "formal") { writeFileSync(resolve("counterexample.vcd"), VCD); say({ status: "failed", mode: args[2], waveFile: resolve("counterexample.vcd") }); }
else if (cmd === "today") say({ daily: { streak: 3, freezes: 0, claimedToday: false, bonusXp: 50, problem: { slug: "x", title: "Round-Robin Arbiter" } },
  dueCards: 2, league: { tierName: "Silicon", rank: 1, of: 5, xp: 9 } });
else if (cmd === "wave") { console.log("wave: " + args[0]); setTimeout(() => {}, 1500); }   // stays open like the viewer
else { console.error(`bitflow: unknown ${cmd}`); process.exit(2); }
