/**
 * scripts/race.check.ts — the Core League (lib/core/race, race-programs, season): the programs give known answers, the
 * random ones always end, a CPU that is right passes at any number of cycles an instruction, every way of being wrong is
 * caught and blamed on the right instruction, and seasons and scores add up. There is no real CPU here on purpose: this
 * repository is public. The stand-in is the software CPU behind rv_cpu's ports.
 */
import assert from "node:assert/strict";
import type { Sim } from "../lib/core/compile";
import { PartsCore } from "../lib/core/machine";
import { END, MAX_CPI, drive, expected, farProgram, finish, firstWrong, randomProgram, timingWrapper, type Trace } from "../lib/core/race";
import { RACE_PROGRAMS } from "../lib/core/race-programs";
import { BOARDS, HOUSE, WEEKS, counting, programsOf, score, seasonAt } from "../lib/core/season";
import { disasm, immOf } from "../lib/riscv/iss";

type Flaw = { on: (word: number, n: number) => boolean; do: (o: Record<string, number>) => void };
/** rv_cpu in software: `cpi` cycles an instruction, with an optional flaw in what it shows. */
function standIn(cpi: number, flaw?: Flaw): Sim {
  const i = { rst: 0, imem_data: 0, dmem_rdata: 0 } as Record<string, number>, o: Record<string, number> = {}, core = new PartsCore();
  let pc = 0, wait = 0, ran = false, n = 0;
  const quiet = () => { o.wb_en = 0; o.dmem_we = 0; };
  quiet();
  const get: Sim["get"] = {}, set: Sim["set"] = {};
  for (const p of ["imem_addr", "dmem_addr", "dmem_wdata", "dmem_we", "wb_en", "wb_rd", "wb_data"]) get[p] = () => (o[p] ?? 0) >>> 0;
  for (const p of Object.keys(i)) set[p] = (v) => { i[p] = v >>> 0; };
  return {
    set, get, gates: 0, ffs: 0, slow: false, reset() {},
    settle(k) {
      if (k === 0) o.imem_addr = pc;
      if (i.rst || wait) return;
      if (k === 1) o.dmem_addr = (core.reg((i.imem_data >>> 15) & 31) + immOf(i.imem_data)) >>> 0;
      if (k === 2 && !ran) {
        ran = true;
        core.step({ fetch: () => i.imem_data, load: () => i.dmem_rdata, store() {} });
        const r = core.last;
        Object.assign(o, { wb_en: r.wbEn, wb_rd: r.wbRd, wb_data: r.wbData, dmem_we: r.we, dmem_wdata: r.wdata }, r.we ? { dmem_addr: r.addr } : {});
        if (flaw?.on(i.imem_data, n++)) flaw.do(o);
      }
    },
    clock() {
      quiet();
      if (i.rst) { core.reset(); pc = 0; wait = cpi - 1; ran = false; } else if (wait) wait--; else { pc = core.pc; wait = cpi - 1; ran = false; }
    },
  };
}
const run = (cpu: Sim, words: number[], want: Trace) => { const r = drive(cpu, words, want.steps * MAX_CPI); return { r, wrong: firstWrong(r, want) }; };

// ── Known answers ──
const words = Object.fromEntries(RACE_PROGRAMS.map((p) => [p.id, finish(p.src)])), traces = Object.fromEntries(RACE_PROGRAMS.map((p) => [p.id, expected(words[p.id])]));
const memory = (id: string) => { const m = new Map<number, number>(); for (const s of traces[id].stores) m.set(s.key, s.value); return (a: number) => (m.get(a) ?? 0) | 0; };
{
  const sum = memory("sum"), list = Array.from({ length: 200 }, (_, i) => sum(4 * i));
  assert.deepEqual([sum(800), sum(804), sum(808)], [list.reduce((a, b) => (a + b) | 0, 0), Math.min(...list), Math.max(...list)]);
  const sort = memory("sort"), sorted = Array.from({ length: 44 }, (_, i) => sort(4 * i));
  assert.deepEqual(sorted, [...sorted].sort((a, b) => a - b)); assert.ok(new Set(sorted).size > 30);
  const mat = memory("matrix"), at = (base: number, r: number, c: number) => mat(base + 24 * r + 4 * c);
  for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) assert.equal(at(288, r, c), [0, 1, 2, 3, 4, 5].reduce((n, k) => n + at(0, r, k) * at(144, k, c), 0));
  const crc = memory("crc");
  let reg = -1;
  for (let i = 0; i < 36; i++) { reg ^= crc(4 * i); for (let b = 0; b < 32; b++) reg = (reg >>> 1) ^ (reg & 1 ? 0xedb88320 : 0); }
  assert.equal(crc(288), ~reg);
  assert.equal(traces.sieve.stores.at(-2)!.value, 154, "primes below 900");
  assert.equal(memory("fib")(0), 233);
  assert.equal(memory("list")(512), Array.from({ length: 960 }, (_, i) => (((i % 64) << 4) ^ 85)).reduce((a, b) => a + b, 0));
}
for (const p of RACE_PROGRAMS) assert.ok(traces[p.id].steps > 3000 && traces[p.id].steps < 10_500 && traces[p.id].stores.at(-1)!.key === END, `${p.id}: ${traces[p.id].steps} steps`);

// ── Right CPUs pass, whatever their pace; the cycles are the steps times the pace ──
for (let s = 1; s <= 600; s++) { const w = randomProgram(s), want = expected(w, 5000); assert.ok(w.length < 400 && want.steps < 2000); if (s <= 60) { const cpi = 1 + (s % 5), { r, wrong } = run(standIn(cpi), w, want); assert.equal(wrong, null); assert.equal(r.cycles, want.steps * cpi); } }
assert.equal(run(standIn(3), farProgram(), expected(farProgram())).wrong, null);
assert.deepEqual(randomProgram(77), randomProgram(77), "a seed is a program");
for (const p of RACE_PROGRAMS) assert.equal(run(standIn(1), words[p.id], traces[p.id]).wrong, null, p.id);

// ── Wrong ones don't, and the message names the instruction ──
const op = (w: number) => w & 0x7f, f3 = (w: number) => (w >>> 12) & 7;
const flaws: [string, Flaw, RegExp][] = [
  ["a wrong sum now and then", { on: (w, n) => op(w) === 0x33 && f3(w) === 0 && n > 100, do: (o) => { o.wb_data = (o.wb_data + 1) >>> 0; } }, /^(add|sub) /],
  ["the wrong register", { on: (w, n) => op(w) === 0x37 && n > 70, do: (o) => { o.wb_rd ^= 1; } }, /^lui /],
  ["stores that vanish", { on: (w) => op(w) === 0x23, do: (o) => { o.dmem_we = 0; } }, /^sw /],
  ["a store with the wrong word", { on: (w) => op(w) === 0x23, do: (o) => { o.dmem_wdata ^= 1; } }, /^sw /],
  ["branches that write", { on: (w) => op(w) === 0x63, do: (o) => { o.wb_en = 1; o.wb_rd = 3; } }, /./],
];
for (const [what, flaw, blamed] of flaws) {
  let seen = 0;
  for (let s = 900; s < 912; s++) { const w = randomProgram(s), { wrong } = run(standIn(1, flaw), w, expected(w)); if (wrong) { seen++; assert.match(disasm(w[wrong.pc >>> 2], wrong.pc), blamed, what); } }
  assert.ok(seen >= 6, `${what}: caught by ${seen} of 12`);
}
{
  const w = randomProgram(5), want = expected(w), never = run(standIn(MAX_CPI + 1), w, want);
  assert.ok(!never.r.ended && never.wrong, "too slow is not finished");
  assert.equal(run(standIn(1, { on: () => true, do: (o) => { o.wb_en = 0; } }), w, want).wrong?.got, "nothing");
}
assert.equal(expected(randomProgram(3)).jumps.length > 5, true);

// ── The timing setup: four layers of the same gates between address and data, and nothing of ours left dangling ──
assert.match(timingWrapper(), /module league_timing/);
for (const [, hi] of timingWrapper().matchAll(/\[(\d+):/g)) assert.ok(Number(hi) <= 31, "no bit past the word");

// ── Seasons and scores ──
const at = (d: string) => Date.parse(`${d}T00:00:00Z`);
assert.deepEqual(seasonAt(at("2026-12-22")), { id: 1, week: 1, startsAt: "2026-12-21T00:00:00.000Z", endsAt: "2027-02-15T00:00:00.000Z", nextAt: "2026-12-28T00:00:00.000Z" });
assert.deepEqual([seasonAt(at("2027-02-14")).week, seasonAt(at("2027-02-14")).nextAt, seasonAt(at("2027-02-15")).id], [8, null, 2]);
assert.deepEqual([counting(1, at("2026-12-29")), counting(1, at("2027-03-01")), counting(9, at("2027-03-01"))], [2, WEEKS, 0]);
for (const s of [1, 2, 3, 9]) assert.equal(new Set(programsOf(s).map((p) => p.id)).size, 8);
assert.notEqual(programsOf(1)[0].id, programsOf(2)[0].id);
for (const h of HOUSE) assert.deepEqual(Object.keys(h.cycles).sort(), RACE_PROGRAMS.map((p) => p.id).sort());
const [one, multi, pipe] = HOUSE.map((h) => score(h, programsOf(1)));
assert.ok(pipe.time < one.time && one.time < multi.time && one.area < multi.area && multi.area < pipe.area);
for (const p of RACE_PROGRAMS) assert.ok(HOUSE[0].cycles[p.id] === traces[p.id].steps, `one cycle an instruction on ${p.id}`);
assert.equal(score({ cycles: { a: 100 }, mhz: 50, areaUm2: 1e6 }, [{ id: "a" }]).time, 2, "100 cycles at 50 MHz is 2 µs");
assert.equal(score({ cycles: {}, mhz: 50, areaUm2: 1 }, [{ id: "a" }]).time, Infinity, "a program it wasn't timed on");
assert.deepEqual(BOARDS.map((b) => b.id), ["time", "area", "balance"]);
console.log("race ok");
