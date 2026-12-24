// Multiplies your input by a running count and adds it all up, in one clock cycle.
module tile (input clk, input rst, input [7:0] in, output reg [7:0] out);
  reg [7:0] k; reg [15:0] sum;
  always @(posedge clk)
    if (rst) begin k <= 0; sum <= 0; out <= 0; end
    else begin k <= k + 1; sum <= sum + k * in; out <= sum[15:8]; end
endmodule
