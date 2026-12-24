// A two-digit counter shown on seven-segment lights, one digit at a time.
module tile (input clk, input rst, input [7:0] in, output reg [7:0] out);
  reg [3:0] ones, tens, t; reg which; wire [3:0] d = which ? tens : ones; reg [6:0] s;
  always @* case (d)
    0: s = 7'h3F; 1: s = 7'h06; 2: s = 7'h5B; 3: s = 7'h4F; 4: s = 7'h66;
    5: s = 7'h6D; 6: s = 7'h7D; 7: s = 7'h07; 8: s = 7'h7F; default: s = 7'h6F; endcase
  always @(posedge clk)
    if (rst) begin ones <= 0; tens <= 0; t <= 0; which <= 0; out <= 0; end
    else begin
      which <= ~which; t <= t + 1; out <= {which, s};
      if (&t) if (ones == 9) begin ones <= 0; tens <= tens == 9 ? 4'd0 : tens + 4'd1; end else ones <= ones + 1;
    end
endmodule
