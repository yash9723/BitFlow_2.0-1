/**
 * scripts/make-scripts.ts : the files of /scripts, from real chip runs: lib/scripts/pool.json (hidden, server only), public/scripts/<task>.json (the sample on the page) and public/scripts/chip.webp.
 * It needs the runs on this computer, private/scripts/runs/<design>/runs/<tag>, each made by LibreLane 3.0.4 from <design>/design.v (private/scripts/run.sh), and <design>/wave-<n>.vcd from
 * Icarus. They're too big to keep here (100 MB each), and what's in the pool came out of them unchanged, except that long reports are cut after so many paths.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import design from "@/lib/fab/chip.json";
import { floorOf } from "@/lib/fab/dust";
import { chipOf, type Design } from "@/lib/fab/run";
import { bake } from "@/lib/fab/wafer";
import { dice } from "@/lib/live/grid";
import { WANT, metrics, wrongWith, type Files } from "@/lib/scripts/judge";
import { TASKS } from "@/lib/scripts/tasks";

const R = "private/scripts/runs", read = (p: string) => readFileSync(p, "utf8").replace(/\r/g, "");
const cut = (t: string, n: number) => t.split("\nStartpoint: ").slice(0, n + 1).join("\nStartpoint: "), each = (t: string) => t.split("\nStartpoint: ").slice(1).map((p) => `Startpoint: ${p.trimEnd()}\n`);
interface Run { id: string; design: string; dir: string; sta: string; m: string }
const runs: Run[] = [];
for (const design of readdirSync(R)) for (const tag of existsSync(`${R}/${design}/runs`) ? readdirSync(`${R}/${design}/runs`) : []) { const dir = `${R}/${design}/runs/${tag}`, s = readdirSync(dir).find((x) => /openroad-stapostpnr$/.test(x)); if (s && existsSync(`${dir}/final/metrics.json`)) runs.push({ id: `${design}-${tag}`, design, dir, sta: `${dir}/${s}`, m: read(`${dir}/final/metrics.json`) }); }
const corners = (r: Run) => readdirSync(r.sta).filter((c) => existsSync(`${r.sta}/${c}/max.rpt`)), step = (r: Run, end: string) => `${r.dir}/${readdirSync(r.dir).find((x) => x.endsWith(end))}`;

/** Our answers against what the tools counted themselves, for as long as their own files are at hand. */
let told = 0; const same = (what: string, ours: unknown, theirs: unknown) => { told++; if (String(ours) !== String(theirs)) throw new Error(`${what}: we say ${ours}, the tool says ${theirs}`); };
const pool: Record<string, Record<string, { tag: string; z: string }>> = {}, sample: Record<string, Files> = {};
const put = (task: string, id: string, tag: string, files: Files, isSample = false) => { if (isSample) sample[task] = files; else (pool[task] ??= {})[id] = { tag, z: gzipSync(JSON.stringify(files), { level: 9 }).toString("base64") }; };

for (const r of runs) {
  const first = r.id === "fifo-r1";
  for (const c of ["nom_ss_100C_1v60", "max_ss_100C_1v60", "nom_tt_025C_1v80"]) { const f = { "setup.rpt": cut(read(`${r.sta}/${c}/max.rpt`), 60) }, [n, bad] = WANT.failing(f).match(/\d+/g)!.map(Number), tag = bad === 0 ? "none" : bad === n ? "all" : "some", own = r.id === "uart-r1" && c === "nom_ss_100C_1v60"; if (own || Object.values(pool.failing ?? {}).filter((x) => x.tag === tag).length < 9) { put("failing", `${r.id}:${c}`, tag, f, own); if (tag !== "none") put("blame", `${r.id}:${c}`, tag, f, own); } }
  const nine: Files = {}; for (const c of corners(r)) { nine[`sta/${c}/setup.rpt`] = cut(read(`${r.sta}/${c}/max.rpt`), 10); nine[`sta/${c}/hold.rpt`] = cut(read(`${r.sta}/${c}/min.rpt`), 10); } put("corners", r.id, / -\d/.test(WANT.corners(nine).split("\n")[0]) ? "fails" : "meets", nine, first);
  for (const [c, k] of [["nom_ss_100C_1v60", "max"], ["max_ff_n40C_1v95", "min"], ["nom_tt_025C_1v80", "max"]] as const) { const p = each(read(`${r.sta}/${c}/${k}.rpt`)).filter((x) => /\/CLK /.test(x.split("data arrival")[0])); for (const i of first ? [0] : [2, 29]) if (p[i]) { const f = { "path.rpt": p[i] }, early = f["path.rpt"].replace(/^((?: *\d+ +[\d.]+)? +[\d.]+ +)(-?[\d.]+)( +-?[\d.]+ [v^] )/gm, (_, x: string, took: string, y: string) => `${x}${Number(took).toFixed(1)}${y}`); put("where", `${r.id}:${c}:${k}:${i}`, wrongWith(WANT.where({ "path.rpt": early }), WANT.where(f)) ? "rounding shows" : "plain", f, first && k === "max" && c.includes("ss")); } }
  const speed: Files = {}, watts: Files = {}, numbers: Files = {}; for (const c of corners(r)) { for (const x of ["ws.max", "clock"]) speed[`sta/${c}/${x}.rpt`] = read(`${r.sta}/${c}/${x}.rpt`); watts[`sta/${c}/power.rpt`] = read(`${r.sta}/${c}/power.rpt`); }
  put("fmax", r.id, / 4\.0/.test(speed[`sta/${corners(r)[0]}/clock.rpt`].split("Period:")[1]) ? "4 ns" : "another clock", speed, first); put("power", r.id, "plain", watts, first); const routing = { "routing.log": read(`${step(r, "-openroad-detailedrouting")}/openroad-detailedrouting.log`) }; put("router", r.id, WANT.router(routing).includes("worse") ? "gets worse" : "only better", routing, first);
  for (const d of readdirSync(r.dir)) if (existsSync(`${r.dir}/${d}/or_metrics_out.json`)) numbers[`steps/${d}/or_metrics_out.json`] = read(`${r.dir}/${d}/or_metrics_out.json`); put("grew", r.id, "plain", numbers, first);
  const def = read(`${r.dir}/final/def/${readdirSync(`${r.dir}/final/def`)[0]}`); put("flops", r.id, "plain", { "chip.def": def.slice(0, def.indexOf("END COMPONENTS") + 15) }, first); put("fanout", r.id, "plain", { "chip.nl.v": read(`${r.dir}/final/nl/${readdirSync(`${r.dir}/final/nl`)[0]}`) }, first);
  { const m = metrics(r.m), nets = new Map([...corners(r).flatMap((c) => [...read(`${r.sta}/${c}/max.rpt`).matchAll(/^ +(\d+) .*\n +(\S+) \(net\)/gm)])].map((x) => [x[2].replace(/\\/g, ""), x[1]]));
    WANT.router(routing).split("\n").forEach((l) => { const [i, n] = l.split(" "); same(`${r.id} round ${i}`, n, m[`route__drc_errors__iter:${i}`] ?? m[`route__drc_errors__iter:${Number(i) + 1}`]); }); same(`${r.id} flip-flops`, WANT.flops({ "chip.def": def }).split("\n")[0].split(" ")[1], m["design__instance__count__class:sequential_cell"]);
    for (const l of WANT.fanout({ "chip.nl.v": read(`${r.dir}/final/nl/${readdirSync(`${r.dir}/final/nl`)[0]}`) }).split("\n")) { const [net, n] = l.split(" "); if (nets.has(net)) same(`${r.id} ${net}`, n, nets.get(net)); }
    same(`${r.id} power`, WANT.power(watts).split(" ")[1], (m["power__total"] * 1000).toFixed(2)); }
  const steps: Files = {}; for (const d of readdirSync(r.dir)) if (existsSync(`${r.dir}/${d}/runtime.txt`)) steps[`steps/${d}/runtime.txt`] = read(`${r.dir}/${d}/runtime.txt`); put("steps", r.id, Object.values(steps).some((t) => !t.startsWith("00:00")) ? "over a minute" : "quick", steps, first);
  const stat = { "stat.rpt": read(`${step(r, "-yosys-synthesis")}/reports/stat.rpt`) }, naive = WANT.area({ "stat.rpt": stat["stat.rpt"].replace(/(sky130_fd_sc_hd__\w+)_(\d+)/g, "$1x$2_1") }).replace(/x\d+/g, ""); put("area", r.id, naive === WANT.area(stat) ? "one size" : "sizes", stat, first);
  const csv = read(`${step(r, "-openroad-irdropreport")}/net-VPWR.csv`), without = (what: RegExp) => WANT.drop({ "voltage.csv": csv.replace(what, "\nX$1") }) === WANT.drop({ "voltage.csv": csv }); put("drop", r.id, without(/\n(PHY_)/g) ? "plain" : "an edge is lowest", { "voltage.csv": csv }, first);
}
for (const a of runs) for (const b of runs) if (a !== b) { const f = { "before.json": a.m, "after.json": b.m }, w = WANT.compare(f), tag = w === "no change" ? "none" : w.includes("broken") && w.includes("fixed") ? "both" : w.includes("broken") ? "broken" : "fixed", n = Object.values(pool.compare ?? {}).filter((x) => x.tag === tag).length, own = a.id === "fifo-r1" && b.id === "fifo-r3"; if (own || n < 7) put("compare", `${a.id}:${b.id}`, tag, f, own); }
for (const d of new Set(runs.map((r) => r.design))) for (const v of readdirSync(`${R}/${d}`).filter((x) => /^wave-\d+\.vcd$/.test(x))) { const f = { "wave.vcd": read(`${R}/${d}/${v}`) }, by = [...f["wave.vcd"].matchAll(/^\s*\$var\s+\w+\s+1\s+\S+\s+(\w+)/gm)].map((m) => m[1]), n = new Map(WANT.wave(f).split("\n").map((l) => l.split(" ") as [string, string])), asWritten = by.sort((a, b) => Number(n.get(b)) - Number(n.get(a))).map((x) => `${x} ${n.get(x)}`).join("\n"); put("wave", `${d}:${v}`, asWritten === WANT.wave(f) ? "in order" : "equal ones out of order", f, d === "fifo" && v === "wave-1.vcd"); }

// ── Simulations of our own blocks, some of them broken on purpose (private/scripts/sims.py), and wafers from /fab's own model ──
const S = "private/scripts/sims", list = (d: string, end: string) => readdirSync(`${S}/${d}`).filter((x) => x.endsWith(end));
for (const v of list("lost", ".vcd")) { const f = { "wave.vcd": read(`${S}/lost/${v}`) }, t = WANT.lost(f), full = /\$var\s+\w+\s+1\s+(\S+)\s+full/.exec(f["wave.vcd"])![1], eager = WANT.lost({ "wave.vcd": f["wave.vcd"].replace(/(\$var\s+\w+\s+1\s+)\S+(\s+wr_en)/, (_, x: string, y: string) => x + full + y) }); same(`lost ${v}`, t.split("\n").slice(1).join(), read(`${S}/lost/${v.replace("vcd", "txt")}`).trim().split("\n").join()); if (t === "lost 0" || t !== eager) put("lost", v, t === "lost 0" ? "none" : "some", f, v === "11.vcd"); }
for (const v of list("uart", ".vcd")) { const f = { "wave.vcd": read(`${S}/uart/${v}`) }; same(`uart ${v}`, WANT.uart(f), read(`${S}/uart/${v.replace("vcd", "txt")}`)); put("uart", v, /[^ -~]/.test(WANT.uart(f)) ? "all eight bits" : Number(v.split(".")[0]) % 2 ? "no pauses" : "pauses", f, v === "0.vcd"); }
for (const d of readdirSync(`${S}/bugs`)) { const f = Object.fromEntries(list(`bugs/${d}`, ".log").map((x) => [`logs/${x}`, read(`${S}/bugs/${d}/${x}`)])); const kinds = WANT.bugs(f).split("\n").slice(1).map((l) => l.split(" ")[0]), byName = [...kinds].sort().join() === kinds.join(); put("bugs", d, `${kinds.includes("stopped") ? "some stop" : "none stops"}${byName ? "" : ", out of order"}`, f, d === "fifo7"); }
for (const d of readdirSync(`${S}/suite`)) put("suite", d, "plain", Object.fromEntries(list(`suite/${d}`, ".txt").map((x) => [`cover/${x}`, read(`${S}/suite/${d}/${x}`)])), d === "0");
{ const floor = floorOf(chipOf(design as unknown as Design)); for (let i = 0; i < 16; i++) { const roll = dice(900 + i), side = 11 + (i % 6), chips = bake(floor, { dust: 12 + 14 * (i % 5), area: side * side, seed: 40 + i, clumps: i % 3 }), tries: string[] = [], again: string[] = []; const nth = (v: number) => Math.round(v / side + 0.5) + 10;
  chips.sort((a, b) => a.y - b.y || a.x - b.x).forEach((c) => { const bin = !c.harms.length ? 1 : "joins" in c.harms[0].harm ? 3 : 5, at = `${nth(c.x)},${nth(c.y)}`; if (roll() < 0.07) { tries.push(`${at},8`); again.push(`${at},${bin}`); } else tries.push(`${at},${bin}`); }); put("wafer", String(i), "plain", { "wafer.csv": `x,y,bin\n${[...tries, ...again].join("\n")}\n` }, i === 0); } }

for (const t of TASKS) { if (!sample[t.id]) throw new Error(`no sample for ${t.id}`); writeFileSync(`public/scripts/${t.id}.json`, JSON.stringify({ files: sample[t.id], prints: WANT[t.id](sample[t.id]) })); const l = Object.values(pool[t.id]), tags = [...new Set(l.map((x) => x.tag))].map((g) => `${g} ${l.filter((x) => x.tag === g).length}`); console.log(t.id.padEnd(8), `${l.length} hidden`.padEnd(11), `${Math.round(l.reduce((a, x) => a + x.z.length, 0) / l.length / 1000)} kB each`.padEnd(13), tags.join(", ").padEnd(40), "|", WANT[t.id](sample[t.id]).replace(/\n/g, " / ").slice(0, 120)); }
for (const s in pool.blame) if (pool.failing[s]) pool.blame[s].z = `=failing|${s}`; writeFileSync("lib/scripts/pool.json", JSON.stringify(pool)); console.log(runs.length, "runs;", told, "answers as the tools have them;", (JSON.stringify(pool).length / 1e6).toFixed(1), "MB of hidden files");
