module tile (input clk, input rst, input [7:0] in, output reg [7:0] out);
  reg [7:0] a; wire [15:0] p = a * in, q = (a ^ {in[3:0], in[7:4]}) * (in + 8'd29);
  wire [7:0] s = p[15:8] + q[7:0], t = p[7:0] ^ q[15:8];
  wire [15:0] u = s[3:0] * t[5:0];
  always @(posedge clk)
    if (rst) begin a <= 1; out <= 0; end
    else begin a <= a + 8'd77; out <= u[12:5] ^ s; end
endmodule
