/**
 * scripts/debug.check.ts — the time-travel debugger's logic (lib/debug.ts): failure messages get a
 * time, the timeline steps by clock cycle, and "why?" lands on the right line with the right values.
 */
import assert from "node:assert/strict";
import { failTimes, firstX, frameAt, frames, instrumentFails, snapshot, why } from "../lib/debug";
import { parseVcd } from "../lib/vcd-parser";

// ── Failure messages get the simulation time ──
assert.equal(instrumentFails(`$display("FAIL: y=%b", y);`), `$display("@%0t FAIL: y=%b", $time, y);`);
assert.equal(instrumentFails(`$display("FAIL");`), `$display("@%0t FAIL", $time);`);
assert.equal(instrumentFails(`$display ( "ERROR \\"q\\" = %d" , q);`), `$display ( "@%0t ERROR \\"q\\" = %d", $time , q);`);
assert.equal(instrumentFails(`$display("PASS"); $display("FAIL: a"); $display("FAIL: b", x);`),
  `$display("PASS"); $display("@%0t FAIL: a", $time); $display("@%0t FAIL: b", $time, x);`, "several on one line");
assert.equal(instrumentFails(`// $display("FAIL: in a comment");`), `// $display("FAIL: in a comment");`, "comments stay as they are");
assert.equal(instrumentFails(`$display("All tests passed");`), `$display("All tests passed");`);
assert.deepEqual(failTimes("--- Simulating ---\n@25 FAIL: pos3 y=0\nok\n@40 ERROR here\n@7 just a note"),
  [{ time: 25, text: "FAIL: pos3 y=0" }, { time: 40, text: "ERROR here" }]);

// ── A counter that adds 2 instead of 1 ──
const COUNTER = `module counter(input clk, input rst, output reg [3:0] q);
  always @(posedge clk) begin
    if (rst) q <= 0;
    else q <= q + 2;
  end
endmodule`;
const TB = `module tb;
  reg clk = 0, rst = 1;
  wire [3:0] q;
  counter dut(.clk(clk), .rst(rst), .q(q));
  always #5 clk = ~clk;
  initial begin
    #10 rst = 0;
  end
endmodule`;
const VCD = `$timescale 1ns $end
$scope module tb $end
$var reg 1 ! clk $end
$scope module dut $end
$var wire 1 " clk $end
$var wire 1 # rst $end
$var reg 4 $ q $end
$upscope $end
$upscope $end
$enddefinitions $end
#0
0!
0"
1#
bx $
#5
1!
1"
b0 $
#10
0!
0"
0#
#15
1!
1"
b10 $
#20
0!
0"
#25
1!
1"
b100 $
#30
0!
0"
`;
const vcd = parseVcd(VCD, "tb.dut");
const list = frames(vcd);
assert.deepEqual(list.map((f) => [f.edge, f.time]), [[null, 4], [5, 14], [15, 24], [25, 30]], "one frame per clock cycle, read just before the next edge");
assert.equal(frameAt(list, 15), 2);
assert.equal(frameAt(list, 99), 3);
const rows = snapshot(vcd, list, 2);
assert.deepEqual(rows.map((r) => [r.name, r.value, r.changed]), [["rst", "0", false], ["q", "10", true]], "the clock is left out; q changed this cycle");
assert.equal(firstX(vcd, list), null, "the X before reset doesn't count");

const files = [{ name: "design.v", text: COUNTER }, { name: "tb.v", text: TB }];
const q = why(files, vcd, "q", 24);
assert.equal(q.kind, "clocked");
assert.equal(q.line, 4, "the line that ran: the else branch, not the reset");
assert.equal(q.setAt, 15);
assert.equal(q.sampledAt, 14, "a register reads its inputs just before the edge");
assert.deepEqual(q.inputs, [{ name: "q", value: "0" }]);
assert.equal(why(files, vcd, "q", 8).line, 3, "during reset, the reset line");
const rst = why(files, vcd, "rst", 12);
assert.equal(rst.kind, "input", "rst comes from the testbench");
assert.equal(rst.file, "tb.v");

// ── An AND gate, no clock: one frame per change ──
const AND = `module g(input a, input b, output y);
  assign y = a & b;
endmodule`;
const VCD2 = `$timescale 1ns $end
$scope module tb $end
$scope module u $end
$var wire 1 ! a $end
$var wire 1 " b $end
$var wire 1 # y $end
$upscope $end
$upscope $end
$enddefinitions $end
#0
0!
0"
0#
#10
1!
#20
1"
1#
`;
const v2 = parseVcd(VCD2, "tb.u"), l2 = frames(v2);
assert.deepEqual(l2.map((f) => f.time), [9, 19, 20]);
const y = why([{ name: "design.v", text: AND }], v2, "y", 20);
assert.equal(y.kind, "comb");
assert.equal(y.line, 2);
assert.deepEqual(y.inputs, [{ name: "a", value: "1" }, { name: "b", value: "1" }], "a combinational line reads its inputs at the same moment");

// ── X after things were clean ──
const VCD3 = VCD.replace("b100 $", "bx1x0 $");
assert.deepEqual(firstX(parseVcd(VCD3, "tb.dut"), frames(parseVcd(VCD3, "tb.dut"))), { index: 3, names: ["q"] });

console.log("debug: ok");
