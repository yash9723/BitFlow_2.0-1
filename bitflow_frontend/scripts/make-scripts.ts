/**
 * scripts/make-scripts.ts : the files of /scripts, from real chip runs: lib/scripts/pool.json (hidden, server only), public/scripts/<task>.json (the sample on the page) and public/scripts/chip.webp.
 * It needs the runs on this computer, private/scripts/runs/<design>/runs/<tag>, each made by LibreLane 3.0.4 from <design>/design.v (private/scripts/run.sh), and <design>/wave-<n>.vcd from
 * Icarus. They're too big to keep here (100 MB each), and what's in the pool came out of them unchanged, except that long reports are cut after so many paths.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { WANT, wrongWith, type Files } from "@/lib/scripts/judge";
import { TASKS } from "@/lib/scripts/tasks";

const R = "private/scripts/runs", read = (p: string) => readFileSync(p, "utf8").replace(/\r/g, "");
const cut = (t: string, n: number) => t.split("\nStartpoint: ").slice(0, n + 1).join("\nStartpoint: "), each = (t: string) => t.split("\nStartpoint: ").slice(1).map((p) => `Startpoint: ${p.trimEnd()}\n`);
interface Run { id: string; design: string; dir: string; sta: string; m: string }
const runs: Run[] = [];
for (const design of readdirSync(R)) for (const tag of existsSync(`${R}/${design}/runs`) ? readdirSync(`${R}/${design}/runs`) : []) { const dir = `${R}/${design}/runs/${tag}`, s = readdirSync(dir).find((x) => /openroad-stapostpnr$/.test(x)); if (s && existsSync(`${dir}/final/metrics.json`)) runs.push({ id: `${design}-${tag}`, design, dir, sta: `${dir}/${s}`, m: read(`${dir}/final/metrics.json`) }); }
const corners = (r: Run) => readdirSync(r.sta).filter((c) => existsSync(`${r.sta}/${c}/max.rpt`)), step = (r: Run, end: string) => `${r.dir}/${readdirSync(r.dir).find((x) => x.endsWith(end))}`;

const pool: Record<string, Record<string, { tag: string; z: string }>> = {}, sample: Record<string, Files> = {};
const put = (task: string, id: string, tag: string, files: Files, isSample = false) => { if (isSample) sample[task] = files; else (pool[task] ??= {})[id] = { tag, z: gzipSync(JSON.stringify(files), { level: 9 }).toString("base64") }; };

for (const r of runs) {
  const first = r.id === "fifo-r1";
  for (const c of ["nom_ss_100C_1v60", "max_ss_100C_1v60", "nom_tt_025C_1v80"]) { const f = { "setup.rpt": cut(read(`${r.sta}/${c}/max.rpt`), 60) }, [n, bad] = WANT.failing(f).match(/\d+/g)!.map(Number), tag = bad === 0 ? "none" : bad === n ? "all" : "some", own = r.id === "uart-r1" && c === "nom_ss_100C_1v60"; if (own || Object.values(pool.failing ?? {}).filter((x) => x.tag === tag).length < 9) put("failing", `${r.id}:${c}`, tag, f, own); }
  const nine: Files = {}; for (const c of corners(r)) { nine[`sta/${c}/setup.rpt`] = cut(read(`${r.sta}/${c}/max.rpt`), 10); nine[`sta/${c}/hold.rpt`] = cut(read(`${r.sta}/${c}/min.rpt`), 10); } put("corners", r.id, / -\d/.test(WANT.corners(nine).split("\n")[0]) ? "fails" : "meets", nine, first);
  for (const [c, k] of [["nom_ss_100C_1v60", "max"], ["max_ff_n40C_1v95", "min"], ["nom_tt_025C_1v80", "max"]] as const) { const p = each(read(`${r.sta}/${c}/${k}.rpt`)).filter((x) => /\/CLK /.test(x.split("data arrival")[0])); for (const i of first ? [0] : [2, 29]) if (p[i]) { const f = { "path.rpt": p[i] }, early = f["path.rpt"].replace(/^((?: *\d+ +[\d.]+)? +[\d.]+ +)(-?[\d.]+)( +-?[\d.]+ [v^] )/gm, (_, x: string, took: string, y: string) => `${x}${Number(took).toFixed(1)}${y}`); put("where", `${r.id}:${c}:${k}:${i}`, wrongWith(WANT.where({ "path.rpt": early }), WANT.where(f)) ? "rounding shows" : "plain", f, first && k === "max" && c.includes("ss")); } }
  const steps: Files = {}; for (const d of readdirSync(r.dir)) if (existsSync(`${r.dir}/${d}/runtime.txt`)) steps[`steps/${d}/runtime.txt`] = read(`${r.dir}/${d}/runtime.txt`); put("steps", r.id, Object.values(steps).some((t) => !t.startsWith("00:00")) ? "over a minute" : "quick", steps, first);
  const stat = { "stat.rpt": read(`${step(r, "-yosys-synthesis")}/reports/stat.rpt`) }, naive = WANT.area({ "stat.rpt": stat["stat.rpt"].replace(/(sky130_fd_sc_hd__\w+)_(\d+)/g, "$1x$2_1") }).replace(/x\d+/g, ""); put("area", r.id, naive === WANT.area(stat) ? "one size" : "sizes", stat, first);
  const csv = read(`${step(r, "-openroad-irdropreport")}/net-VPWR.csv`), without = (what: RegExp) => WANT.drop({ "voltage.csv": csv.replace(what, "\nX$1") }) === WANT.drop({ "voltage.csv": csv }); put("drop", r.id, without(/\n(PHY_)/g) ? "plain" : "an edge is lowest", { "voltage.csv": csv }, first);
}
for (const a of runs) for (const b of runs) if (a !== b) { const f = { "before.json": a.m, "after.json": b.m }, w = WANT.compare(f), tag = w === "no change" ? "none" : w.includes("broken") && w.includes("fixed") ? "both" : w.includes("broken") ? "broken" : "fixed", n = Object.values(pool.compare ?? {}).filter((x) => x.tag === tag).length, own = a.id === "fifo-r1" && b.id === "fifo-r3"; if (own || n < 7) put("compare", `${a.id}:${b.id}`, tag, f, own); }
for (const d of new Set(runs.map((r) => r.design))) for (const v of readdirSync(`${R}/${d}`).filter((x) => /^wave-\d+\.vcd$/.test(x))) { const f = { "wave.vcd": read(`${R}/${d}/${v}`) }, by = [...f["wave.vcd"].matchAll(/^\s*\$var\s+\w+\s+1\s+\S+\s+(\w+)/gm)].map((m) => m[1]), n = new Map(WANT.wave(f).split("\n").map((l) => l.split(" ") as [string, string])), asWritten = by.sort((a, b) => Number(n.get(b)) - Number(n.get(a))).map((x) => `${x} ${n.get(x)}`).join("\n"); put("wave", `${d}:${v}`, asWritten === WANT.wave(f) ? "in order" : "equal ones out of order", f, d === "fifo" && v === "wave-1.vcd"); }

for (const t of TASKS) { if (!sample[t.id]) throw new Error(`no sample for ${t.id}`); writeFileSync(`public/scripts/${t.id}.json`, JSON.stringify({ files: sample[t.id], prints: WANT[t.id](sample[t.id]) })); const l = Object.values(pool[t.id]), tags = [...new Set(l.map((x) => x.tag))].map((g) => `${g} ${l.filter((x) => x.tag === g).length}`); console.log(t.id.padEnd(8), `${l.length} hidden`.padEnd(11), `${Math.round(l.reduce((a, x) => a + x.z.length, 0) / l.length / 1000)} kB each`.padEnd(13), tags.join(", ").padEnd(40), "|", WANT[t.id](sample[t.id]).replace(/\n/g, " / ").slice(0, 120)); }
writeFileSync("lib/scripts/pool.json", JSON.stringify(pool)); console.log(runs.length, "runs;", (JSON.stringify(pool).length / 1e6).toFixed(1), "MB of hidden files");
