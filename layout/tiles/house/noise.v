// A 16-bit shift register that repeats only after 65,535 steps, mixed with your input.
module tile (input clk, input rst, input [7:0] in, output reg [7:0] out);
  reg [15:0] s;
  always @(posedge clk)
    if (rst) begin s <= 16'hACE1; out <= 0; end
    else begin s <= {s[14:0], s[15] ^ s[13] ^ s[12] ^ s[10]}; out <= s[7:0] ^ in; end
endmodule
