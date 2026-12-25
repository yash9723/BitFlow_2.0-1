/** lib/bugs/benches.ts — the testbenches that go with a famous bug into the Sandbox (/famous-bugs, "Open it in the Sandbox"). scripts/famous-bugs.check.ts runs both. */
export const BENCHES: Record<string, { file: string; testbench: string }> = {
  "pentium-division": {
    file: "srt_div.v",
    testbench: `\`timescale 1ns/1ps
// Divides 4195835 by 3145727 on the divider, and prints what the table was asked in every step.
module tb;
  reg clk = 0, start = 0;
  reg  [23:0] a, b;
  wire [4:0]  step;
  wire        done;
  wire signed [6:0]  p8;
  wire signed [2:0]  q;
  wire signed [31:0] quotient;
  srt_div dut(clk, start, a, b, step, done, p8, q, quotient);
  always #5 clk = ~clk;

  always @(negedge clk) begin
    #1;
    if (!start && !done) begin
      $write("step %2d: row %6.3f, digit %2d", step + 1, p8 / 8.0, q);
      if (p8 == 31 && q == 0) $write("   <- it had to be 2");
      $write("\\n");
    end
  end

  initial begin
    $dumpfile("dump.vcd"); $dumpvars(0, tb);
    a = 4195835 << 1;            // both moved up until their top bit is set
    b = 3145727 << 2;
    @(negedge clk) start = 1;
    @(negedge clk) start = 0;
    @(posedge done); #1;
    $display("4195835 / 3145727 = %.8f", 2.0 * quotient / 67108864.0);
    $display("it should be        %.8f", 4195835.0 / 3145727.0);
    #20 $finish;
  end
endmodule
`,
  },
  "wire-telescope": {
    file: "pyro_box.v",
    testbench: `\`timescale 1us/1ns
// Switches the box on. The crystal's first tick comes 7 milliseconds later, and until then nobody can say what the outputs are.
module tb;
  reg clk = 0, por_n = 0, valid = 0;
  reg [1:0] cmd = 0;
  wire arm, vent, eject, relay, vent_fet, eject_fet;
  pyro_fpga  fpga(clk, por_n, valid, cmd, arm, vent, eject);
  pyro_board board(por_n, arm, vent, eject, relay, vent_fet, eject_fet);

  initial begin #7000; forever #2.5 clk = ~clk; end        // 200 kHz, once it's running
  task send(input [1:0] c); begin @(negedge clk) valid = 1; cmd = c; @(negedge clk) valid = 0; end endtask

  initial begin
    $dumpfile("dump.vcd"); $dumpvars(0, tb);
    #1    $display("just switched on:     relay=%b vent=%b cover=%b   (x: it could be either)", relay, vent_fet, eject_fet);
    #6998 $display("7 milliseconds later: relay=%b vent=%b cover=%b", relay, vent_fet, eject_fet);
    #21   $display("the first few ticks:  relay=%b vent=%b cover=%b", relay, vent_fet, eject_fet);
    #100 por_n = 1; #50;
    send(1); send(2); #20;
    $display("armed, vent fired:    relay=%b vent=%b cover=%b", relay, vent_fet, eject_fet);
    $finish;
  end
endmodule
`,
  },
};
