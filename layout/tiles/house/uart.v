// A serial port that says HELLO, WORLD again and again on out[0], ten bits a letter.
module tile (input clk, input rst, input [7:0] in, output reg [7:0] out);
  reg [3:0] at, bit_; reg [7:0] ch; reg [9:0] sh;
  always @* case (at)
    0: ch = "H"; 1: ch = "E"; 2: ch = "L"; 3: ch = "L"; 4: ch = "O"; 5: ch = ","; 6: ch = " "; 7: ch = "W";
    8: ch = "O"; 9: ch = "R"; 10: ch = "L"; 11: ch = "D"; default: ch = 8'h0A; endcase
  always @(posedge clk)
    if (rst) begin at <= 0; bit_ <= 0; sh <= 10'h3FF; out <= 8'h01; end
    else begin
      if (bit_ == 9) begin bit_ <= 0; sh <= {1'b1, ch, 1'b0}; at <= at == 12 ? 4'd0 : at + 4'd1; end
      else begin bit_ <= bit_ + 1; sh <= {1'b1, sh[9:1]}; end
      out <= {ch[6:0], sh[0]};
    end
endmodule
