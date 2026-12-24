// Rule 110, the one-dimensional automaton that can compute anything, on a ring of 32 cells.
module tile (input clk, input rst, input [7:0] in, output reg [7:0] out);
  reg [31:0] c; wire [31:0] l = {c[30:0], c[31]}, r = {c[0], c[31:1]};
  always @(posedge clk)
    if (rst) begin c <= 32'h00000001; out <= 0; end
    else begin c <= ((c | r) & ~(l & c & r)) ^ {31'b0, in == 8'hFF}; out <= c[31:24]; end
endmodule
