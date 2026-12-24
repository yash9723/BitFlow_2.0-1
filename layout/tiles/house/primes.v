// Finds prime numbers up to 255 by trying every smaller divisor. out shows the last one found.
module tile (input clk, input rst, input [7:0] in, output reg [7:0] out);
  reg [7:0] n, d, r; wire [7:0] next = n > 8'd250 ? 8'd3 : n + 8'd1;      // 251 is the last one
  always @(posedge clk)
    if (rst) begin n <= 3; d <= 2; r <= 3; out <= 2; end
    else if (d == n) begin out <= n; n <= next; r <= next; d <= 2; end
    else if (r >= d) r <= r - d;
    else if (r == 0) begin n <= next; r <= next; d <= 2; end
    else begin d <= d + 1; r <= n; end
endmodule
