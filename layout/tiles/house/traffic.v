// Traffic lights for a crossroads. in[0] is someone waiting to cross.
module tile (input clk, input rst, input [7:0] in, output reg [7:0] out);
  reg [2:0] st; reg [4:0] t; reg ask;
  always @(posedge clk)
    if (rst) begin st <= 0; t <= 0; ask <= 0; out <= 8'b01001100; end
    else begin
      if (in[0]) ask <= 1;
      if (t == 0) begin
        case (st) 0: st <= 1; 1: st <= 2; 2: st <= 3; 3: st <= ask ? 3'd4 : 3'd0; default: begin st <= 0; ask <= 0; end endcase
        t <= st[0] ? 5'd21 : 5'd6;
      end else t <= t - 1;
      case (st) 0: out <= 8'b01001100; 1: out <= 8'b01001010; 2: out <= 8'b01100001; 3: out <= 8'b01010001; default: out <= 8'b11001001; endcase
    end
endmodule
