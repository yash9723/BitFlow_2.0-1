// Fibonacci numbers in 16 bits, starting again when they no longer fit.
module tile (input clk, input rst, input [7:0] in, output reg [7:0] out);
  reg [15:0] a, b; wire [16:0] n = a + b;
  always @(posedge clk)
    if (rst) begin a <= 0; b <= 1; out <= 0; end
    else begin
      if (n[16]) begin a <= 0; b <= 1; end else begin a <= b; b <= n[15:0]; end
      out <= in[0] ? a[15:8] : a[7:0];
    end
endmodule
