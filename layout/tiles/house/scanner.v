// A light that runs back and forth. in[1:0] sets the speed.
module tile (input clk, input rst, input [7:0] in, output reg [7:0] out);
  reg [3:0] wait_; reg left;
  always @(posedge clk)
    if (rst) begin wait_ <= 0; left <= 1; out <= 8'h01; end
    else begin
      wait_ <= wait_ + {in[1:0], 1'b1};
      if (wait_ > 4'd11) begin
        if (left) begin out <= out << 1; if (out[6]) left <= 0; end
        else      begin out <= out >> 1; if (out[1]) left <= 1; end
      end
    end
endmodule
