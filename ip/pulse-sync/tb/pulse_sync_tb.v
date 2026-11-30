`timescale 1ns/1ps
// Sends eight pulses from a 100 MHz domain to a ~71 MHz one and checks every pulse arrives, as exactly one
// clk_b cycle.
module pulse_sync_tb;
  reg  clk_a = 0, clk_b = 0, rst_a_n = 0, rst_b_n = 0, pulse_a = 0;
  wire pulse_b;
  integer sent = 0, got = 0, width = 0, errors = 0, i;

  pulse_sync dut (.clk_a(clk_a), .rst_a_n(rst_a_n), .pulse_a(pulse_a),
                  .clk_b(clk_b), .rst_b_n(rst_b_n), .pulse_b(pulse_b));

  always #5 clk_a = ~clk_a;
  always #7 clk_b = ~clk_b;

  // Seen at clk_b edges: each pulse must be high for one edge only.
  always @(posedge clk_b) begin
    if (pulse_b) begin
      got = got + 1;
      width = width + 1;
      if (width > 1) begin errors = errors + 1; $display("FAIL: pulse_b high for more than one cycle at %0t", $time); end
    end else width = 0;
  end

  initial begin
    $dumpfile("pulse_sync.vcd");
    $dumpvars(0, pulse_sync_tb);
    #23 rst_a_n = 1; rst_b_n = 1;
    for (i = 0; i < 8; i = i + 1) begin
      @(negedge clk_a); pulse_a = 1;
      @(negedge clk_a); pulse_a = 0; sent = sent + 1;
      repeat (6) @(negedge clk_a);
    end
    repeat (10) @(posedge clk_b);
    if (got != sent) begin errors = errors + 1; $display("FAIL: sent %0d pulses, got %0d", sent, got); end
    if (errors == 0) $display("ALL TESTS PASSED");
    $finish;
  end
endmodule
