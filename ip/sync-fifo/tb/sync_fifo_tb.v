`timescale 1ns/1ps
// Fills the FIFO, checks full and that a write when full is ignored, reads everything back in order, checks
// empty and that a read when empty is ignored, then a simultaneous read and write.
module sync_fifo_tb;
  reg        clk = 0, rst = 1, wr_en = 0, rd_en = 0;
  reg  [7:0] wr_data = 0;
  wire [7:0] rd_data;
  wire       full, empty;
  wire [4:0] count;
  integer    errors = 0, i;

  sync_fifo #(.WIDTH(8), .DEPTH_LOG2(4)) dut (
    .clk(clk), .rst(rst), .wr_en(wr_en), .wr_data(wr_data), .rd_en(rd_en),
    .rd_data(rd_data), .full(full), .empty(empty), .count(count));

  always #5 clk = ~clk;

  initial begin
    $dumpfile("sync_fifo.vcd");
    $dumpvars(0, sync_fifo_tb);
    @(negedge clk); rst = 0;
    if (!empty || full || count != 0) begin errors = errors + 1; $display("FAIL: not empty after reset"); end

    for (i = 0; i < 16; i = i + 1) begin wr_en = 1; wr_data = i * 3 + 1; @(negedge clk); end
    wr_en = 0;
    if (!full || count != 16) begin errors = errors + 1; $display("FAIL: not full after 16 writes (count %0d)", count); end

    wr_en = 1; wr_data = 8'hEE; @(negedge clk); wr_en = 0;
    if (count != 16) begin errors = errors + 1; $display("FAIL: a write when full changed the count"); end

    for (i = 0; i < 16; i = i + 1) begin
      if (rd_data !== i * 3 + 1) begin errors = errors + 1; $display("FAIL: read %0d gave %0d, expected %0d", i, rd_data, i * 3 + 1); end
      rd_en = 1; @(negedge clk);
    end
    rd_en = 0;
    if (!empty || count != 0) begin errors = errors + 1; $display("FAIL: not empty after reading everything"); end

    rd_en = 1; @(negedge clk); rd_en = 0;
    if (count != 0 || !empty) begin errors = errors + 1; $display("FAIL: a read when empty changed the count"); end

    wr_en = 1; wr_data = 8'h55; @(negedge clk);
    wr_data = 8'h66; rd_en = 1; @(negedge clk);
    wr_en = 0; rd_en = 0;
    if (count != 1 || rd_data !== 8'h66) begin errors = errors + 1; $display("FAIL: read and write together (count %0d, data %h)", count, rd_data); end

    if (errors == 0) $display("ALL TESTS PASSED");
    $finish;
  end
endmodule
