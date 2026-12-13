/**
 * cli/wave.mjs — waveforms in a terminal, for `bitflow wave <file.vcd>` and the Neovim plugin. No dependencies.
 * A small VCD reader (scalars and vectors; the CLI has no build step, so it can't share lib/vcd-parser.ts) and an
 * ANSI renderer: one-bit signals as ▁▔ traces, buses as hex values between │ transitions.
 * Keys when interactive: ← → pan, + - zoom, [ ] move the cursor, q quits. Self-check: node cli/wave.check.mjs
 */

/** { timescale, end, signals: [{ id, name, width, changes: [[time, value]] }] } */
export function parseVcd(text) {
  const signals = new Map(), scope = [];
  let time = 0, end = 0, timescale = "", inDefs = true;
  const tokens = text.split(/\s+/);
  const set = (id, value) => {
    const s = signals.get(id);
    if (!s) return;
    const last = s.changes[s.changes.length - 1];
    if (last && last[0] === time) last[1] = value; else if (!last || last[1] !== value) s.changes.push([time, value]);
  };
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (!t) continue;
    if (inDefs) {
      if (t === "$scope") { scope.push(tokens[i + 2]); i += 3; }
      else if (t === "$upscope") { scope.pop(); i += 1; }
      else if (t === "$timescale") { const parts = []; while (i + 1 < tokens.length && tokens[++i] !== "$end") parts.push(tokens[i]); timescale = parts.join(""); }
      else if (t === "$var") {
        const width = Number(tokens[i + 2]), id = tokens[i + 3], name = tokens[i + 4];
        if (!signals.has(id)) signals.set(id, { id, name: [...scope.slice(1), name].join("."), width, changes: [] });
        while (i < tokens.length && tokens[i] !== "$end") i++;
      } else if (t === "$enddefinitions") inDefs = false;
      continue;
    }
    if (t[0] === "#") { time = Number(t.slice(1)); end = Math.max(end, time); }
    else if ("bBrR".includes(t[0])) set(tokens[++i], t.slice(1));
    else if ("01xzXZ".includes(t[0]) && t.length > 1) set(t.slice(1), t[0].toLowerCase());
  }
  return { timescale, end, signals: [...signals.values()] };
}

/** The value a signal has at time t ("x" before its first change). */
export function valueAt(sig, t) {
  let v = "x";
  for (const [ct, cv] of sig.changes) { if (ct > t) break; v = cv; }
  return v;
}

export const hex = (bits) => (/^[01]+$/.test(bits) ? parseInt(bits, 2).toString(16) : /z/i.test(bits) ? "z" : "x");
const DIM = "\x1b[2m", GREEN = "\x1b[32m", YEL = "\x1b[33m", INV = "\x1b[7m", OFF = "\x1b[0m";

/** One signal's characters across the window: ▁▔ for a bit, │ then its hex value for a bus. */
function trace(s, t0, step, cols) {
  const vals = Array.from({ length: cols }, (_, x) => valueAt(s, t0 + x * step));
  if (s.width === 1) return vals.map((v) => (v === "1" ? "▔" : v === "0" ? "▁" : v === "z" ? "─" : "×"));
  const chars = Array(cols).fill(" ");
  for (let x = 0; x < cols; ) {
    let y = x + 1;
    while (y < cols && vals[y] === vals[x]) y++;
    chars[x] = "│";
    [...hex(vals[x])].forEach((ch, k) => { if (x + 1 + k < y) chars[x + 1 + k] = ch; });
    x = y;
  }
  return chars;
}

/** Lines for the window [t0, t0 + cols * step), with an optional cursor column. Colours only when `color`. */
export function render(vcd, { t0 = 0, step = 1, cols = 80, cursor = -1, color = true } = {}) {
  const c = (code, s) => (color ? code + s + OFF : s);
  const nameW = Math.min(24, Math.max(4, ...vcd.signals.map((s) => s.name.length)));
  let ruler = "";
  for (let x = 0; x < cols; x += 10) ruler += String(t0 + x * step).padEnd(10).slice(0, 10);
  const lines = [" ".repeat(nameW + 1) + c(DIM, ruler.slice(0, cols))];
  for (const s of vcd.signals) {
    const row = trace(s, t0, step, cols).map((ch, x) => (x === cursor ? c(INV, ch) : ch)).join("");
    const name = s.name.length > nameW ? "…" + s.name.slice(-(nameW - 1)) : s.name.padEnd(nameW);
    lines.push(c(s.width === 1 ? GREEN : YEL, name) + " " + row);
  }
  if (cursor >= 0) {
    const t = t0 + cursor * step;
    lines.push(c(DIM, `t = ${t}${vcd.timescale ? ` (${vcd.timescale})` : ""}  `) +
      vcd.signals.map((s) => `${s.name}=${s.width === 1 ? valueAt(s, t) : hex(valueAt(s, t))}`).join("  "));
  }
  return lines;
}

/** Print once, or (in a TTY) open a viewer that pans and zooms until q. */
export async function view(text, { interactive = !!process.stdout.isTTY && !!process.stdin.isTTY } = {}) {
  const vcd = parseVcd(text);
  if (!vcd.signals.length) throw new Error("no signals in this VCD (does the testbench call $dumpvars?)");
  const width = () => Math.max(20, (process.stdout.columns ?? 100) - 27);
  let step = Math.max(1, Math.ceil((vcd.end + 1) / width())), t0 = 0, cursor = 0;
  if (!interactive) { console.log(render(vcd, { step, cols: width(), color: false }).join("\n")); return; }
  const draw = () => process.stdout.write("\x1b[2J\x1b[H" + render(vcd, { t0, step, cols: width(), cursor }).join("\n") +
    `\n${DIM}← → pan   + - zoom   [ ] cursor   q quit${OFF}`);
  process.stdin.setRawMode(true); process.stdin.resume(); process.stdin.setEncoding("utf8");
  draw();
  await new Promise((done) => process.stdin.on("data", (k) => {
    if (k === "q" || k === "\u0003") { process.stdin.setRawMode(false); process.stdin.pause(); process.stdout.write("\n"); return done(); }
    if (k === "\x1b[C") t0 = Math.min(vcd.end, t0 + step * 10);
    else if (k === "\x1b[D") t0 = Math.max(0, t0 - step * 10);
    else if (k === "+" || k === "=") step = Math.max(1, Math.floor(step / 2));
    else if (k === "-") step *= 2;
    else if (k === "]") cursor = Math.min(width() - 1, cursor + 1);
    else if (k === "[") cursor = Math.max(0, cursor - 1);
    draw();
  }));
}
