module tile (
  input            clk, rst,
  input      [7:0] in,
  output reg [7:0] out
);
  reg [7:0] x, y, t;
  always @(posedge clk)
    if (rst) {x, y, t, out} <= 0;
    else begin
      out <= (x | y) + t;
      x <= x == 159 ? 0 : x + 1;
      if (x == 159) y <= y == 89 ? 0 : y + 1;
      if (x == 159 && y == 89) t <= t + in;
    end
endmodule
