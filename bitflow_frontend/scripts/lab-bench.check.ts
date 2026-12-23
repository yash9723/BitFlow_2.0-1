/**
 * scripts/lab-bench.check.ts — benches of your own (lib/lab/bench.ts, layout.ts): what may be saved, wiring mistakes in words,
 * room on the table. With YOWASP_YOSYS=<path to @yowasp/yosys> (npm run check sets it in CI) every ready-made bench is
 * synthesized and run. Run: npx tsx scripts/lab-bench.check.ts
 */
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { LabEngine } from "../lib/lab/engine";
import { BENCHES } from "../lib/lab/benches";
import { CLOCKS, MAX_PARTS, addPart, headerPorts, parseBench, portsOf, setupOf, wiringProblems, type Bench } from "../lib/lab/bench";
import { SIZE, arrange, findSpot, fits, type ModuleKind } from "../lib/lab/layout";
import { withParams } from "../lib/lab/run";
import { synthesize, type RunYosys } from "../lib/synth/run";
import type { BoardNetlist } from "../lib/gate-sim";

const ports = (o: Record<string, [string, number]>) => Object.fromEntries(Object.entries(o).map(([n, [direction, w]]) => [n, { direction, bits: Array(w).fill(0) }]));
const P = ports({ clk: ["input", 1], knob: ["input", 8], btn: ["input", 2], led: ["output", 6], vga_hs: ["output", 1], vga_vs: ["output", 1], vga_rgb: ["output", 6], spare: ["input", 4] });
const empty: Bench = { name: "b", code: "module lab; endmodule", hz: 1000, parts: [], probes: [], trigger: null };

// ── Saved benches ──
for (const b of BENCHES) { const back = parseBench(JSON.stringify(b)); assert.equal(typeof back, "object", `${b.slug}: ${back}`); assert.deepEqual((back as Bench).parts, b.parts, `${b.slug} survives a save`); assert.deepEqual((back as Bench).trigger, b.trigger); }
const bad = (change: object, why: RegExp) => assert.match(String(parseBench(JSON.stringify({ ...empty, ...change }))), why);
assert.match(String(parseBench("nope")), /saved bench/); bad({ code: 3 }, /saved bench/); bad({ code: "x".repeat(70_000) }, /64 KB/); bad({ hz: 5 }, /clock/);
const knob = { id: "knob", kind: "knob", x: 0, z: -6, pins: {} };
bad({ parts: Array.from({ length: MAX_PARTS + 1 }, (_, i) => ({ ...knob, id: `k${i}` })) }, /at most/); bad({ parts: [knob, knob] }, /doesn't know/); bad({ parts: [{ ...knob, kind: "leds" }] }, /doesn't know/); bad({ parts: [{ ...knob, id: "leds" }] }, /doesn't know/);
bad({ parts: [{ ...knob, id: "<b>" }] }, /doesn't know/); bad({ parts: [{ ...knob, x: 99 }] }, /off the table/); bad({ parts: [{ ...knob, x: null }] }, /off the table/); bad({ parts: [{ ...knob, pins: { knob: "a;b" } }] }, /nowhere/);
bad({ parts: [{ ...knob, id: "a", kind: "screen" }, { ...knob, id: "b", kind: "screen" }] }, /room for one screen/);
assert.deepEqual((parseBench(JSON.stringify({ ...empty, name: "  ", probes: ["a", "b c", 4], trigger: { ref: "a", edge: "sideways" } })) as Bench), { ...empty, name: "My bench", probes: ["a"], trigger: null }, "odd probes and triggers are dropped");

// ── Wiring ──
const say = (kind: ModuleKind, pins: Record<string, string>, more: Bench["parts"] = []) => wiringProblems({ parts: [{ id: kind, kind, x: 0, z: 0, pins }, ...more] }, P).filter((p) => !/stays 0/.test(p.text));
assert.deepEqual(say("screen", { hs: "vga_hs", vs: "vga_vs", rgb: "vga_rgb" }), []); assert.deepEqual(say("knob", { knob: "knob" }), []); assert.deepEqual(say("knob", { knob: "spare[3:0]" }), []);
const first = (kind: ModuleKind, pins: Record<string, string>, level: string, text: RegExp, more?: Bench["parts"]) => { const p = say(kind, pins, more)[0]; assert.equal(p?.level, level, JSON.stringify(p)); assert.match(p.text, text); };
first("buzzer", {}, "note", /buzz isn't wired/); first("buzzer", { buzz: "gone" }, "error", /no port called gone/); first("buzzer", { buzz: "led[9]" }, "error", /only has 6 bits \(0 to 5\)/); first("buzzer", { buzz: "spare" }, "error", /both|listens/);
first("knob", { knob: "led" }, "error", /both drive this wire/); first("knob", { knob: "clk" }, "error", /clock already drives/); first("buzzer", { buzz: "led" }, "note", /lowest one counts/); first("knob", { knob: "btn" }, "error", /both drive btn/);
first("knob", { knob: "spare" }, "error", /both drive spare/, [{ id: "k2", kind: "knob", x: 0, z: 0, pins: { knob: "spare[1:0]" } }]);
assert.deepEqual(say("knob", { knob: "spare[1:0]" }, [{ id: "k2", kind: "knob", x: 0, z: 0, pins: { knob: "spare[3:2]" } }]), [], "different bits of a port may have different drivers");
assert.ok(wiringProblems({ parts: [] }, P).some((p) => /input knob, so it stays 0/.test(p.text)));
assert.deepEqual(headerPorts(P), ["knob", "vga_hs", "vga_vs", "vga_rgb", "spare"]);
assert.deepEqual(setupOf({ parts: [{ id: "knob", kind: "knob", x: 0, z: 0, pins: { knob: "led" } }] }, P).map((p) => [p.id, p.pins]), [["leds", { led: "led" }], ["buttons", { btn: "btn" }], ["knob", {}]], "a wire that can't work isn't made");

// ── Ports read from the code as it's typed ──
const read = portsOf(`module helper(input a, output b); endmodule
  module lab #(parameter CLK_HZ = 27_000_000, W = 4) (input clk, rst, input [7:0] knob, // a comment, with (commas)
    input wire [1:0] btn, output reg [5:0] led = 0, output vga_hs, vga_vs); helper h(.a(clk), .b()); endmodule`)!;
assert.deepEqual(Object.entries(read).map(([n, p]) => [n, p.direction, p.bits.length]), [["clk", "input", 1], ["rst", "input", 1], ["knob", "input", 8], ["btn", "input", 2], ["led", "output", 6], ["vga_hs", "output", 1], ["vga_vs", "output", 1]]);
assert.equal(portsOf("module lab (a, b); input a; output b; endmodule"), null, "an old-style header is read after a run"); assert.equal(portsOf("module lab #(parameter W = 4) (input [W-1:0] a); endmodule"), null); assert.equal(portsOf("module la"), null);
for (const b of BENCHES) assert.deepEqual(wiringProblems(b, portsOf(b.code)!).filter((p) => p.level === "error"), [], b.slug);

// ── Room ──
let bench = empty;
for (const kind of ["screen", "robot", "keypad", "speaker", "knob", "knob"] as ModuleKind[]) { const p = addPart(bench, kind, P); assert.ok(p, `room for a ${kind}`); assert.ok(fits(kind, p!.x, p!.z, bench.parts), `${kind} touches nothing`); bench = { ...bench, parts: [...bench.parts, p!] }; }
assert.deepEqual(bench.parts.map((p) => p.id), ["screen", "robot", "keypad", "speaker", "knob", "knob2"]);
assert.deepEqual(bench.parts[0].pins, { hs: "vga_hs", vs: "vga_vs", rgb: "vga_rgb" }); assert.deepEqual(bench.parts[4].pins, { knob: "knob" }); assert.deepEqual(bench.parts[5].pins, {}, "a port already taken isn't wired twice");
assert.equal(addPart(bench, "screen", P), null, "one screen"); assert.ok(!fits("knob", 0, 0, []), "not on the board"); const beside = findSpot("knob", bench.parts, { x: 0, z: 0 })!; assert.ok(fits("knob", beside.x, beside.z, bench.parts) && Math.abs(beside.z) < 6, "the nearest free spot");
for (const b of BENCHES) for (const p of b.parts) assert.ok(fits(p.kind, p.x, p.z, b.parts.filter((q) => q !== p)), `${b.slug}: ${p.id} has room`);
const row = arrange((Object.keys(SIZE) as ModuleKind[]).map((kind) => ({ id: kind, kind }))); row.forEach((p, i) => row.slice(0, i).forEach((q) => assert.ok(Math.abs(p.x - q.x) >= (SIZE[p.kind as ModuleKind][0] + SIZE[q.kind as ModuleKind][0]) / 2 || Math.abs(p.z - q.z) >= (SIZE[p.kind as ModuleKind][1] + SIZE[q.kind as ModuleKind][1]) / 2, `${p.id} and ${q.id} overlap`)));
console.log("lab-bench: saves, wiring and room ok");

// ── The ready-made benches, run ──
(async () => {
  if (!process.env.YOWASP_YOSYS) { console.log("lab-bench: set YOWASP_YOSYS to run the ready-made benches"); return; }
  const { runYosys } = (await import(pathToFileURL(process.env.YOWASP_YOSYS).href)) as { runYosys: RunYosys };
  for (const b of BENCHES) {
    const made: any = await synthesize(runYosys, "board", withParams(b.code, { CLK_HZ: b.hz }));
    assert.ok(made.ok, `${b.slug}: ${made.error}`);
    const net = made as BoardNetlist;
    assert.deepEqual(Object.entries(portsOf(b.code)!).map(([n, p]) => [n, p.direction, p.bits.length]).sort(), Object.entries(net.ports).map(([n, p]) => [n, p.direction, p.bits.length]).sort(), `${b.slug}: the ports read from the code are the real ones`);
    const wrong = wiringProblems(b, net.ports as any).filter((p) => p.level === "error"); assert.deepEqual(wrong, [], b.slug);
    const e = new LabEngine(net, b.hz, setupOf(b, net.ports as any));
    assert.ok(CLOCKS.some((c) => c.hz === b.hz)); assert.ok(!e.sim.slow, `${b.slug} runs at full speed`);
    if (b.slug === "robot") e.send("switches", 0b1010);
    if (b.slug === "synth") e.send("knob", 128);
    e.run(Math.ceil(b.hz / 15)); let v: any = e.views();
    if (b.slug === "picture") { assert.equal(v.screen.note, null); assert.equal(v.screen.w, 160); assert.ok(new Set(v.screen.pixels).size > 6, "a colourful picture"); }
    if (b.slug === "synth") { const s: Float32Array = v.speaker.samples; assert.ok(Math.max(...s) > 0.9 && Math.min(...s) < 0.1, "a full wave"); let ups = 0; for (let i = 1; i < s.length; i++) if (s[i - 1] < 0.5 && s[i] >= 0.5) ups++; const hz = ups * 15; assert.ok(hz > 250 && hz < 500, `the knob in the middle sounds at ${hz} Hz`); }
    if (b.slug === "robot") { const x0 = v.robot; e.run(b.hz); v = e.views(); assert.ok(Math.hypot(v.robot.x - x0.x, v.robot.y - x0.y) > 100, "both wheels forwards drives"); }
    if (b.slug === "matrix") assert.equal((v.matrix as number[]).filter((n) => n > 0.5).length, 26, "the smile's 26 dots");
    console.log(`lab-bench: ${b.slug} runs (${e.sim.gates} gates, ${e.sim.ffs} flip-flops)`);
  }
})();
