/**
 * scripts/wave-day.check.ts — Wave of the Day (lib/wave/): the puzzles never change, each has an answer that costs exactly par, no
 * one-bit puzzle can be done for less (every cheaper line there is gets tried), a try tells no more than how far it got, filling in a
 * truth table without thinking is slow and expensive, and what's shared or sent never holds an answer.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { evaluate, parseExpr } from "../lib/studio/expr";
import { CYCLES, TRIES, againstPar, gates, read, result, shareText, wave, widthsOf, type Puzzle } from "../lib/wave/game";
import { FIRST, GIVEN, PUZZLES, answer, dayOf, isOut, judge, puzzle, today } from "../lib/wave/puzzles";
import { bits, blind, cheapest } from "./wave-solver";

// ── The new operators, as Verilog has them ──
const W = { a: 4, b: 4, s: 1 }, val = (src: string, v: Record<string, number>) => Number(evaluate(parseExpr(src), W, v));
for (const [src, v, want] of [["s ? a : b", { a: 3, b: 9, s: 1 }, 3], ["s ? a : b", { a: 3, b: 9, s: 0 }, 9], ["a == 3 ? 1 : a == 4 ? 2 : 7", { a: 4 }, 2], ["s | a == 3 ? 5 : 6", { s: 0, a: 3 }, 5], ["^a", { a: 7 }, 1], ["^a", { a: 5 }, 0], ["&a", { a: 15 }, 1], ["&a", { a: 14 }, 0], ["|a", { a: 0 }, 0], ["|a", { a: 8 }, 1], ["|(a & b)", { a: 6, b: 4 }, 1], ["a & ^b", { a: 3, b: 1 }, 1], ["~s ? 1 : 2", { s: 0 }, 1], ["s ? a + b : 0", { s: 1, a: 9, b: 9 }, 18]] as const) assert.equal(val(src, v), want, src);
for (const bad of ["s ? a", "s ? a :", "? a : b", "a ?", "s ? : b"]) assert.throws(() => parseExpr(bad), Error, bad);

// ── Prices ──
const cost = (src: string) => gates(parseExpr(src), W);
for (const [src, want] of [["a", 0], ["a[2]", 0], ["3", 0], ["~s", 1], ["!s", 1], ["!a", 4], ["~a", 4], ["a & b", 4], ["a[0] & s", 1], ["a == b", 7], ["a == 3", 7], ["a + 1", 20], ["s ? a : b", 12], ["s ? a + 1 : 0", 32], ["a < b", 16], ["^a", 3], ["|(a & b)", 7], ["s && a", 4], ["a[1:0] ^ b[3:2]", 2], ["s ? ~s : s", 4]] as const) assert.equal(cost(src), want, src);

// ── The list ──
/** The first 91 puzzles. When more are added, add a line here; never change one that's here. */
const LOCKED: [count: number, hash: string][] = [[91, "83dad1d68a217c50"]];
for (const [count, hash] of LOCKED) assert.equal(createHash("sha256").update(JSON.stringify(PUZZLES.slice(0, count))).digest("hex").slice(0, 16), hash, `the first ${count} puzzles must never change`);
assert.equal(PUZZLES.length % 7, 0, "whole weeks, so that Monday stays easy when the list starts again"); assert.equal(new Date(FIRST).getUTCDay(), 1);
let proven = 0; const tries: number[] = [], extra: number[] = [];
PUZZLES.forEach(([, line, par, , y], i) => {
  const n = i + 1, p = puzzle(n), name = `puzzle ${n} (${line})`, want = [...y].map((c) => parseInt(c, 16)), r = read(line, p); assert.ok(r.ok, name); if (!r.ok) return;
  assert.equal(p.kind, i % 7 === 3 || i % 7 === 4 || i % 7 === 6 ? "reg" : "wire", `${name}: memory on Thursday, Friday and Sunday`);
  for (const w of [want, ...p.inputs.map((x) => x.wave)]) assert.equal(w.length, CYCLES, name);
  assert.ok(want.every((v) => v < 2 ** p.width) && p.inputs.every((x) => x.wave.every((v) => v < 2 ** x.width)), name);
  assert.deepEqual(wave(r.expr, p), want, `${name} makes its wave`); assert.equal(r.gates, par, `${name} costs par`);
  const v = judge(n, line); assert.ok(v.ok && v.right === CYCLES && v.gates === par, name); assert.ok(new Set(p.shown).size > 1, `${name}: the start shows y change`);
  if (p.width === 1 && p.inputs.every((x) => x.width === 1)) {
    const off = p.kind === "reg" ? 1 : 0, care = (1 << (CYCLES - off)) - 1, sig = p.inputs.map((x) => bits(x.wave)); if (off) sig.push(bits(want));
    assert.equal(cheapest(sig, bits(want.slice(off)), care), par, `${name}: nothing cheaper does it`); proven++;
    const b = Math.min(blind(p, want, 0), blind(p, want, 1)); tries.push(b); if (b <= TRIES) extra.push(b);
  }
});
tries.sort((a, b) => a - b); assert.ok(tries[tries.length >> 1] >= 4, "not thinking takes four tries or more, half the time");

// ── What a try tells ──
PUZZLES.forEach(([, line, , , y], i) => {
  const n = i + 1, p = puzzle(n), want = [...y].map((c) => parseInt(c, 16));
  for (const guess of ["0", "1", p.inputs[0].name, `~${p.inputs[0].name}`]) {
    const v = judge(n, guess); assert.ok(v.ok); if (!v.ok) continue;
    const r = read(guess, p); if (!r.ok) throw new Error(r.error);
    const got = wave(r.expr, p), miss = got.findIndex((x, t) => x !== want[t]);
    assert.equal(v.right, miss < 0 ? CYCLES : miss); assert.deepEqual(v.y, want.slice(0, Math.max(GIVEN, v.right + 1)), "y up to the first wrong cycle and no further");
  }
  const sent = JSON.stringify(p); assert.ok(!sent.includes(line) || line.length < 4, `puzzle ${n} is sent without its answer`); assert.deepEqual(p.shown, want.slice(0, GIVEN)); assert.ok(!sent.includes(JSON.stringify(want)));
});

// ── Reading a line ──
const wireDay = puzzle(1), regDay = puzzle(4), err = (src: string, p: Puzzle) => { const r = read(src, p); return r.ok ? "" : r.error; };
assert.deepEqual(widthsOf(regDay), { ...Object.fromEntries(regDay.inputs.map((i) => [i.name, i.width])), y: 1 });
for (const same of ["a & ~b", "assign y = a & ~b;", " y = a&~b ", "(a) & ~(b)"]) { const v = judge(1, same); assert.ok(v.ok && v.right === CYCLES, same); }
assert.ok(read("y == a", { ...regDay, inputs: [{ name: "a", width: 1, wave: [] }] }).ok, "== isn't mistaken for y =");
for (const [src, p, why] of [["", wireDay, /Write an expression/], ["a & q", wireDay, /There's no q\. Use a, b\./], ["y & a", wireDay, /y can't use itself today/], ["a &", wireDay, /ends too early/], ["{a, b}", wireDay, /Only ~ &/], ["a << 1", wireDay, /Only ~ &/], ["a[3]", wireDay, /past its width/], ["a".padEnd(130, "&a"), wireDay, /under 120/], ["((((((", wireDay, /ends too early/]] as const) assert.match(err(src, p), why, src);

// ── Days ──
const at = (s: string) => Date.parse(s);
assert.equal(today(at("2026-12-21T00:00:00Z")), 1); assert.equal(today(at("2026-12-27T23:59:59Z")), 7); assert.equal(today(at("2026-12-28T00:00:00Z")), 8); assert.equal(dayOf(8), "2026-12-28");
assert.ok(isOut(1, at("2026-12-23")) && isOut(3, at("2026-12-23")) && !isOut(4, at("2026-12-23")) && !isOut(0) && !isOut(1.5) && !isOut("1"));
assert.equal(answer(3, at("2026-12-23T12:00:00Z")), null, "not on its own day"); assert.equal(answer(2, at("2026-12-23T12:00:00Z")), PUZZLES[1][1]);
assert.deepEqual({ ...puzzle(92), n: 1, day: FIRST }, puzzle(1), "after the last one, from the start");

// ── Sharing ──
const t = [{ text: "a & b", right: 3, gates: 1 }, { text: "a | b", right: CYCLES, gates: 4 }, { text: "a ^ b", right: CYCLES, gates: 2 }], url = "https://bitflowvlsi.com/wave";
assert.deepEqual(result(t), { at: 2, gates: 2 }); assert.equal(result(t.slice(0, 1)), null);
assert.equal(shareText({ n: 5, par: 2 }, t, url), `BitFlow Wave 5: 2/6, 2 gates (par)\n${"🟩".repeat(3)}🟥${"⬛".repeat(12)}\n${"🟩".repeat(16)}\n${"🟩".repeat(16)}\n${url}`);
assert.ok(!/[&|^]/.test(shareText({ n: 5, par: 2 }, t, ""))); assert.match(shareText({ n: 5, par: 2 }, t.slice(0, 1), url), /Wave 5: X\/6\n/); assert.deepEqual([againstPar(3, 3), againstPar(5, 3), againstPar(2, 3)], ["par", "par +2", "1 under par"]);
console.log(`wave-day: ${PUZZLES.length} puzzles locked and solved at par, ${proven} of them proven the cheapest there is; filling in a table without thinking takes ${tries[tries.length >> 1]} tries (at most ${tries[tries.length - 1]})`);
