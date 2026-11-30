module tb;
  reg a, b; wire y; integer e = 0;
  g dut(.a(a), .b(b), .y(y));
  initial begin
    a = 1; b = 0; #1; if (y !== 0) begin e = e + 1; $display("FAIL: y=%b", y); end
    if (e == 0) $display("ALL TESTS PASSED");
    $finish;
  end
endmodule
