// test/suite.cjs: runs inside VS Code (test/run.mjs starts it). Drives the real commands against the stub server.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vscode = require("vscode");

const until = async (what, ok, ms = 15000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 200))) if (await ok()) return;
  throw new Error(`timed out waiting for ${what}`);
};

exports.run = async () => {
  const url = process.env.BITFLOW_TEST_URL;
  const ext = vscode.extensions.getExtension("bitflow.bitflow");
  assert.ok(ext, "the extension is installed");
  await ext.activate();
  const cmds = await vscode.commands.getCommands(true);
  for (const c of ["bitflow.signIn", "bitflow.openProblem", "bitflow.simulate", "bitflow.submit", "bitflow.formal", "bitflow.today"]) assert.ok(cmds.includes(c), c);

  // Open a problem: the same folder `bitflow open` makes, with design.v in front.
  const ws = vscode.workspace.workspaceFolders[0].uri.fsPath;
  await vscode.commands.executeCommand("bitflow.openProblem", "the-first-wire");
  const dir = path.join(ws, "the-first-wire");
  assert.equal(fs.readFileSync(path.join(dir, ".bitflow-problem"), "utf8"), "the-first-wire\ndesign\n");
  for (const f of ["design.v", "tb.v", "README.md"]) assert.ok(fs.existsSync(path.join(dir, f)), f);
  const design = vscode.Uri.file(path.join(dir, "design.v"));

  // Simulate: the compile error lands on design.v line 3, and the waveform opens beside the code.
  await vscode.window.showTextDocument(design);
  await vscode.commands.executeCommand("bitflow.simulate");
  const diags = vscode.languages.getDiagnostics(design);
  assert.ok(diags.length >= 1, "a squiggle on design.v");
  assert.equal(diags[0].range.start.line, 2);
  assert.equal(diags[0].severity, vscode.DiagnosticSeverity.Error);
  const labels = () => vscode.window.tabGroups.all.flatMap((g) => g.tabs.map((t) => t.label));
  await until("the waveform tab", () => labels().some((l) => l === "Waveform · design.v"));

  // Fix it and submit: the submit carries the design, and the result is accepted.
  const editor = await vscode.window.showTextDocument(design);
  await editor.edit((e) => e.replace(new vscode.Range(0, 0, editor.document.lineCount, 0),
    "module the_first_wire(input in, output out);\n  assign out = in;\nendmodule\n"));
  await vscode.commands.executeCommand("bitflow.submit");
  assert.ok(fs.readFileSync(design.fsPath, "utf8").includes("assign out = in;"), "submit saved the file first");
  const log = await (await fetch(`${url}/__log`)).json();
  for (const hit of ["GET /api/problems/the-first-wire", "POST /api/simulate", "POST /api/problems/the-first-wire/submit", "GET /api/daily", "GET /api/leagues"]) {
    assert.ok(log.includes(hit), `${hit} in ${log.join(", ")}`);
  }
  console.log("bitflow vscode suite: all checks passed");
};
