// A processor with a 4-bit accumulator running an eight-line program that counts and jumps.
module tile (input clk, input rst, input [7:0] in, output reg [7:0] out);
  reg [2:0] pc; reg [3:0] a, b; reg c; reg [6:0] i;
  always @* case (pc)
    0: i = {3'd1, 4'd1}; 1: i = {3'd4, 4'd0}; 2: i = {3'd2, 4'd0}; 3: i = {3'd5, 4'd6};
    4: i = {3'd3, 4'd5}; 5: i = {3'd6, 4'd0}; 6: i = {3'd4, 4'd0}; default: i = {3'd6, 4'd1}; endcase
  always @(posedge clk)
    if (rst) begin pc <= 0; a <= 0; b <= 0; c <= 0; out <= 0; end
    else begin
      pc <= pc + 1;
      case (i[6:4])
        1: {c, a} <= a + i[3:0];  2: {c, a} <= a + in[3:0];  3: a <= a ^ i[3:0];
        4: b <= a;                5: if (c) pc <= i[2:0];     6: begin a <= a + b; pc <= i[2:0]; end
      endcase
      out <= {pc[2:0], c, a};
    end
endmodule
