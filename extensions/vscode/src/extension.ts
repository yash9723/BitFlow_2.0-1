/**
 * extensions/vscode/src/extension.ts — BitFlow in VS Code (and Cursor, VSCodium and Windsurf through Open VSX).
 * Talks to the site through cli/api.mjs with a personal access token kept in the editor's secret storage, and draws
 * waveforms and squiggles with the website's own code (lib/waveform-svg.ts, lib/vcd-parser.ts, lib/diagnostics.ts).
 * A problem opens as the same folder `bitflow open` makes, so the CLI, the Neovim plugin and the editor share it.
 */
import * as vscode from "vscode";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { client } from "../../../cli/api.mjs";
import { parseVcd } from "../../../bitflow_frontend/lib/vcd-parser";
import { waveformSvg } from "../../../bitflow_frontend/lib/waveform-svg";
import { parseDiagnostics } from "../../../bitflow_frontend/lib/diagnostics";

const MARK = ".bitflow-problem";
const SECRET = "bitflow.token";
const TOKEN_RE = /^bf_[A-Za-z0-9_-]{43}$/;

type Problem = { slug: string; title: string; difficulty: string; category: string; problemType?: string };
interface Opened { slug: string; type: string; dir: string; design: string; tb: string }

/** The problem folder a file is in (made by Open a problem or `bitflow open`), looking up from the file. */
export function openedFor(file: string): Opened | null {
  for (let d = dirname(file); ; d = dirname(d)) {
    const mark = join(d, MARK);
    if (existsSync(mark)) {   // line 1 the slug, line 2 the problem type (design, testbench or formal)
      const [slug, type = "design"] = readFileSync(mark, "utf8").trim().split(/\r?\n/).map((l) => l.trim());
      return { slug, type, dir: d, design: join(d, "design.v"), tb: join(d, type === "formal" ? "harness.v" : "tb.v") };
    }
    if (dirname(d) === d) return null;
  }
}

/** A testbench next to a design outside a problem folder: tb.v, <name>_tb.v, tb_<name>.v, then any *_tb.v / tb_*.v. */
export function testbenchNextTo(design: string): string | null {
  const dir = dirname(design), name = basename(design).replace(/\.s?v$/, "");
  for (const f of ["tb.v", `${name}_tb.v`, `tb_${name}.v`, `${name}_tb.sv`]) if (existsSync(join(dir, f))) return join(dir, f);
  const any = readdirSync(dir).find((f) => /(^tb_.*|_tb)\.s?v$/.test(f) && join(dir, f) !== design);
  return any ? join(dir, any) : null;
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const read = (p: string) => readFileSync(p, "utf8");

class ProblemsView implements vscode.TreeDataProvider<Problem> {
  private changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  constructor(private load: () => Promise<Problem[]>) {}
  refresh() { this.changed.fire(); }
  getTreeItem(p: Problem): vscode.TreeItem {
    const item = new vscode.TreeItem(p.title);
    item.description = p.problemType && p.problemType !== "design" ? `${p.difficulty} · ${p.problemType}` : p.difficulty;
    item.tooltip = `${p.category} · ${p.slug}`;
    item.command = { command: "bitflow.openProblem", title: "Open", arguments: [p.slug] };
    return item;
  }
  async getChildren(): Promise<Problem[]> {
    try { return await this.load(); } catch (e) { void vscode.window.showErrorMessage(`BitFlow: ${message(e)}`); return []; }
  }
}

export function activate(ctx: vscode.ExtensionContext) {
  const out = vscode.window.createOutputChannel("BitFlow");
  const squiggles = vscode.languages.createDiagnosticCollection("bitflow");
  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 50);
  let wavePanel: vscode.WebviewPanel | undefined;
  let token: string | undefined;

  const origin = () => vscode.workspace.getConfiguration("bitflow").get<string>("url", "https://bitflowvlsi.com").replace(/\/+$/, "");
  const api = () => client({ origin: origin(), token, userAgent: `bitflow-vscode/${ctx.extension.packageJSON.version}` });
  const web = (path: string) => vscode.env.openExternal(vscode.Uri.parse(`${origin()}${path}`));
  const problems = new ProblemsView(() => api().problems());

  async function busy<T>(title: string, run: () => Promise<T>): Promise<T | undefined> {
    try {
      return await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `BitFlow: ${title}…` }, run);
    } catch (e) {
      void vscode.window.showErrorMessage(`BitFlow: ${message(e)}`);
    }
  }

  async function signedIn(): Promise<boolean> {
    if (!token && (await vscode.window.showWarningMessage("Sign in to BitFlow with a personal access token first.", "Sign in"))) {
      await vscode.commands.executeCommand("bitflow.signIn");
    }
    return !!token;
  }

  async function useToken(t: string | undefined) {
    token = t;
    await vscode.commands.executeCommand("setContext", "bitflow.signedIn", !!t);
    await refreshToday();
  }

  /** The status bar: the streak, with the day's challenge, flashcards and league in the tooltip. */
  async function refreshToday() {
    if (!token) {
      Object.assign(status, { text: "$(circuit-board) BitFlow", tooltip: "Sign in to BitFlow", command: "bitflow.signIn" });
      return status.show();
    }
    try {
      const t = await api().today();
      const tip = new vscode.MarkdownString(undefined, true);
      tip.appendMarkdown(`**Streak:** ${t.daily.streak} day${t.daily.streak === 1 ? "" : "s"}${t.daily.freezes ? ` (${t.daily.freezes} freezes)` : ""}  \n`);
      if (t.daily.problem) tip.appendMarkdown(`**Daily:** ${t.daily.problem.title}${t.daily.claimedToday ? " (done)" : ` (+${t.daily.bonusXp} XP)`}  \n`);
      if (t.dueCards != null) tip.appendMarkdown(`**Flashcards due:** ${t.dueCards}  \n`);
      if (t.league) tip.appendMarkdown(`**League:** ${t.league.tierName}, #${t.league.rank} of ${t.league.of}`);
      Object.assign(status, { text: `$(flame) ${t.daily.streak}${t.daily.claimedToday ? "" : " $(circle-large-outline)"}`, tooltip: tip, command: "bitflow.today" });
    } catch (e) {
      Object.assign(status, { text: "$(warning) BitFlow", tooltip: `BitFlow: ${message(e)}`, command: "bitflow.signIn" });
    }
    status.show();
  }

  function showSquiggles(log: string, design: string, tb: string) {
    squiggles.clear();
    const byFile = parseDiagnostics(log).files;
    for (const [name, list] of Object.entries(byFile)) {
      const file = name === "design.v" ? design : name === "tb.v" ? tb : join(dirname(design), name);
      if (!list.length || !existsSync(file)) continue;
      squiggles.set(vscode.Uri.file(file), list.map((d) => new vscode.Diagnostic(
        new vscode.Range(d.line - 1, Math.max(0, (d.column ?? 1) - 1), d.line - 1, Number.MAX_SAFE_INTEGER),
        d.message, d.severity === "error" ? vscode.DiagnosticSeverity.Error : vscode.DiagnosticSeverity.Warning,
      )));
    }
  }

  /** The website's waveform renderer, as an SVG in a webview that runs no scripts. */
  function showWave(vcdText: string, title: string) {
    const kind = vscode.window.activeColorTheme.kind;
    const light = kind === vscode.ColorThemeKind.Light || kind === vscode.ColorThemeKind.HighContrastLight;
    const { svg, shown, total } = waveformSvg(parseVcd(vcdText), {}, { width: 1400, theme: light ? "light" : "dark", maxSignals: 64 });
    if (!wavePanel) {
      wavePanel = vscode.window.createWebviewPanel("bitflow.wave", title, { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true }, { enableScripts: false });
      wavePanel.onDidDispose(() => (wavePanel = undefined));
    }
    wavePanel.title = title;
    wavePanel.webview.html = `<!DOCTYPE html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';">
<style>body{margin:0;padding:12px;background:var(--vscode-editor-background);color:var(--vscode-foreground);font:12px var(--vscode-font-family)}svg{width:100%;height:auto;display:block}p{opacity:.7}</style>
</head><body>${svg}${shown < total ? `<p>Showing ${shown} of ${total} signals.</p>` : ""}</body></html>`;
    wavePanel.reveal(vscode.ViewColumn.Beside, true);
  }

  async function openProblem(slug?: string) {
    if (!slug) {
      const list = await busy("Loading problems", () => api().problems());
      const pick = list && await vscode.window.showQuickPick(
        list.map((p: Problem) => ({ label: p.title, description: p.difficulty, detail: p.slug, slug: p.slug })),
        { placeHolder: "Which problem?", matchOnDescription: true, matchOnDetail: true });
      if (!pick) return;
      slug = pick.slug;
    }
    let root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (!root) {
      const picked = await vscode.window.showOpenDialog({ canSelectFolders: true, canSelectFiles: false, openLabel: "Keep BitFlow problems here" });
      if (!picked) return;
      root = picked[0].fsPath;
    }
    const dir = join(root, slug!);
    if (!existsSync(join(dir, MARK))) {
      const p = await busy("Opening the problem", () => api().problem(slug!));
      if (!p) return;
      const type = p.problemType ?? "design";
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, MARK), `${slug}\n${type}\n`);
      if (!existsSync(join(dir, "design.v"))) writeFileSync(join(dir, "design.v"), p.starterCode ?? "");
      const tb = type === "design" ? p.publicTestbench : p.testbenchSkeleton ?? p.publicTestbench;
      const tbName = type === "formal" ? "harness.v" : "tb.v";
      if (tb && !existsSync(join(dir, tbName))) writeFileSync(join(dir, tbName), tb);
      writeFileSync(join(dir, "README.md"), `# ${p.title}\n\n${p.statement ?? ""}\n`);
    }
    const here = openedFor(join(dir, "design.v"))!;
    const main = here.type === "design" ? here.design : here.tb;
    await vscode.window.showTextDocument(vscode.Uri.file(main), { preview: false });
    await vscode.commands.executeCommand("markdown.showPreviewToSide", vscode.Uri.file(join(dir, "README.md"))).then(undefined, () => undefined);
  }

  async function simulate() {
    const doc = vscode.window.activeTextEditor?.document;
    if (!doc || !/\.s?v$/.test(doc.fileName)) return void vscode.window.showWarningMessage("Open a Verilog file to simulate.");
    if (!(await signedIn())) return;
    await vscode.workspace.saveAll(false);
    const here = openedFor(doc.fileName);
    const design = here ? here.design : doc.fileName;
    let tb = here ? here.tb : testbenchNextTo(doc.fileName);
    if (!here && !tb) {
      const picked = await vscode.window.showOpenDialog({ canSelectMany: false, filters: { Verilog: ["v", "sv"] }, openLabel: "Use as testbench" });
      tb = picked?.[0]?.fsPath ?? null;
    }
    if (!tb || !existsSync(tb)) {
      return void vscode.window.showWarningMessage(here ? "This problem has no public testbench: write tb.v, or submit." : "Pick a testbench to simulate with.");
    }
    const r = await busy(`Simulating ${basename(design)}`, () => api().simulate(read(design), read(tb!)));
    if (!r) return;
    out.clear();
    out.appendLine(r.stdout ?? "");
    if (r.stderr) out.appendLine(r.stderr);
    out.show(true);
    showSquiggles(`${r.stdout ?? ""}\n${r.stderr ?? ""}`, design, tb);
    if (r.vcd) showWave(r.vcd, `Waveform · ${basename(design)}`);
    vscode.window.setStatusBarMessage(r.success ? "$(check) BitFlow: simulation finished" : `$(error) BitFlow: ${r.status}`, 6000);
  }

  async function submit() {
    const doc = vscode.window.activeTextEditor?.document;
    const here = doc && openedFor(doc.fileName);
    if (!here) return void vscode.window.showWarningMessage("Submit from a problem's folder: run BitFlow: Open a problem first.");
    if (!(await signedIn())) return;
    await vscode.workspace.saveAll(false);
    // Testbench and formal problems grade the tb.v or harness.v you wrote; design problems only the design.
    const r = await busy("Grading on the hidden tests", () => api().submit(here.slug, read(here.design), here.type === "design" ? undefined : read(here.tb)));
    if (!r) return;
    out.clear();
    for (const v of r.verdicts ?? []) {
      out.appendLine(`${v.passed ? "pass" : "FAIL"}  ${v.description}`);
      if (!v.passed && (v.error || v.expectedOutput)) out.appendLine(`      ${v.error ?? `expected ${v.expectedOutput.trim()}, got ${v.actualOutput.trim() || "nothing"}`}`);
    }
    if (r.errorMessage) out.appendLine(r.errorMessage);
    if (r.accepted) {
      void refreshToday();
      void vscode.window.showInformationMessage(`Accepted: ${r.passed}/${r.total}${r.xpEarned ? `, +${r.xpEarned} XP` : ""}.`, "Open on BitFlow")
        .then((go) => go && web(`/problems/${here.slug}`));
    } else {
      out.show(true);
      void vscode.window.showWarningMessage(`Not accepted yet: ${r.passed}/${r.total} passed.`);
    }
  }

  async function formal() {
    const doc = vscode.window.activeTextEditor?.document;
    if (!doc || !/\.s?v$/.test(doc.fileName)) return void vscode.window.showWarningMessage("Open a Verilog file with assertions to check.");
    if (!(await signedIn())) return;
    const mode = await vscode.window.showQuickPick([
      { label: "Bounded check", description: "every assertion holds for the first N steps", mode: "bmc" },
      { label: "Prove", description: "every assertion holds forever (k-induction)", mode: "prove" },
      { label: "Cover", description: "every cover statement can be reached", mode: "cover" },
    ], { placeHolder: "Which formal check?" });
    if (!mode) return;
    await vscode.workspace.saveAll(false);
    const here = openedFor(doc.fileName);
    const design = here?.type === "formal" ? here.design : doc.fileName;
    const harness = here?.type === "formal" && existsSync(here.tb) ? read(here.tb) : null;
    const depth = vscode.workspace.getConfiguration("bitflow").get<number>("formalDepth", 20);
    const r = await busy(`${mode.label} (depth ${depth})`, () => api().formal(read(design), harness, mode.mode, depth));
    if (!r) return;
    out.clear();
    out.appendLine(r.log ?? r.error ?? "");
    if (r.status === "error") return void vscode.window.showErrorMessage(`BitFlow formal: ${r.error}`);
    if (r.vcd) showWave(r.vcd, `Counterexample · ${basename(design)}`);
    const said = r.status === "passed"
      ? (mode.mode === "cover" ? "Every cover statement was reached." : mode.mode === "prove" ? "Proved: no assertion can fail." : `No assertion fails within ${depth} steps.`)
      : `${mode.label}: ${r.status}.${r.vcd ? " The trace is in the waveform." : ""}`;
    void (r.status === "passed" ? vscode.window.showInformationMessage(said) : vscode.window.showWarningMessage(said));
  }

  async function today() {
    if (!(await signedIn())) return;
    const t = await busy("Loading today", () => api().today());
    if (!t) return;
    const items = [
      ...(t.daily.problem ? [{ label: `$(calendar) Daily: ${t.daily.problem.title}`, description: t.daily.claimedToday ? "done" : `+${t.daily.bonusXp} XP`, run: () => openProblem(t.daily.problem.slug) }] : []),
      { label: `$(book) Flashcards due: ${t.dueCards ?? 0}`, description: "review on BitFlow", run: () => web("/review") },
      ...(t.league ? [{ label: `$(trophy) ${t.league.tierName} league: #${t.league.rank} of ${t.league.of}`, description: `${t.league.xp} XP this week`, run: () => web("/leagues") }] : []),
    ];
    const pick = await vscode.window.showQuickPick(items, { placeHolder: `Streak: ${t.daily.streak} day${t.daily.streak === 1 ? "" : "s"}` });
    if (pick) await pick.run();
    void refreshToday();
  }

  async function signIn() {
    const how = await vscode.window.showInformationMessage(
      `Make a token on ${origin()}/tokens and tick learn, simulate, submit and formal.`, "Make a token", "Paste a token");
    if (!how) return;
    if (how === "Make a token") await web("/tokens");
    const t = await vscode.window.showInputBox({
      title: "BitFlow token", prompt: "Paste the token (it's shown once on the tokens page).", password: true, ignoreFocusOut: true,
      validateInput: (v) => (TOKEN_RE.test(v.trim()) ? null : "A BitFlow token starts with bf_ and is 46 characters long."),
    });
    if (!t) return;
    await ctx.secrets.store(SECRET, t.trim());
    await useToken(t.trim());
    void vscode.window.showInformationMessage("Signed in to BitFlow.");
  }

  const inProblem = (e?: vscode.TextEditor) =>
    vscode.commands.executeCommand("setContext", "bitflow.inProblem", !!(e && e.document.uri.scheme === "file" && openedFor(e.document.fileName)));

  ctx.subscriptions.push(
    out, squiggles, status,
    vscode.window.registerTreeDataProvider("bitflow.problems", problems),
    vscode.window.onDidChangeActiveTextEditor(inProblem),
    vscode.commands.registerCommand("bitflow.signIn", signIn),
    vscode.commands.registerCommand("bitflow.signOut", async () => { await ctx.secrets.delete(SECRET); await useToken(undefined); }),
    vscode.commands.registerCommand("bitflow.refresh", () => problems.refresh()),
    vscode.commands.registerCommand("bitflow.openProblem", (slug?: string) => openProblem(typeof slug === "string" ? slug : undefined)),
    vscode.commands.registerCommand("bitflow.simulate", simulate),
    vscode.commands.registerCommand("bitflow.submit", submit),
    vscode.commands.registerCommand("bitflow.formal", formal),
    vscode.commands.registerCommand("bitflow.today", today),
    ctx.secrets.onDidChange((e) => { if (e.key === SECRET) void ctx.secrets.get(SECRET).then(useToken); }),
  );
  void inProblem(vscode.window.activeTextEditor);
  // The signed-in token, else BITFLOW_TOKEN from the environment (as the CLI reads it: CI, dev containers, tests).
  void ctx.secrets.get(SECRET).then((t) => useToken(t ?? (process.env.BITFLOW_TOKEN?.trim() || undefined)));
}

export function deactivate() {}
