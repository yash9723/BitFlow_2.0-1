/**
 * lib/scripts/judge.ts — what a script of /scripts should print for given files (lib/scripts/tasks.ts), and which files it's tried on. SERVER ONLY, with the files in pool.json: real reports of
 * chips we built with LibreLane (scripts/make-scripts.ts). The script itself runs in the learner's browser: the server draws files nobody has seen, signs what it drew, and compares what
 * was printed. So no stranger's Python runs here, and all that a made-up answer could earn is XP.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { gunzipSync } from "node:zlib";
import pool from "./pool.json";
import { taskById } from "./tasks";

export type Files = Record<string, string>;
interface Kept { /** Which kind of case this is: a draw has one of each. */ tag: string; /** Gzipped JSON of the files. */ z: string }
export const POOL = pool as Record<string, Record<string, Kept>>;
for (const task of Object.values(POOL)) for (const k of Object.values(task)) if (k.z[0] === "=") { const [t, s] = k.z.slice(1).split("|"); k.z = POOL[t][s].z; }      // the same files as another task's
export const filesOf = (z: string): Files => JSON.parse(gunzipSync(Buffer.from(z, "base64")).toString("utf8"));
/** The flow writes Infinity where a chip has no such path. That isn't JSON, but Python reads it. */
export const metrics = (t: string) => JSON.parse(t.replace(/: (-?)Infinity/g, ": $11e999")) as Record<string, number>;
const paths = (t: string) => t.split("\nStartpoint: ").slice(1).map((p) => ({ end: /\nEndpoint: (\S+)/.exec(p)![1], slack: Number(/(-?[\d.]+)\s+slack \(/.exec(p)![1]) }));
const least = <T,>(l: T[], of: (x: T) => number) => l.reduce((a, b) => (of(b) < of(a) ? b : a));

/** The names with the highest counts, and by the alphabet where they're equal. */
const most = (n: Map<string, number>, k: number) => [...n].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, k).map(([s, c]) => `${s} ${c}`).join("\n");
/** A waveform of single bits: the code of each signal, and what changes at each time. */
function changes(vcd: string): { codes: Map<string, string>; times: [number, Map<string, string>][] } {
  const codes = new Map<string, string>(), times: [number, Map<string, string>][] = []; let body = false;
  for (const l of vcd.split("\n")) { const v = /^\s*\$var\s+\w+\s+1\s+(\S+)\s+(\w+)/.exec(l); if (v) codes.set(v[2], v[1]); else if (l.startsWith("$enddefinitions")) body = true; else if (body && /^#\d+/.test(l)) times.push([Number(l.slice(1)), new Map()]); else if (body && times.length && /^[01xz]/.test(l)) times[times.length - 1][1].set(l.slice(1).trim(), l[0]); }
  return { codes, times };
}

/** What each task's script should print. */
export const WANT: Record<string, (f: Files) => string> = {
  failing(f) { const s = paths(f["setup.rpt"]).map((p) => p.slack); return `paths ${s.length}\nfailing ${s.filter((x) => x < 0).length}\nworst ${Math.min(...s).toFixed(3)}`; },
  corners(f) { return ["setup", "hold"].map((k) => { const w = least(Object.entries(f).filter(([n]) => n.endsWith(`/${k}.rpt`)).flatMap(([n, t]) => paths(t).map((p) => ({ ...p, corner: n.split("/")[1] }))), (p) => p.slack); return `${k} ${w.corner} ${w.end} ${w.slack.toFixed(3)}`; }).join("\n"); },
  where(f) {
    let clock = 0, cells = 0, wires = 0, launched = false;
    for (const l of f["path.rpt"].split("data arrival time")[0].split("\n")) { const w = l.trim().split(/\s+/), e = w.findIndex((x) => x === "^" || x === "v"); if (e < 3) continue; const took = Number(w[e - 2]); if (!launched) { clock = Number(w[e - 1]); launched = w[e + 1].endsWith("/CLK"); } else if (e === 5) cells += took; else wires += took; }
    return `clock ${clock.toFixed(2)}\ncells ${cells.toFixed(2)}\nwires ${wires.toFixed(2)}`;
  },
  steps(f) { const all = Object.entries(f).map(([n, t]) => { const [h, m, s] = t.trim().split(":").map(Number); return { name: n.split("/")[1], s: h * 3600 + m * 60 + s }; }), sum = all.reduce((a, x) => a + x.s, 0); return all.sort((a, b) => b.s - a.s).slice(0, 3).map((x) => `${x.name} ${x.s.toFixed(1)} ${((100 * x.s) / sum).toFixed(0)}%`).join("\n"); },
  area(f) { const kinds = new Map<string, [number, number]>(); let sum = 0; for (const l of f["stat.rpt"].split("\n")) { const m = /^\s*(\d+)\s+(\S+)\s+sky130_fd_sc_hd__(\w+)_\d+\s*$/.exec(l); if (!m) continue; const k = kinds.get(m[3]) ?? [0, 0]; k[0] += +m[1]; k[1] += +m[2]; sum += +m[2]; kinds.set(m[3], k); } return [...kinds].sort((a, b) => b[1][1] - a[1][1]).slice(0, 5).map(([k, [n, a]]) => `${k} ${n} ${((100 * a) / sum).toFixed(0)}%`).join("\n"); },
  drop(f) { const w = least(f["voltage.csv"].trim().split("\n").slice(1).map((l) => l.split(",")).filter(([n]) => !/^(FILLER|TAP|PHY_)/.test(n)), (r) => Number(r[5])); return `${w[0]} ${w[3]} ${w[4]} ${((1.8 - Number(w[5])) * 1000).toFixed(2)}`; },
  compare(f) { const a = metrics(f["before.json"]), b = metrics(f["after.json"]), out: string[] = []; for (const k of Object.keys(a)) { const m = /^timing__(setup|hold)__ws__corner:(\w+)$/.exec(k); if (m && a[k] < 0 !== b[k] < 0) out.push(`${b[k] < 0 ? "broken" : "fixed"} ${m[1]} ${m[2]}`); } return out.sort().join("\n") || "no change"; },
  fmax(f) { return Object.keys(f).filter((n) => n.endsWith("/ws.max.rpt")).map((n) => { const slack = Number(/: (-?[\d.]+)/.exec(f[n])![1]), period = Number(/Period: ([\d.]+)/.exec(f[n.replace("ws.max", "clock")])![1]); return { corner: n.split("/")[1], mhz: 1000 / (period - slack) }; }).sort((a, b) => a.mhz - b.mhz).map((x) => `${x.corner} ${x.mhz.toFixed(1)}`).join("\n"); },
  blame(f) { const n = new Map<string, number>(); for (const p of f["setup.rpt"].split("\nStartpoint: ").slice(1)) if (Number(/(-?[\d.]+)\s+slack \(/.exec(p)![1]) < 0) for (const c of new Set([...p.matchAll(/ [v^] (\S+)\/\w+ \(/g)].map((m) => m[1]))) if (!c.startsWith("clkbuf")) n.set(c, (n.get(c) ?? 0) + 1); return most(n, 3); },
  router(f) { const n = [...f["routing.log"].matchAll(/Number of violations = (\d+)/g)].map((m) => Number(m[1])); return n.map((x, i) => `${i} ${x}${i && x > n[i - 1] ? " worse" : ""}`).join("\n"); },
  power(f) {
    const all = Object.entries(f).map(([n, t]) => ({ corner: n.split("/")[1], rows: [...t.matchAll(/^(\w+) +(?:\d\S+e\S+ +){3}(\d\S+) +[\d.]+%/gm)].map((m) => [m[1], Number(m[2])] as const) })), total = (r: { rows: (readonly [string, number])[] }) => r.rows.find(([k]) => k === "Total")![1], top = (r: { rows: (readonly [string, number])[] }) => r.rows.filter(([k]) => k !== "Total").reduce((a, b) => (b[1] > a[1] ? b : a));
    return all.sort((a, b) => total(b) - total(a)).map((r) => `${r.corner} ${(total(r) * 1000).toFixed(2)} ${top(r)[0]} ${((100 * top(r)[1]) / total(r)).toFixed(0)}%`).join("\n");
  },
  grew(f) { const n = Object.keys(f).sort().map((k) => [k.split("/")[1], (JSON.parse(f[k]) as Record<string, number>).design__instance__count] as const).filter(([, c]) => c !== undefined), out = n.flatMap(([step, c], i) => (i && c !== n[i - 1][1] ? [`${step} ${c > n[i - 1][1] ? "+" : ""}${c - n[i - 1][1]}`] : [])); return [...out, `${n[0][1]} to ${n[n.length - 1][1]}`].join("\n"); },
  flops(f) { const unit = Number(/UNITS DISTANCE MICRONS (\d+)/.exec(f["chip.def"])![1]), at = [...f["chip.def"].matchAll(/^\s*- \S+ sky130_fd_sc_hd__df\w+ .*?\( (\d+) (\d+) \)/gm)].map((m) => [Number(m[1]) / unit, Number(m[2]) / unit]), span = (i: number) => `${Math.min(...at.map((p) => p[i])).toFixed(2)} to ${Math.max(...at.map((p) => p[i])).toFixed(2)}`; return `count ${at.length}\nx ${span(0)}\ny ${span(1)}`; },
  fanout(f) { const n = new Map<string, number>(); for (const [, pin, wire] of f["chip.nl.v"].matchAll(/\.(\w+)\s*\(([^()]*)\)/g)) { const name = wire.trim().replace(/^\\/, ""); if (name && !["X", "Y", "Q"].includes(pin)) n.set(name, (n.get(name) ?? 0) + 1); } return most(n, 3); },
  lost(f) {
    const { codes, times } = changes(f["wave.vcd"]), now = new Map<string, string>(), of = (s: string) => now.get(codes.get(s)!), out: number[] = [];
    for (const [t, set] of times) { const up = set.get(codes.get("clk")!) === "1" && of("clk") !== "1"; if (up && of("wr_en") === "1" && of("full") === "1") out.push(t / 1000); for (const [c, v] of set) now.set(c, v); }
    return [`lost ${out.length}`, ...out].join("\n");
  },
  uart(f) {
    const { codes, times } = changes(f["wave.vcd"]), tx = codes.get("tx")!, line = times.filter(([, s]) => s.has(tx)).map(([t, s]) => [t, s.get(tx)!] as const), at = (t: number) => { let v = "x"; for (const [when, x] of line) if (when <= t) v = x; return v; }; let text = "", free = 0;
    line.forEach(([t, v], i) => { if (v !== "0" || t < free || i === 0 || line[i - 1][1] !== "1") return; let code = 0; for (let b = 0; b < 8; b++) if (at(t + 96_000 + b * 64_000) === "1") code |= 1 << b; text += String.fromCharCode(code); free = t + 9.5 * 64_000; }); return text;
  },
  bugs(f) {
    const by = new Map<string, number[]>(); let passed = 0; for (const [n, t] of Object.entries(f)) { const kind = /ERROR (\w+):/.exec(t)?.[1] ?? "stopped"; if (/^PASSED/m.test(t)) passed++; else by.set(kind, [...(by.get(kind) ?? []), Number(/(\d+)\.log/.exec(n)![1])]); }
    return [`passed ${passed} of ${Object.keys(f).length}`, ...[...by].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1)).map(([k, s]) => `${k} ${s.length} ${Math.min(...s)}`)].join("\n");
  },
  suite(f) {
    const tests = Object.entries(f).map(([n, t]) => ({ seed: Number(/(\d+)\.txt/.exec(n)![1]), hits: t.trim().split("\n").map((l) => l.split(" ")).filter(([, n]) => Number(n) > 0).map(([b]) => b) })).sort((a, b) => a.seed - b.seed), bins = new Set(Object.values(f).flatMap((t) => t.trim().split("\n").map((l) => l.split(" ")[0]))), seen = new Set<string>(), out: string[] = [];
    for (;;) { const adds = (t: { hits: string[] }) => t.hits.filter((b) => !seen.has(b)).length, best = tests.reduce((a, b) => (adds(b) > adds(a) ? b : a)), n = adds(best); if (!n) return [...out, `never ${bins.size - seen.size}`].join("\n"); out.push(`seed_${best.seed} ${n}`); for (const b of best.hits) seen.add(b); }
  },
  wafer(f) {
    const die = new Map(f["wafer.csv"].trim().split("\n").slice(1).map((l) => { const [x, y, bin] = l.split(","); return [`${x},${y}`, bin === "1"]; })), at = [...die.keys()].map((k) => k.split(",").map(Number)), xs = at.map((p) => p[0]), ys = at.map((p) => p[1]), out: string[] = [];
    for (let y = Math.max(...ys); y >= Math.min(...ys); y--) { let row = ""; for (let x = Math.min(...xs); x <= Math.max(...xs); x++) { const d = die.get(`${x},${y}`); row += d === undefined ? "." : d ? "1" : "X"; } out.push(row); }
    return [...out, `yield ${((100 * [...die.values()].filter(Boolean).length) / die.size).toFixed(1)}%`].join("\n");
  },
  wave(f) { const names = new Map<string, string>(), n = new Map<string, number>(); let body = false; for (const l of f["wave.vcd"].split("\n")) { const v = /^\s*\$var\s+\w+\s+1\s+(\S+)\s+(\w+)/.exec(l); if (v) { names.set(v[1], v[2]); n.set(v[2], -1); } else if (l.startsWith("$enddefinitions")) body = true; else if (body && /^[01xz]/.test(l)) { const s = names.get(l.slice(1).trim()); if (s) n.set(s, n.get(s)! + 1); } } return [...n].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([s, c]) => `${s} ${c}`).join("\n"); },
};

/** Whether two lines say the same: words exactly, and numbers with as many decimals to within one in the last, since sums can be rounded either way. */
function sameLine(got: string, want: string): boolean {
  const g = got.trim().split(/\s+/), w = want.trim().split(/\s+/); if (g.length !== w.length) return false;
  return w.every((x, i) => { if (x === g[i]) return true; const a = /^(-?\d+\.(\d+)|-?\d+)(%?)$/.exec(x), b = /^(-?\d+\.(\d+)|-?\d+)(%?)$/.exec(g[i]); if (!a || !b || a[3] !== b[3] || (a[2]?.length ?? 0) !== (b[2]?.length ?? 0) || (!a[2] && !a[3])) return false; return Math.abs(Number(a[1]) - Number(b[1])) < 1.001 * 10 ** -(a[2]?.length ?? 0); });
}
const quote = (s: string) => JSON.stringify(s.length > 90 ? `${s.slice(0, 90)}…` : s);
/** What's wrong with an output, in a sentence, or null. */
export function wrongWith(got: string, want: string): string | null {
  const g = got.replace(/\s+$/, "").split("\n"), w = want.split("\n"); if (!got.trim()) return "nothing was printed.";
  for (let i = 0; i < w.length; i++) { if (g[i] === undefined) return `line ${i + 1} is missing. It should be ${quote(w[i])}.`; if (!sameLine(g[i], w[i])) return `line ${i + 1} is ${quote(g[i].trim())}. It should be ${quote(w[i])}.`; }
  return g.length > w.length ? `there's more after line ${w.length}: ${quote(g[w.length].trim())}.` : null;
}

export const SETS = 5;
/** Files for one try: one set of each kind, then others, up to five. */
export function draw(id: string, roll: () => number): string[] {
  const all = Object.keys(POOL[id]), take = (l: string[]) => l[Math.floor(roll() * l.length)], out: string[] = [];
  for (const tag of new Set(all.map((s) => POOL[id][s].tag))) out.push(take(all.filter((s) => POOL[id][s].tag === tag)));
  while (out.length < Math.min(SETS, all.length)) { const s = take(all); if (!out.includes(s)) out.push(s); } return out;
}

const MINUTES = 15, secret = () => process.env.JWT_SECRET || process.env.JWT_PRIVATE_KEY || "";
const sign = (text: string) => { const key = secret(); if (key.length < 16) throw new Error("JWT_SECRET or JWT_PRIVATE_KEY is needed to sign what was drawn"); return createHmac("sha256", key).update(`scripts:${text}`).digest("base64url"); };
/** What was drawn for whom, so that it can come back with the answers. */
export const ticketFor = (user: string, id: string, sets: string[], now = Date.now()) => { const text = Buffer.from(JSON.stringify([user, id, sets, now + MINUTES * 60_000])).toString("base64url"); return `${text}.${sign(text)}`; };
export function ticketSays(ticket: unknown, user: string, id: string, now = Date.now()): string[] | null {
  if (typeof ticket !== "string" || ticket.length > 2000) return null; const [text, mark = ""] = ticket.split("."), good = Buffer.from(sign(text)), given = Buffer.from(mark); if (good.length !== given.length || !timingSafeEqual(good, given)) return null;
  const [u, t, sets, until] = JSON.parse(Buffer.from(text, "base64url").toString("utf8")) as [string, string, string[], number]; return u === user && t === id && now < until && sets.every((s) => s in (POOL[id] ?? {})) ? sets : null;
}
export type Verdict = { right: boolean; say: string };
/** The outputs for the files that were drawn, in their order. */
export function judge(id: string, sets: string[], outputs: string[]): Verdict {
  if (!taskById(id)) throw new Error(`no task ${id}`); let i = 0;
  for (const s of sets) { const bad = wrongWith(outputs[i++] ?? "", WANT[id](filesOf(POOL[id][s].z))); if (bad) return { right: false, say: `${i === 1 ? "On the first" : `It was right ${i === 2 ? "once" : `${i - 1} times`}, but on another`} chip, ${bad}` }; }
  return { right: true, say: `Right on ${sets.length} sets of files that you haven't seen.` };
}
