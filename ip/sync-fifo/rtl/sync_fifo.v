// sync_fifo: a synchronous FIFO, 2**DEPTH_LOG2 entries of WIDTH bits, first-word fall-through
// (rd_data shows the oldest entry whenever empty is low; rd_en pops it). Writes when full and reads when
// empty are ignored. Synchronous, active-high reset.
module sync_fifo #(
  parameter WIDTH      = 8,
  parameter DEPTH_LOG2 = 4
) (
  input  wire                  clk,
  input  wire                  rst,
  input  wire                  wr_en,
  input  wire [WIDTH-1:0]      wr_data,
  input  wire                  rd_en,
  output wire [WIDTH-1:0]      rd_data,
  output wire                  full,
  output wire                  empty,
  output reg  [DEPTH_LOG2:0]   count
);
  localparam [DEPTH_LOG2:0] DEPTH = 1 << DEPTH_LOG2;

  reg [WIDTH-1:0]      mem [0:(1 << DEPTH_LOG2) - 1];
  reg [DEPTH_LOG2-1:0] wr_ptr, rd_ptr;

  wire do_wr = wr_en && !full;
  wire do_rd = rd_en && !empty;

  assign full    = (count == DEPTH);
  assign empty   = (count == {(DEPTH_LOG2 + 1){1'b0}});
  assign rd_data = mem[rd_ptr];

  always @(posedge clk) begin
    if (rst) begin
      wr_ptr <= {DEPTH_LOG2{1'b0}};
      rd_ptr <= {DEPTH_LOG2{1'b0}};
      count  <= {(DEPTH_LOG2 + 1){1'b0}};
    end else begin
      if (do_wr) begin
        mem[wr_ptr] <= wr_data;
        wr_ptr      <= wr_ptr + 1'b1;
      end
      if (do_rd) rd_ptr <= rd_ptr + 1'b1;
      if (do_wr && !do_rd)      count <= count + 1'b1;
      else if (do_rd && !do_wr) count <= count - 1'b1;
    end
  end
endmodule
