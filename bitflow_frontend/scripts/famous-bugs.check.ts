/**
 * scripts/famous-bugs.check.ts — /famous-bugs says things about real machines, so this holds it to what those machines did.
 *   the divider: wrong answers real Pentiums gave, the 23 divisors one got wrong in 1994, the 16 gaps found under a microscope, and right otherwise
 *   the switch:  one cover in four, the odds NASA's engineer gives
 *   the stories: every fact has a source
 *   npx tsx scripts/famous-bugs.check.ts            and with --live, every source is opened again to look for the words behind each fact
 *   BUGS_SIM=1                                      also runs the Verilog divider people are shown beside this one (needs iverilog)
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BENCHES } from "@/lib/bugs/benches";
import { CASES, READ, homeOf } from "@/lib/bugs/cases";
import { cell, COLUMNS, divide, KNOWN, print, reach, same, whole } from "@/lib/bugs/srt";
import { lost, wake } from "@/lib/bugs/switch";
import { CHALLENGES, challengeById } from "@/lib/heist/challenges";

const says = (a: bigint, b: bigint) => divide(a, b).says;
// ── What real Pentiums said ───────────────────────────────────────────────────
assert.equal(says(4195835n, 3145727n), "1.33373906890203759");                                     // Coe, 1994; Wikipedia: 1.333739068902037589
assert.equal(divide(4195835n, 3145727n).right, "1.33382044913624100");
assert.equal(divide(4195835n, 3145727n).hole, 8, "the ninth step, the soonest it can happen (Edelman, section 7)");
assert.ok(says(5505001n, 294911n).startsWith("18.66600092909"), "published as 18.66600093");
const off = (d: { says: string; right: string }) => Math.abs(Number(d.says) - Number(d.right));
assert.equal(off(divide(14909255n, 11009918n)).toExponential(2), "4.65e-5", "Pratt's worst single-precision error");
// Nicely's letter: 824633702441 x (1 / 824633702441) came out as 0.999999996274709702.
const [m, e] = says(1n, 824633702441n).replace(".", "").split("e").map(Number); assert.equal(e, -12);
assert.ok(Math.abs((m / 1e17) * 0.824633702441 - 0.999999996274709702) < 1e-15, "Nicely's product");
// Andreas Kaiser's list: 25,000,000,000 random numbers on a Pentium, and the ones it divided wrong.
const KAISER = "3221224323 12884897291 206158356633 824633702441 1443107810341 6597069619549 9895574626641 13194134824767 13194134826115 13194134827143 13194134827457 13194138356107 13194139238995 26388269649885 26388269650425 26388269651561 26388276711601 26388276712811 52776539295213 52776539301125 52776539301653 52776539307823 52776553426399".split(" ").map(BigInt);
for (const n of KAISER) { const d = divide(1n, n); assert.ok(d.hole >= 0 && d.says !== d.right, `1/${n} was wrong on a real Pentium`); }

// ── The table ─────────────────────────────────────────────────────────────────
const gaps = COLUMNS.flatMap((D) => Array.from({ length: 64 }, (_, P) => P).filter((P) => P < reach(D) && 3 * P >= 2 * (D + 1) && cell(P, D) === 0).map((P) => [D, P]));
assert.equal(gaps.length, 16, "16 gaps, one a column, as Shirriff counted on the chip"); assert.equal(new Set(gaps.map(([D]) => D)).size, 16);
assert.deepEqual(gaps.filter(([D]) => [17, 20, 23, 26, 29].includes(D)).map(([D, P]) => 8 * (D + 1) / 3 / 16 - 1 / 8 - P / 8), [0, 0, 0, 0, 0], "the five that can be reached are where Edelman puts them");
for (const D of COLUMNS) for (let P = -64; P < 64; P++) { const q = cell(P, D); if (q === 0) continue; for (const p of [P / 8, P / 8 + 0.2499]) for (const d of [D / 16, (D + 0.999) / 16]) if (Math.abs(p) <= (8 / 3) * d) assert.ok(Math.abs(p - q * d) <= (2 / 3) * d + 1e-9, `row ${P / 8}, column ${D}/16: ${q} keeps the remainder in reach`); }

// ── Right whenever it doesn't meet a gap ──────────────────────────────────────
let seed = 1994; const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n, big = () => BigInt(rnd(2 ** 30)) * BigInt(1 + rnd(2 ** 20)) + 1n;
for (let k = 0; k < 20_000; k++) { const a = big(), b = big(), d = divide(a, b); assert.equal(d.says === d.right, d.hole < 0, `${a}/${b}`); }
for (let k = 0; k < 20_000; k++) { const a = big(), b = big(), v = Number(a) / Number(b); assert.ok(Math.abs(Number(print(a, b)) / v - 1) < 1e-15, `${a}/${b} printed`); }
assert.equal(print(1n, 3n), "0.333333333333333333"); assert.equal(print(10n ** 17n, 1n), "1.00000000000000000e17"); assert.equal(print(1n, 1n), "1.00000000000000000"); assert.equal(print(999999999999999999n, 1000000000000000000n), "0.999999999999999999");
assert.equal(whole("4,195 835"), 4195835n); for (const t of ["", "1.5", "-3", "0", "9".repeat(19), "ten"]) assert.equal(typeof whole(t), "string", t);
assert.ok(same(8391670n, 3145727n, 4195835n, 3145727n) && !same(4195835n, 3145727n, 4195837n, 3145727n)); assert.ok(KNOWN.every((k) => divide(k.a, k.b).hole >= 0), "every example goes wrong");

// ── The switch ────────────────────────────────────────────────────────────────
let gone = 0; const N = 40_000, coin = () => rnd(1_000_003) / 1_000_003; for (let k = 0; k < N; k++) if (lost(wake(true, coin))) gone++;
assert.ok(Math.abs(gone / N - 1 / 4) < 0.01, `one in four, got ${gone / N}`); assert.ok(!lost(wake(false, coin)), "straight after switching off, it wakes up as it did before");

// ── The stories ───────────────────────────────────────────────────────────────
for (const c of CASES) {
  assert.ok(BENCHES[c.slug] && c.steps.some((s) => s.id === c.design), `${c.slug}: a design and its testbench`);
  for (const [i, line] of BENCHES[c.slug].testbench.split("\n").entries()) assert.equal(line.split('"').length % 2, 1, `${c.slug}'s testbench, line ${i + 1}: a string isn't closed: ${line}`);
  c.steps.forEach((s, i) => { assert.equal(challengeById(s.id)?.season, 0, `${s.id} is a step`); assert.equal(homeOf(s.id), `/famous-bugs/${c.slug}?step=${i + 1}`); });
  for (const p of c.story) { assert.match(p.from.url, /^https:\/\//); assert.ok(p.seen.length, `${c.slug}: the words behind "${p.text.slice(0, 40)}"`); }
}
assert.equal(new Set(CASES.flatMap((c) => c.steps.map((s) => s.id))).size, CHALLENGES.filter((c) => c.season === 0).length, "every step is on a page");
assert.ok(!/\b(the only|the first ever|open.source)\b/i.test(JSON.stringify(CASES)), "no claim we can't show");
assert.ok(challengeById("bug-pentium-find")!.hints[0].text.includes(`3145727 is ${(3145727).toString(2)} in binary`)); assert.match((3145727).toString(2).slice(5), /^1{6}/);
if (process.argv.includes("--live")) void (async () => {
  const squash = (t: string) => t.toLowerCase().replace(/[^a-z0-9$]/g, ""), pages = new Map<string, string>(); let look = 0;
  for (const p of CASES.flatMap((c) => c.story)) {
    if (p.from.byHand) continue;
    if (!pages.has(p.from.url)) pages.set(p.from.url, squash((await fetch(p.from.url, { headers: { "user-agent": "Mozilla/5.0" } }).then((r) => (r.ok ? r.text() : "")).catch(() => "")).replace(/<(script|style)\b[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/&[a-z0-9#]+;/gi, " ")));
    for (const words of p.seen) if (!pages.get(p.from.url)!.includes(squash(words))) { look++; console.log(`not on the page: "${words}" (${p.from.url})`); }
  }
  console.log(look ? `${look} things to look at by hand` : `every word found, on ${pages.size} pages (read ${READ})`); console.log("to read by hand:", [...new Set(CASES.flatMap((c) => c.story).filter((p) => p.from.byHand).map((p) => p.from.url))].join(" ")); if (look) process.exitCode = 1;
})();
console.log(`famous bugs: ${KAISER.length} of ${KAISER.length} divisors a real Pentium got wrong, ${gaps.length} gaps, 20,000 other divisions right`);

// ── The Verilog people read, run ──────────────────────────────────────────────
if (process.env.BUGS_SIM === "1") {
  const shell = process.platform === "win32", run = (design: string, bench: string) => {
    const dir = mkdtempSync(join(tmpdir(), "bugs-"));
    try {
      writeFileSync(join(dir, "d.v"), design); writeFileSync(join(dir, "t.v"), bench);
      const c = spawnSync(process.env.BUGS_IVERILOG || "iverilog", ["-g2012", "-o", "sim", "d.v", "t.v"], { cwd: dir, encoding: "utf8", shell }); assert.equal(c.status, 0, `iverilog: ${c.error ?? c.stderr}`);
      const r = spawnSync(process.env.BUGS_VVP || "vvp", ["sim"], { cwd: dir, encoding: "utf8", shell }); assert.equal(r.status, 0, `vvp: ${r.error ?? r.stderr}`); return r.stdout;
    } finally { rmSync(dir, { recursive: true, force: true }); }
  };
  const divider = challengeById("bug-pentium-fix")!.source, box = challengeById("bug-wire-reset")!.source;
  const said = run(divider, BENCHES["pentium-division"].testbench); assert.match(said, /step  1: row  1\.000, digit  1/, "4195835 is 1.0004 with its point moved up"); assert.match(said, /4195835 \/ 3145727 = 1\.3337390/); assert.match(said, /step  9: row  3\.875, digit  0   <- it had to be 2/); assert.match(said, /it should be        1\.33382045/);
  const on = run(box, BENCHES["wire-telescope"].testbench); assert.match(on, /just switched on: +relay=x vent=x cover=x/); assert.match(on, /7 milliseconds later: relay=x/); assert.match(on, /first few ticks: +relay=0 vent=0 cover=0/); assert.match(on, /vent fired: +relay=1 vent=1 cover=0/);
  // The picture's divider is 71 bits wide and the Verilog 28, so their steps can differ; their answers may not.
  const pairs = KNOWN.filter((k) => k.b < 2n ** 24n).map((k) => [Number(k.a), Number(k.b)]); for (let k = 0; k < 4_000; k++) pairs.push([1 + rnd(2 ** 24 - 1), 1 + rnd(2 ** 24 - 1)]);
  const up = (n: number) => { let e = 0; while (n < 2 ** 23) { n *= 2; e++; } return [n, e] as const; };
  const bench = `module tb; reg clk = 0, start = 0; reg [23:0] a, b; wire [4:0] step; wire done; wire signed [6:0] p8; wire signed [2:0] q; wire signed [31:0] quotient; srt_div dut(clk, start, a, b, step, done, p8, q, quotient); always #5 clk = ~clk;
    reg [47:0] m [0:${pairs.length - 1}]; integer i; initial begin ${pairs.map(([x, y], i) => `m[${i}] = 48'd${BigInt(up(x)[0]) * 2n ** 24n + BigInt(up(y)[0])};`).join("\n")}
    for (i = 0; i < ${pairs.length}; i = i + 1) begin {a, b} = m[i]; @(negedge clk) start = 1; @(negedge clk) start = 0; @(posedge done); #1 $display("%0d", quotient); end $finish; end endmodule`;
  const out = (run(divider, bench).match(/^-?\d+$/gm) ?? []).map(Number); assert.equal(out.length, pairs.length); let wrong = 0;
  pairs.forEach(([x, y], i) => { const v = (out[i] / 4 ** 13) * 2 ** (up(y)[1] - up(x)[1]), d = divide(BigInt(x), BigInt(y)); if (d.hole >= 0) wrong++; assert.ok(Math.abs(v / Number(d.says) - 1) < 1.2e-7, `${x} / ${y}: Verilog ${v}, picture ${d.says}`); });
  assert.ok(wrong >= 2); console.log(`famous bugs: the Verilog divider and the picture agree on ${pairs.length} divisions, ${wrong} of them wrong`);
}
