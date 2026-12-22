/** lib/bench/samples.ts — three public tasks in the format of the private ones: shown on /bench, and used where there is no BENCH_KEY (development, CI). */
import type { BenchTask } from "@/lib/bench/bench";

const CLAMP = "module clamp (input wire [7:0] x, input wire [7:0] top, output wire [7:0] y);\n  assign y = (x > top) ? top : x;\nendmodule";
export const SAMPLES: BenchTask[] = [
  { id: "s1", group: "write", stim: { en: "($urandom % 3) != 0" },
    spec: "Counts to five: `q` goes 0, 1, 2, 3, 4 and then back to 0. It takes one step at each rising edge of `clk` where `en` is 1, and stays as it is where `en` is 0. `rst` at 1 on a rising edge puts it at 0, whatever `en` is.",
    ref: "module five (input wire clk, input wire rst, input wire en, output reg [2:0] q);\n  always @(posedge clk) if (rst) q <= 3'd0; else if (en) q <= (q == 3'd4) ? 3'd0 : q + 3'd1;\nendmodule" },
  { id: "s2", group: "test", spec: "Limits a number. Purely combinational. `y` is `x`, but never more than `top`.", ref: CLAMP,
    mutants: [{ id: "m1", kind: "swap", line: 2, description: "the branches changed places", code: CLAMP.replace("? top : x", "? x : top") }, { id: "m2", kind: "compare", line: 2, description: "'>' became '<'", code: CLAMP.replace("x > top", "x < top") }] },
  { id: "s3", group: "debug", spec: "Remembers the last value. At a rising edge of `clk`: if `rst` is 1, `q` becomes 0; otherwise `q` becomes `d`.",
    ref: "module keep (input wire clk, input wire rst, input wire [3:0] d, output reg [3:0] q);\n  always @(posedge clk) if (rst) q <= 4'd0; else q <= d;\nendmodule", bug: [["else q <= d;", "else q <= ~d;"]] },
];
