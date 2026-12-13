// cli/wave.check.mjs — self-check for the terminal waveform viewer (cli/wave.mjs). Run: node cli/wave.check.mjs
import assert from "node:assert/strict";
import { hex, parseVcd, render, valueAt } from "./wave.mjs";

const VCD = `$timescale 1ns $end
$scope module tb $end
$var reg 1 ! clk $end
$scope module dut $end
$var wire 4 " count [3:0] $end
$var wire 1 ! clk $end
$upscope $end
$upscope $end
$enddefinitions $end
#0
0!
b0 "
#5
1!
#10
0!
b1 "
#15
1!
#20
0!
b1010 "
`;

const v = parseVcd(VCD);
assert.equal(v.timescale, "1ns");
assert.equal(v.end, 20);
assert.deepEqual(v.signals.map((s) => [s.name, s.width]), [["clk", 1], ["dut.count", 4]], "same id listed once, scoped names");
assert.equal(valueAt(v.signals[0], 7), "1");
assert.equal(valueAt(v.signals[1], 19), "1");
assert.equal(hex("1010"), "a");
assert.equal(hex("10x0"), "x");

const lines = render(v, { step: 1, cols: 23, color: false });
assert.equal(lines.length, 3);
assert.match(lines[1], /^clk\s+▁{5}▔{5}▁{5}▔{5}▁{3}$/, lines[1]);
assert.match(lines[2], /│0 {8}│1 {8}│a/, lines[2]);
const withCursor = render(v, { step: 1, cols: 21, cursor: 20, color: false });
assert.match(withCursor.at(-1), /t = 20 \(1ns\).*clk=0.*dut\.count=a/);
console.log("wave: ok");
