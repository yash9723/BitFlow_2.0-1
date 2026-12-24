// The 3n + 1 problem: halve it if even, else triple it and add one. in picks where to start.
module tile (input clk, input rst, input [7:0] in, output reg [7:0] out);
  reg [15:0] n; reg [7:0] seed;
  always @(posedge clk)
    if (rst) begin n <= 16'd27; seed <= 8'd27; out <= 0; end
    else begin
      if (n <= 1) begin seed <= seed + 8'd2 + {7'b0, in[0]}; n <= {8'b0, seed} + 16'd2; end
      else if (n[0]) n <= n + (n << 1) + 16'd1;
      else n <= n >> 1;
      out <= n[7:0];
    end
endmodule
