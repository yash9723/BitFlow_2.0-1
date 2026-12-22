// A stand-in for an AI model in e2e/bench.spec.ts: right on the writing and testing samples, wrong with other names, and it hands a broken module back unchanged.
let asked = "";
for await (const part of process.stdin) asked += part;
const block = (code) => console.log(`<think>module nothing; endmodule</think>Here you are:\n\`\`\`verilog\n${code}\n\`\`\``);
if (asked.startsWith("Write a Verilog testbench")) block(`module tb;
  reg [7:0] x, top; wire [7:0] y; integer i, bad = 0;
  clamp dut (.x(x), .top(top), .y(y));
  initial begin
    for (i = 0; i < 200; i = i + 1) begin x = $random; top = $random; #1 if (y !== ((x > top) ? top : x)) bad = bad + 1; end
    if (bad) $display("FAIL"); else $display("ALL TESTS PASSED");
    $finish;
  end
endmodule`);
else if (asked.startsWith("This Verilog module has a mistake")) block(/```verilog\n([\s\S]*?)```/.exec(asked)[1].trim());
else if (asked.includes("module five")) block("module five (input wire clk, input wire rst, input wire en, output reg [2:0] q);\n  always @(posedge clk) if (rst) q <= 0; else if (en) q <= q == 4 ? 0 : q + 1;\nendmodule");
else block("module unit_x (input wire clk, input wire rst, input wire io_1, output reg [2:0] io_2);\n  always @(posedge clk) if (rst) io_2 <= 0; else if (io_1) io_2 <= io_2 + 1;\nendmodule");
