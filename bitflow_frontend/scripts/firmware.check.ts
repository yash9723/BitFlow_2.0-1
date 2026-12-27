/**
 * scripts/firmware.check.ts — C on the little computer of /firmware. The compiled programs are the ones their sources say (scripts/make-firmware.ts makes them); each example does what it
 * promises, on a CPU with byte loads and on one without, and with interrupts at every kind of moment; the judge accepts the right answer to every task whatever moments it picks, and says
 * what's wrong with the wrong ones; and nothing but words ever leaves for a CPU that only has words.
 */
import assert from "node:assert/strict";
import { PartsCore } from "@/lib/core/machine";
import { Board, IRQ, RETURN, TICKS, VECTOR, jumpFrom, softLsu, type Event } from "@/lib/firmware/board";
import { EXAMPLES } from "@/lib/firmware/examples";
import examples from "@/lib/firmware/examples.json";
import { imageOf, lineMap, movesStack, type Built } from "@/lib/firmware/image";
import { JUDGED, judge } from "@/lib/firmware/judge";
import { TASKS } from "@/lib/firmware/tasks";
import { immOf } from "@/lib/riscv/iss";
import answers from "./firmware/built.json";
import { BROKEN, RIGHT, WRONG } from "./firmware/programs";
import { kitHash, sourceHash } from "./make-firmware";

type Kept = Omit<Built, "lines"> & { of: string }; const ready = examples as unknown as { kit: string; built: Record<string, Built & { of: string }> }, made = answers as unknown as { kit: string; built: Record<string, Kept> };
assert.equal(ready.kit, kitHash(), "the examples were compiled with today's board.h, start-up code and flags: run scripts/make-firmware.ts"); assert.equal(made.kit, ready.kit);
for (const e of EXAMPLES) { assert.equal(ready.built[e.id].of, sourceHash(e.source), `${e.id} was compiled from this source`); assert.equal(made.built[`bytes/${e.id}`].of, sourceHash(e.source)); }
const words = (b: Pick<Kept, "code">) => new Uint32Array(imageOf({ code: b.code, rom: "" }).code.slice().buffer);
for (const [name, b] of [...Object.entries(ready.built), ...Object.entries(made.built).filter(([n]) => !n.startsWith("bytes/"))]) { const w = words(b); assert.ok(![...w].some((x) => ((x & 0x7f) === 3 || (x & 0x7f) === 0x23) && ((x >>> 12) & 7) !== 2), `${name} only loads and stores words`); assert.ok([...w].includes(RETURN), `${name} has the return the board watches for`); }
for (const pc of [0, 4, 0x14, 0x7fc, 0x3ffc]) { const j = jumpFrom(pc); assert.equal((pc + immOf(j)) | 0, VECTOR); assert.equal((j >>> 7) & 31, 4, "the way back goes into tp"); }

// ── The examples ──
const both = (id: string, events: Event[], seconds: number) => [false, true].map((bytes) => { const b = new Board(imageOf(bytes ? made.built[`bytes/${id}`] : ready.built[id]), new PartsCore(), events, bytes ? softLsu : null); b.run(seconds * TICKS); assert.equal(b.stray, null, `${id} stays in its memory`); return b; });
for (const b of both("glow", [], 1)) { assert.equal(b.text, "Look at the LEDs.\n"); b.glow(); b.run(3000); const a = b.glow(); b.run(3000); assert.ok(new Set(a.map((x) => x.toFixed(1))).size > 3, "many shades at once"); assert.notDeepEqual(a.map((x) => x.toFixed(1)), b.glow().map((x) => x.toFixed(1)), "and they move"); }
{ const text = "Hello, Board 42!\n"; for (const b of both("loud", [...text].map((c, i) => ({ at: 9000 + i * 600 + ((i * 37) % 23), receive: c.charCodeAt(0) })), 2)) { assert.equal(b.text, `Type something and press Enter.\n${text.toUpperCase()}`); assert.equal(b.lost, 0); assert.ok(b.interrupts >= text.length + 7); } }
{ const b = new Board(imageOf(made.built.ends), new PartsCore()); assert.equal(b.run(9000), "ended"); assert.equal(b.text, "Done.\n", "the last byte goes out before the board stops"); }
// Typed all at once, as the page sends a line, and a button in the middle of it: nothing is lost, and the button doesn't wait for the letters.
{ const b = new Board(imageOf(ready.built.loud), new PartsCore()); b.run(3000); b.type([..."hello, board\n"].map((c) => c.charCodeAt(0))); b.happen({ button: 2 }); b.step(); assert.equal(b.load(0x80000004), 2, "the button is there at once"); b.type([..."again\n"].map((c) => c.charCodeAt(0))); b.run(14_000); assert.equal(b.text, "Type something and press Enter.\nHELLO, BOARD\nAGAIN\n"); assert.equal(b.lost, 0); }
for (const b of both("react", [], 0.2)) { while (b.leds !== 255 && b.time < 6 * TICKS) b.step(); assert.equal(b.leds, 255, "the LEDs light up within four seconds"); const t = b.time; while (b.time < t + 0.231 * TICKS) b.step(); b.happen({ button: 4 }); b.run(9000); const ms = Number(/(\d+) ms\. Best/.exec(b.text)?.[1]); assert.ok(Math.abs(ms - 231) <= 2, `it measured ${ms} ms`); b.happen({ button: 0 }); b.run(2000); b.happen({ button: 1 }); b.run(4 * TICKS); b.happen({ button: 0 }); b.run(3000); assert.match(b.text, /Too early!/); }
// The same line of text, with the timer going off at 400 different paces: whatever the moment, nothing is lost or garbled.
{ const say = "abcdefghijklmnop", want = `Type something and press Enter.\n${say.toUpperCase()}`; let hits = 0; for (let k = 0; k < 400; k++) { const b = new Board(imageOf(ready.built.loud), new PartsCore(), [...say].map((c, i) => ({ at: 4000 + k + i * (301 + k), receive: c.charCodeAt(0) }))); b.run(3000); b.store(0x80000014, 97 + k); b.run(4000 + 17 * (301 + k) + 3000); assert.equal(b.text, want, `timer every ${97 + k} ticks`); hits += b.interrupts; } assert.ok(hits > 20_000); console.log(`firmware: ${hits.toLocaleString("en")} interrupts at every kind of moment, and no letter lost`); }
{ const e = EXAMPLES[0], at = lineMap(ready.built.glow), b = new Board(imageOf(ready.built.glow), new PartsCore()), seen = new Set<number>(); b.run(3000); for (let i = 0; i < 4000; i++) { b.step(); seen.add(at(b.core.pc)); } const loop = e.source.split("\n").findIndex((l) => /unsigned now = TIME/.test(l)) + 1; assert.ok(seen.has(loop) && [...seen].every((l) => l === 0 || l >= loop - 1), "the line being run is a line of the loop"); }

// ── The judge ──
assert.deepEqual(TASKS.map((t) => t.id).sort(), [...JUDGED].sort()); assert.deepEqual(TASKS.map((t) => t.n), TASKS.map((_, i) => i + 1)); assert.deepEqual(Object.keys(RIGHT).sort(), [...JUDGED].sort()); let refused = 0;
for (const t of TASKS) {
  for (const x of [...t.say, ...t.hints]) assert.equal(x.split("**").length % 2 + x.split("`").length % 2, 2, `${t.id}: marks are closed`);
  assert.equal(made.built[t.id].of, sourceHash(RIGHT[t.id])); for (let seed = 1; seed <= 25; seed++) { const v = judge(t.id, imageOf(made.built[t.id]), seed); assert.ok(v.ok, `${t.id}, seed ${seed}: ${v.say}`); }
  assert.equal(made.built[`start/${t.id}`].of, sourceHash(t.start)); assert.equal(judge(t.id, imageOf(made.built[`start/${t.id}`]), 7).ok, false, `${t.id}: what it starts with is no answer`);
  assert.equal(movesStack(imageOf(made.built[t.id]).code), t.id === "pause" || t.id === "turns", `${t.id}: whether it has stacks of its own`);
  assert.ok(WRONG[t.id].length >= 3); WRONG[t.id].forEach(([src, says], i) => { const b = made.built[`${t.id}/${i}`]; assert.equal(b.of, sourceHash(src)); for (let seed = 1; seed <= 6; seed++) { const v = judge(t.id, imageOf(b), seed); assert.ok(!v.ok && says.test(v.say), `${t.id}, wrong answer ${i}: ${v.ok ? "accepted" : v.say}`); } refused++; });
}
BROKEN.forEach(([, says], i) => { for (const t of TASKS) { const v = judge(t.id, imageOf(made.built[`broken/${i}`]), 3); assert.ok(!v.ok, `${t.id} refuses a broken program`); if (t.id === "light") assert.match(v.say, says); } });
console.log(`firmware: ${TASKS.length} tasks, ${refused} wrong answers refused with a reason, ${EXAMPLES.length} examples`);
