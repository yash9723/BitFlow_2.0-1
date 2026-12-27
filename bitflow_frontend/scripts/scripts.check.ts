/**
 * scripts/scripts.check.ts — Python for chip engineers (/scripts). Every right script prints what the server expects, on every hidden set of files and on the sample; every wrong one is
 * refused whatever is drawn; what our reference says agrees with what the chip tools say themselves; and a ticket is only good for the person, the task and the quarter of an hour it was
 * made for. The scripts really run, in this computer's Python (GitHub's has one too).
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BARS, EXAMPLE } from "@/lib/scripts/example";
import { POOL, SETS, WANT, draw, filesOf, judge, metrics, ticketFor, ticketSays, wrongWith, type Files } from "@/lib/scripts/judge";
import { TASKS } from "@/lib/scripts/tasks";
import { CHIPS, blocksOf, pathsOf, waysOf, type Layout } from "@/lib/scripts/chip3d";
import { dice } from "@/lib/live/grid";
import { RIGHT, WRONG } from "./python/answers";

process.env.JWT_SECRET ??= "only-for-this-check-0123456789abcdef";
const ids = TASKS.map((t) => t.id), sample = (id: string) => JSON.parse(readFileSync(join(__dirname, `../public/scripts/${id}.json`), "utf8")) as { files: Files; prints: string };
assert.deepEqual(TASKS.map((t) => t.n), TASKS.map((_, i) => i + 1)); for (const l of [POOL, WANT, RIGHT, WRONG]) assert.deepEqual(Object.keys(l).sort(), [...ids].sort());
for (const t of TASKS) { for (const x of [...t.say, ...t.hints]) assert.equal(x.split("**").length % 2 + x.split("`").length % 2, 2, `${t.id}: marks are closed`); assert.ok(Object.keys(POOL[t.id]).length >= 8, `${t.id} has files enough`); }

// ── The chip on the page is the one its report is about: every cell of every path is in it, as the same kind of cell, and so is every wire between them ──
const hops = new Set<string>(); for (const [id, chip] of Object.entries(CHIPS)) {
  const c = JSON.parse(readFileSync(join(__dirname, `../public/scripts/chips/${chip}.json`), "utf8")) as Layout, kinds = new Map(c.cells.map((x) => [x[0], x[1]])), pins = new Set(c.pins.map((x) => x[0])); assert.ok(blocksOf(c).blocks.every(Number.isFinite));
  for (const [name, text] of Object.entries(sample(id).files)) { if (!/(setup|path)\.rpt$/.test(name)) continue; const paths = pathsOf(text); assert.equal(paths.length, text.match(/^Startpoint/gm)!.length, `${id} ${name}: every path is read`);
    for (const p of paths) { for (const s of p.stops) assert.ok(s.type === "in" || s.type === "out" ? pins.has(s.cell) : kinds.get(s.cell) === s.type, `${id}: ${s.cell} isn't in the ${chip}`); const last = p.stops[p.stops.length - 1].out, says = Number(/([-\d.]+)\s+data arrival time/.exec(text.split("\n").slice(p.lines[0], p.lines[1]).join("\n"))![1]); assert.ok(Math.abs(last - says) < 0.02, `${id}: the last step of ${p.from} to ${p.to} ends at ${last}, and the report says ${says}`); p.stops.slice(0, -1).forEach((a, i) => { const b = p.stops[i + 1], hop = `${chip} ${a.cell} ${b.cell}`; if (hops.has(hop)) return; hops.add(hop); const [w] = waysOf(c, { ...p, stops: [a, b] }); assert.ok(w && w.length > 1, `${id}: no wire from ${a.cell} to ${b.cell}`); }); } }
} console.log(`scripts: ${hops.size} steps of the reports follow a wire of their chip`);

// ── Everything through Python, at once ──
const sets: Record<string, Files> = {}, jobs: [string, string][] = [], what: { id: string; kind: string; set: string }[] = [];
for (const id of ids) { const all: [string, Files][] = [["sample", sample(id).files], ...Object.entries(POOL[id]).map(([s, k]): [string, Files] => [s, filesOf(k.z)])]; for (const [s, f] of all) { sets[`${id}|${s}`] = f; for (const [kind, script] of [["right", RIGHT[id]], ["start", TASKS.find((t) => t.id === id)!.start], ...WRONG[id]]) { jobs.push([script, `${id}|${s}`]); what.push({ id, kind, set: s }); } } }
const python = process.platform === "win32" ? "python" : "python3", said = JSON.parse(execFileSync(python, [join(__dirname, "python/run.py")], { input: JSON.stringify({ sets, jobs }), maxBuffer: 1e9, encoding: "utf8", env: { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONUTF8: "1" } })) as string[];
const passed = new Map<string, Set<string>>(); what.forEach((w, i) => { const f = sets[`${w.id}|${w.set}`], bad = wrongWith(said[i], WANT[w.id](f)); if (w.kind === "right") assert.equal(bad, null, `${w.id} on ${w.set}: ${bad}`); else { const k = `${w.id}|${w.kind}`; if (!passed.has(k)) passed.set(k, new Set()); if (!bad && w.set !== "sample") passed.get(k)!.add(w.set); } });
let wrong = 0; const slips: string[] = []; for (const [k, ok] of passed) { const [id, kind] = k.split("|"), kept = POOL[id], tags = [...new Set(Object.values(kept).map((x) => x.tag))]; if (kind === "start") assert.equal(ok.size, 0, `${id}: what it starts with is no answer`); else wrong++; if (!(ok.size < SETS || tags.some((g) => Object.entries(kept).every(([s, x]) => x.tag !== g || !ok.has(s))))) slips.push(`${id}: "${kind}" is right on ${ok.size} of ${Object.keys(kept).length} sets, ${tags.map((g) => `${g} ${Object.entries(kept).filter(([s, x]) => x.tag === g && ok.has(s)).length}/${Object.values(kept).filter((x) => x.tag === g).length}`).join(", ")}`); } assert.deepEqual(slips, [], "wrong scripts that could pass"); void 0;

// ── Our reference against what the tools say themselves ──
let told = 0; const near = (a: number, b: number, by: number, say: string) => { told++; assert.ok(Math.abs(a - b) <= by, `${say}: ${a}, and the tool says ${b}`); };
for (const [s, k] of Object.entries(POOL.where)) { const f = filesOf(k.z), sum = WANT.where(f).match(/[\d.]+/g)!.reduce((a, x) => a + Number(x), 0); near(sum, Number(/([\d.]+)\s+data arrival time/.exec(f["path.rpt"])![1]), 0.016, `where ${s}`); }
for (const [s, k] of Object.entries(POOL.area)) { const t = filesOf(k.z)["stat.rpt"], cells = [...t.matchAll(/^\s*\d+\s+(\S+)\s+sky130_fd_sc_hd__\w+$/gm)].reduce((a, m) => a + Number(m[1]), 0), whole = Number(/Chip area for module.*: ([\d.]+)/.exec(t)![1]); near(cells / whole, 1, 0.002, `area ${s}`); const flops = Number(/sequential elements: [\d.]+ \(([\d.]+)%\)/.exec(t)![1]), dfx = Number(/^dfxtp \d+ (\d+)%$/m.exec(WANT.area(filesOf(k.z)))![1]); near(dfx, flops, 0.6, `flip-flops ${s}`); }
const worst = new Map(Object.values(POOL.compare).flatMap((k) => { const f = filesOf(k.z); return [f["before.json"], f["after.json"]]; }).map((t) => { const m = metrics(t); return [`${m["design__instance__count"]}:${m["timing__setup__ws"].toFixed(3)}`, m] as const; })); let known = 0;
for (const [s, k] of Object.entries(POOL.corners)) { const [a, b] = WANT.corners(filesOf(k.z)).split("\n").map((l) => l.split(" ")), m = [...worst.values()].find((x) => Math.abs(x["timing__setup__ws"] - Number(a[3])) < 0.0006 && Math.abs(x["timing__hold__ws"] - Number(b[3])) < 0.0006); if (m) { known++; near(m[`timing__setup__ws__corner:${a[1]}`], Number(a[3]), 0.0006, `corner ${s}`); near(m[`timing__hold__ws__corner:${b[1]}`], Number(b[3]), 0.0006, `corner ${s}`); } } assert.ok(known >= 6, `only ${known} runs could be compared with the tool's own worst slack`);

// ── The share picture ──
{ const n = new Map<number, number>(); for (const m of sample(EXAMPLE.files).files["setup.rpt"].matchAll(/^\s*(-?[\d.]+)\s+slack \(/gm)) { const i = Math.floor(Number(m[1]) / 0.05); n.set(i, (n.get(i) ?? 0) + 1); } assert.equal(Math.min(...n.keys()), -8); assert.deepEqual(BARS, BARS.map((_, i) => n.get(i - 8) ?? 0), "the share picture's bars"); }

// ── The judge and its tickets ──
for (const id of ids) { assert.equal(sample(id).prints, WANT[id](sample(id).files), `${id}: run scripts/make-scripts.ts`); for (let k = 1; k <= 40; k++) { const d = draw(id, dice(k)); assert.equal(new Set(d).size, SETS); for (const g of new Set(Object.values(POOL[id]).map((x) => x.tag))) assert.ok(d.some((s) => POOL[id][s].tag === g), `${id}: every kind of case is in every draw`); assert.ok(judge(id, d, d.map((s) => `${WANT[id](filesOf(POOL[id][s].z)).replace(/\n/g, " \r\n")}\n\n`)).right); } }
{ const d = draw("where", dice(3)), good = d.map((s) => WANT.where(filesOf(POOL.where[s].z))); assert.match(judge("where", d, ["", ...good.slice(1)]).say, /^On the first chip, nothing was printed\.$/); assert.match(judge("where", d, [...good.slice(0, 2), "clock 1", ...good.slice(3)]).say, /^It was right 2 times, but on another chip, line 1 is "clock 1"\. It should be "clock \d/); assert.match(judge("where", d, good.slice(0, 4)).say, /nothing was printed/); assert.equal(wrongWith("clock 0.98\ncells 1.00", "clock 0.97\ncells 1.00"), null); assert.match(wrongWith("clock 0.99\ncells 1.00", "clock 0.97\ncells 1.00")!, /line 1/); assert.match(wrongWith("a 1\nb 2", "a 1")!, /more after line 1/); assert.match(wrongWith("paths 61", "paths 60")!, /line 1/);
  const t = ticketFor("ann", "where", d, 1000); assert.deepEqual(ticketSays(t, "ann", "where", 2000), d); assert.equal(ticketSays(t, "bob", "where", 2000), null); assert.equal(ticketSays(t, "ann", "area", 2000), null); assert.equal(ticketSays(t, "ann", "where", 1000 + 16 * 60_000), null); assert.equal(ticketSays(`${t.slice(0, 9)}A${t.slice(10)}`, "ann", "where", 2000), null); for (const x of [null, "", "a.b", 7, "x".repeat(3000)]) assert.equal(ticketSays(x, "ann", "where", 2000), null); }
console.log(`scripts: ${ids.length} tasks, ${jobs.length} runs of Python, ${wrong} wrong scripts that never pass, ${told} numbers as the chip tools have them`);
