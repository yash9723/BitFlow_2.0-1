// test/run.mjs: the extension in a real VS Code against a stub BitFlow, so it needs no site, backend or account.
// Opens a problem, simulates (squiggle + waveform), submits, and reads today. `npm test`; on Linux CI, under xvfb-run.
// VSCODE_PATH runs an installed VS Code instead of downloading one; its user data and extensions stay untouched.
import { createServer } from "node:http";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runTests } from "@vscode/test-electron";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const TOKEN = "bf_" + "t".repeat(43);
const VCD = "$timescale 1ns $end\n$scope module tb $end\n$var reg 1 ! in $end\n$var wire 1 \" out $end\n$upscope $end\n$enddefinitions $end\n#0\n0!\n0\"\n#10\n1!\n1\"\n#20\n";
const log = [];
const json = (res, status, body) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };

const server = createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c)).on("end", () => {
    log.push(`${req.method} ${req.url}`);
    const authed = req.headers.authorization === `Bearer ${TOKEN}`;
    if (req.url === "/__log") return json(res, 200, log);
    if (req.url === "/api/problems") return json(res, 200, { problems: [{ slug: "the-first-wire", title: "The First Wire", difficulty: "Easy", category: "Basics", problemType: "design" }] });
    if (req.url === "/api/problems/the-first-wire") return json(res, 200, { problem: {
      slug: "the-first-wire", title: "The First Wire", problemType: "design", statement: "Connect `in` to `out`.",
      starterCode: "module the_first_wire(input in, output out);\n  // assign out = ...;\n  assign out = ;\nendmodule\n",
      publicTestbench: "module tb; reg in; wire out; the_first_wire dut(.in(in), .out(out)); endmodule\n",
    } });
    if (!authed) return json(res, 401, { error: "Sign in." });
    if (req.url === "/api/simulate") return json(res, 200, {
      success: false, status: "compile_error", stdout: "design.v:3: syntax error\ndesign.v:3: error: Invalid module item.\n", stderr: "",
      waveform: { available: true, vcd_base64: Buffer.from(VCD).toString("base64") },
    });
    if (req.url === "/api/problems/the-first-wire/submit") {
      const sent = JSON.parse(body);
      return json(res, 200, { submission: { accepted: sent.designCode.includes("assign out = in"), passed: 1, total: 1, xpEarned: 10, verdicts: [{ description: "in to out", passed: true }] } });
    }
    if (req.url === "/api/daily") return json(res, 200, { streak: 4, freezes: 1, claimedToday: false, bonusXp: 50, problem: { slug: "the-first-wire", title: "The First Wire" } });
    if (req.url === "/api/review?count=1") return json(res, 200, { dueCount: 3, seen: 5, total: 40 });
    if (req.url === "/api/leagues") return json(res, 200, { playing: true, tierName: "Silicon", endsAt: "", rows: [{ rank: 2, you: true, xp: 120 }, { rank: 1, you: false, xp: 300 }] });
    json(res, 404, { error: "not found" });
  });
}).listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const url = `http://127.0.0.1:${server.address().port}`;

const ws = mkdtempSync(join(tmpdir(), "bitflow-vscode-"));
mkdirSync(join(ws, ".vscode"));
writeFileSync(join(ws, ".vscode", "settings.json"), JSON.stringify({ "bitflow.url": url, "security.workspace.trust.enabled": false }));

let code = 0;
try {
  await runTests({
    extensionDevelopmentPath: root,
    extensionTestsPath: join(root, "test", "suite.cjs"),
    launchArgs: [ws, "--disable-extensions", "--skip-welcome", "--skip-release-notes"],
    extensionTestsEnv: { BITFLOW_TOKEN: TOKEN, BITFLOW_TEST_URL: url },
    ...(process.env.VSCODE_PATH ? { vscodeExecutablePath: process.env.VSCODE_PATH } : {}),
  });
} catch (e) {
  console.error(e);
  code = 1;
}
server.close();
process.exit(code);
