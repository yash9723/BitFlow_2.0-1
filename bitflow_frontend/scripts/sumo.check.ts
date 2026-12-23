/**
 * scripts/sumo.check.ts — Gate Sumo (lib/sumo/): the sine table is right and whole, both robots always move at once, swapping
 * their sides turns a bout round and changes nothing else, a replay from the motor commands alone is the bout to the last
 * digit, gates drive a robot as its Verilog says, BitFlow's own robots are what they claim, and entries that aren't robots
 * are refused with a reason. With YOWASP_YOSYS set it also synthesizes the starter and the bad entries.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import type { BoardNetlist } from "../lib/gate-sim";
import { HOUSE } from "../lib/sumo/house";
import { NEARER, POINTS, RING, ROBOT, SIN, STARTS, TICKS, bout, isOut, line, motors, pack, replay, sense, step, turned, type Ending, type Pilot } from "../lib/sumo/ring";
import { CLASSES, FF_WEIGHT, STARTER, classFor, fight, looksOf, match, packNet, pilot, portProblem, robotFrom, startProblem, unpackNet, type Robot } from "../lib/sumo/robot";
import { synthesize } from "../lib/synth/run";

// ── Whole numbers ──
assert.equal(SIN.length, 4096);
SIN.forEach((v, i) => { assert.ok(Math.abs(v - 16384 * Math.sin((i / 4096) * 2 * Math.PI)) < 0.51, `sin ${i}`); assert.equal(SIN[(i + 2048) % 4096] + v, 0, "half a turn on is the exact opposite"); });
assert.equal(createHash("sha256").update(Buffer.from(SIN.buffer)).digest("hex").slice(0, 16), "251d494fdca78214", "the sine table changed: raise RULES");
for (let l = -8; l < 8; l++) for (let r = -8; r < 8; r++) { assert.deepEqual(motors(pack(l, r)), [l, r]); assert.ok(pack(l, r) >= 0 && pack(l, r) < 256); }

// ── Robots that do anything at all ──
let seed = 1; const rnd = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n; };
/** A pilot from a random table, with a little memory. */
function wild(id: number): () => Pilot {
  seed = id * 7919 + 1; const t = Array.from({ length: 256 }, () => pack(rnd(15) - 7, rnd(15) - 7)), next = Array.from({ length: 256 }, () => rnd(4));
  return () => { let m = 0; return (s) => { const k = (m << 6) | ((s.rim & 12 ? 1 : 0) << 5) | ((s.rim & 3 ? 1 : 0) << 4) | ((s.ahead ? 1 : 0) << 3) | ((s.left ? 1 : 0) << 2) | ((s.right ? 1 : 0) << 1) | (s.ahead === 7 ? 1 : 0); m = next[k]; return t[k]; }; };
}
const seen: Record<string, number> = {}, digest = createHash("sha256");
for (let i = 0; i < 334; i++) for (let s = 0; s < STARTS.length; s++) {
  const a = wild(i), b = wild(i + 1000), one = bout(s, a(), b()), two = bout(s, b(), a());
  assert.equal(two.ending, turned(one.ending), `bout ${i}/${s}: sides swapped`); assert.equal(two.ticks, one.ticks);
  assert.deepEqual([two.tapes[1], two.tapes[0]], one.tapes, "each robot does the same from the other side");
  const film = replay(s, one.tapes[0], one.tapes[1]), back = replay(s, one.tapes[1], one.tapes[0]), last = film[film.length - 1];
  assert.equal(film.length, one.ticks + 1);
  film.forEach(([p, q], t) => { const [q2, p2] = back[t]; assert.ok(p.x === -p2.x && p.y === -p2.y && q.x === -q2.x && q.y === -q2.y, `bout ${i}/${s} tick ${t}: turned round the middle`); assert.deepEqual([p.senses, q.senses], [p2.senses, q2.senses]); });
  for (const m of [last[0], last[1]]) for (const v of [m.x * 256, m.y * 256]) assert.ok(Number.isInteger(v), "whole numbers");
  const far = (m: { x: number; y: number }) => Math.hypot(m.x, m.y), [oa, ob] = [far(last[0]) > RING, far(last[1]) > RING];
  if (one.ending === "W" || one.ending === "L") assert.ok(oa !== ob && ob === (one.ending === "W")); else if (one.ticks === TICKS && one.ending !== "=") assert.ok((far(last[1]) - far(last[0])) * (one.ending === "w" ? 1 : -1) >= NEARER - 0.1);
  seen[one.ending] = (seen[one.ending] ?? 0) + 1; digest.update(`${one.ending}${one.ticks}`).update(one.tapes[0]).update(one.tapes[1]);
}
assert.ok(["W", "L", "w", "l", "="].every((e) => seen[e] > 5), `every ending happens: ${JSON.stringify(seen)}`);
/** The browser test (e2e/sumo.spec.ts) runs these same 1,002 bouts and must get this too. */
assert.equal(digest.digest("hex").slice(0, 16), "e3ba7a5d776f1671", "bouts changed: raise RULES");

// ── The ring ──
{
  const [a, b] = line(0); assert.deepEqual(sense(a, b), { rim: 0, left: 0, ahead: 6, right: 0 }, "face to face they see each other");
  const [c, d] = line(1); assert.deepEqual(sense(c, d), { rim: 0, left: 0, ahead: 0, right: 0 }, "back to back they don't");
  const [e, f] = line(2); assert.deepEqual(sense(e, f), { rim: 0, left: 0, ahead: 0, right: 0 }, "side on, the other is just out of sight"); assert.ok(sense({ ...e, h: 12000 }, f).right === 6 && sense({ ...f, h: 12000 + 32768 }, e).right === 6, "a small turn, and it's on the right");
  assert.equal(sense({ x: 340 * 256, y: 0, h: 0, vl: 0, vr: 0 }, a).rim, 0b1100, "nose over the rim"); assert.equal(sense({ x: 340 * 256, y: 0, h: 32768, vl: 0, vr: 0 }, a).rim, 0b0011, "tail over it");
  assert.ok(isOut({ x: RING * 256 + 1, y: 0, h: 0, vl: 0, vr: 0 }) && !isOut({ x: RING * 256, y: 0, h: 0, vl: 0, vr: 0 }));
  // Head on, equal pushes hold; a robot that doesn't push back is moved.
  const [p, q] = line(0); for (let t = 0; t < 300; t++) step(p, q, pack(7, 7), pack(7, 7)); assert.equal(p.x, -q.x); assert.ok(Math.abs(q.x - p.x - 2 * ROBOT * 256) <= 2);
  const push = bout(0, () => pack(7, 7), () => pack(0, 0)); assert.equal(push.ending, "W"); assert.ok(push.ticks > 60 && push.ticks < 300);
  assert.equal(bout(1, () => pack(7, 7), () => pack(7, 7)).ending, "=", "both drive off together");
  assert.deepEqual((["W", "w", "=", "l", "L"] as Ending[]).map((x) => POINTS[x]), [3, 1, 0, 0, 0]);
}

// ── Gates at the controls ──
/** motor_l: forwards while nothing is ahead; motor_r: one tick later. By hand, so this needs no Yosys. */
const small: BoardNetlist = {
  ports: { clk: { direction: "input", bits: [2] }, ahead: { direction: "input", bits: [3, 4, 5] }, motor_l: { direction: "output", bits: [6, 6, 6, "0"] }, motor_r: { direction: "output", bits: [7, 7, 7, "0"] } },
  cells: [{ type: "$_OR_", conn: { A: [3], B: [4], Y: [8] } }, { type: "$_NOR_", conn: { A: [8], B: [5], Y: [6] } }, { type: "$_DFF_P_", conn: { C: [2], D: [6], Q: [7] } }],
};
{
  assert.equal(portProblem(small), null); const r = robotFrom(small); assert.ok(r.ok); if (!r.ok) throw 0;
  assert.deepEqual([r.robot.gates, r.robot.ffs, r.robot.weight, r.robot.kind], [2, 1, 2 + FF_WEIGHT, "feather"]);
  const none = { rim: 0, left: 0, ahead: 0, right: 0 }, p = pilot(r.robot.sim(0)); assert.deepEqual([p(none, 1), p(none, 0), p({ ...none, ahead: 4 }, 0), p(none, 0)].map(motors), [[7, 0], [7, 7], [0, 7], [7, 0]]);
  const again = pilot(r.robot.sim(0)); assert.deepEqual(motors(again(none, 1)), [7, 0], "switched off and on again");
  assert.equal(match(r.robot, r.robot), "===", "a robot against itself always ties"); assert.deepEqual(unpackNet(packNet(small)), small);
  const bad = (change: (n: BoardNetlist) => void) => { const n = structuredClone(small); change(n); const x = robotFrom(n); return x.ok ? "" : x.error; };
  assert.match(bad((n) => { n.ports.ahead.bits.pop(); }), /Check ahead \(input, 3 bits\)/); assert.match(bad((n) => { delete n.ports.motor_r; }), /Check motor_r/); assert.match(bad((n) => { n.ports.cheat = { direction: "input", bits: [9] }; }), /no port called cheat/);
  assert.match(bad((n) => { n.cells[2].type = "$_DFF_N_"; }), /rising edge/); assert.match(bad((n) => { n.cells[2].conn.C = [6]; }), /rising edge/); assert.match(bad((n) => { n.cells[0].conn.A = [6]; }), /loop/); assert.match(bad((n) => { n.cells[0].type = "$evil"; }), /can't simulate/);
  assert.match(bad((n) => { n.cells[0].conn.A = ["1);alert(1" as never]; }), /isn't one from Yosys/); assert.match(bad((n) => { for (let i = 0; i < 340; i++) n.cells.push({ type: "$_DFF_P_", conn: { C: [2], D: [6], Q: [100 + i] } }); }), /weighs 2,048 gates/);
}
for (const ok of ["reg a = 0;", "reg [3:0] t = 4'd0, u = 0;", "reg a; wire b = a;", "always @* begin motor_l = 3; end", "reg a; // = 5", "localparam N = 5;"]) assert.equal(startProblem(ok), null, ok);
for (const [no, why] of [["reg a = 1;", /a starts at 1\./], ["output reg signed [3:0] motor_l = 3)", /motor_l starts at 3/], ["reg x = 0, y = 4'b0100;", /y starts at/], ["initial a = 1;", /initial block/]] as const) assert.match(startProblem(no) ?? "", why);
assert.deepEqual([1, 100, 101, 400, 401, 2000, 2001].map(classFor), ["feather", "feather", "middle", "middle", "open", "open", null]);
{ const names = new Set(Array.from({ length: 500 }, (_, i) => looksOf(`bot${i}`).name)); assert.ok(names.size > 300); assert.deepEqual(looksOf("abc"), looksOf("abc")); }

// ── BitFlow's own ──
const house = HOUSE.map((h) => { const r = robotFrom(unpackNet(h.net)); assert.ok(r.ok, h.id); if (!r.ok) throw 0; assert.deepEqual([r.robot.gates, r.robot.ffs, r.robot.weight], [h.gates, h.ffs, h.weight], h.id); assert.ok(h.weight <= CLASSES.find((c) => c.id === h.kind)!.limit); return [h, r.robot] as const; });
assert.ok(CLASSES.every((c) => HOUSE.some((h) => h.kind === c.id)), "someone to fight in every class"); assert.ok(!/module|always|assign/.test(JSON.stringify(HOUSE)), "gates only, never Verilog");
const results = house.map(([, a]) => house.map(([, b]) => match(a, b))); results.forEach((r, i) => r.forEach((e, j) => assert.equal(e, [...results[j][i]].map((x) => turned(x as Ending)).join(""))));
assert.equal(createHash("sha256").update(JSON.stringify(results)).digest("hex").slice(0, 16), "31e61febec3ebca2", "results between BitFlow's robots changed: raise RULES");
{ const t0 = performance.now(); let n = 0; for (const [, a] of house) for (const [, b] of house) { fight(0, a, b); n++; } console.log(`sumo: 1,002 bouts mirror and replay exactly (${Object.entries(seen).map(([e, c]) => `${c} ${e}`).join(", ")}); a bout between gates takes ${((performance.now() - t0) / n).toFixed(1)} ms`); }

// ── Through Yosys ──
async function synthesized() {
  if (!process.env.YOWASP_YOSYS) return console.log("sumo entries: skipped (set YOWASP_YOSYS)");
  const { runYosys } = await import(pathToFileURL(process.env.YOWASP_YOSYS).href);
  const build = async (code: string): Promise<Robot | string> => { const n: any = await synthesize(runYosys, "gates", code); if (!n.ok) return `Yosys: ${n.error}`; const r = robotFrom(n); return r.ok ? r.robot : r.error; };
  const start = await build(STARTER); assert.ok(typeof start !== "string", String(start)); if (typeof start === "string") return;
  assert.equal(start.kind, "feather"); assert.equal(match(start, house.find(([h]) => h.id === "house-pushover")![1]), "WWW", "the starter beats Pushover");
  // It does in the ring what its Verilog says, for everything it can see.
  const p = pilot(start.sim(0)); for (let rim = 0; rim < 16; rim++) for (let ahead = 0; ahead < 8; ahead++) assert.deepEqual(motors(p({ rim, left: 0, ahead, right: 0 }, 0)), rim & 12 ? [-7, -4] : ahead ? [7, 7] : [3, -3]);
  const mod = (body: string, ports = "input clk, input rst, input [3:0] rim, input [2:0] ahead, output reg signed [3:0] motor_l, output reg signed [3:0] motor_r") => `module sumo (${ports}); ${body} endmodule`;
  const refused: [string, string, RegExp][] = [
    ["a typo", mod("always @* begin motor_l = 1 motor_r = 2; end"), /Yosys/], ["another module on top", "module robot (input clk, output [3:0] motor_l, motor_r); assign motor_l = 1, motor_r = 1; endmodule module sumo; robot r (); endmodule", /ports don't match/],
    ["a narrow motor", mod("always @* begin motor_l = 1; motor_r = 1; end", "output reg [2:0] motor_l, output reg [3:0] motor_r"), /motor_l \(output, 4 bits\)/], ["an extra eye", mod("assign motor_l = {4{behind}}, motor_r = 1;", "input behind, output [3:0] motor_l, output [3:0] motor_r"), /no port called behind/],
    ["the falling edge", mod("always @(negedge clk) begin motor_l <= motor_l + 1; motor_r <= 1; end"), /rising edge/], ["a gated clock", mod("always @(posedge (clk & ahead[0])) begin motor_l <= motor_l + 1; motor_r <= 1; end"), /rising edge/],
    ["a loop", mod("wire a, b; assign a = ~b & rim[0], b = ~a & rim[1]; always @* begin motor_l = {4{a}}; motor_r = {4{b}}; end"), /loop/], ["a latch", mod("always @* begin motor_r = 1; if (rim[0]) motor_l = ahead; end"), /./],
    ["far too heavy", mod("reg [511:0] m; always @(posedge clk) begin m <= {m[510:0], ^m ^ rim[0]}; motor_l <= m[3:0]; motor_r <= m[511:508]; end"), /weighs .* gates/], ["motors left out", mod("", "input clk, output [3:0] motor_l"), /motor_r/],
  ];
  for (const [what, code, why] of refused) { const r = await build(code); assert.ok(typeof r === "string" && why.test(r), `${what}: ${typeof r === "string" ? r : `accepted at ${r.weight}`}`); }
  console.log(`sumo entries: the starter weighs ${start.weight} gates and beats Pushover; ${refused.length} bad entries refused`);
}
synthesized().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
