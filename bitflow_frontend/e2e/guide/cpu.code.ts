/** An entry for the Core League with the right ports that does nothing, to see how one is refused, and the answer to the first task of /firmware (see e2e/guide.spec.ts). */
export default { "enter-the-league.3": ["", `module rv_cpu (
  input         clk, rst,
  output [31:0] imem_addr,  input [31:0] imem_data,
  output [31:0] dmem_addr, dmem_wdata, output dmem_we, input [31:0] dmem_rdata,
  output        wb_en, output [4:0] wb_rd, output [31:0] wb_data
);
  assign imem_addr = 0, dmem_addr = 0, dmem_wdata = 0, dmem_we = 0;
  assign wb_en = 0, wb_rd = 0, wb_data = 0;
endmodule`], "first-firmware.1": ["", `#include "board.h"

int main(void) {
  LEDS = 1 << 3;
  while (1) {}
}
`] } as Record<string, [string, string]>;
