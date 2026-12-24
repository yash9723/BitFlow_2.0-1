// Eight lights that fade in and out by switching fast, each a little behind the last.
module tile (input clk, input rst, input [7:0] in, output reg [7:0] out);
  reg [5:0] ramp; reg [8:0] t; integer i; reg [5:0] p;
  always @(posedge clk)
    if (rst) begin ramp <= 0; t <= 0; out <= 0; end
    else begin
      ramp <= ramp + 6'd13; if (ramp[1:0] == 0) t <= t + 1;
      for (i = 0; i < 8; i = i + 1) begin p = t[7:2] + {i[2:0], 3'b0}; out[i] <= ({p[4:0], 1'b0} ^ {6{p[5]}}) > ramp; end
    end
endmodule
