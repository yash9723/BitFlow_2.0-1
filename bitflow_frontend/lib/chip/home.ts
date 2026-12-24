/**
 * lib/chip/home.ts — the three designs that run on the landing page: Verilog short enough to read, beside the finished layout made
 * from it. scripts/chip-tile.check.ts proves each layout does what its code here says, so change them together. Server only.
 */
import { house, unpack } from "@/lib/chip/server";
import type { Tile } from "@/lib/chip/tile";

export interface HomeTile { id: string; tab: string; code: string; /** What its inputs start at. */ start: number; tip: string; tile: Tile }
const laid = (id: string) => unpack(house.find((h) => h.id === id)!.tile);

export const HOME_TILES: HomeTile[] = [
  {
    id: "counter", tab: "Counter", start: 0, tip: "Press an input and it counts in bigger steps.",
    code: `module tile (
  input            clk, rst,
  input      [7:0] in,
  output reg [7:0] out
);
  always @(posedge clk)
    if (rst) out <= 0;
    else     out <= out + in + 1;
endmodule`,
    tile: unpack("H4sIAAAAAAACA4VWy24bSQz8lzkXGs1Hkxz9iuGDHzHWiGEFsZ3NIsi/L9jTI2jGkXKSABZIVrHInl/Tj+lAmP6dDsQV0z/j99vx+/vbdPg1Pbx8nQ43Nt9i+v72Ph1uPP8+v+Y/gjNc4ApvcIM7PG4xHT8SGRVBCEYIQhENYQi//Y3p9Utmj8D08OXl5W063NxMz68/Jkw8oVFpDI0yGxhyi5vp9e71kZeoaVHwXGaGosEyfPy+Bq04hItpD3oG75iOzyMsRWPEDQ5GdMQpeVBRhko2MIMqiBLw81QganaltcSI877EvEQdxGBQb//IdLeEnYpAotSBIAHpmmJAtMwxelgwBGpdhVMb3soM49IMZCAH7Yi4F1dYKxwrYt6lkGJrigDN4LpNYXPRE6KBK5hWMs9ncjcv2WRHCJi3ZcwLrVmYwAyWzchcCik8SgRYwQ1sOy5U3BBahFeE70yxaBZUbEXEEPVsMGkZt2yHDbxwJvA8SJ1GVEtotqW6Qjpc6mAm5/qMxsEzpEJoy164rDWFIQLRLTehnNNSbCB2oxYtLXtyhiikQVZ55Jz7+ajZIIv1hVZXWZR2MsQyTQM7xCGx87BK4RUrBkl+Mm+NrFw81r46RtL5297Jc98Wdkroq7UZPkVZC434Tp8lg53CO3GYUtpRQKANatttEsrkmz4bdH8YWLrXA2rQvAsaW7pcuyQrQAM6f+q0rqejVTRC4y3XTqUfhxGXNcP92sUIM5qg6Rjh8dRjGnhh0q2SpBta2+Gi1M5loauG1tDsE2OoJaemyNVE8y1jmnPAg0/HNEfbW4U1l2WgpKMYbSeNtvTecvWswgi2uxKL4zYI2a1BFBrqGcMEpqcNP+d93rBpdmNdn6OcFlyivw8LcF7TNQisq/T49PP929gaLgRpRQzmCOgu7lyYR1cOUsz7BP1CzimSeYpO9idEv1zmEALva6gUz3Gm+SqEd2FqKcxii4TMUPojZBm3BVoacF+knsyZpQzWEQ8vX+8/niZMZBN0TrKDzAz/jBArouNB8AqLT4jWz2XLNzwBPgCPL//dfzzpG7fETXkSPED5RDmhXUBR1cw2nkoG1evA5dC4gC7VXW4pVesPdL4klzLS6Sp7g8hVWD9PblC+Bhs0HI0uwJqUSJbJxQNG19J1S/mMSzW775ZciviLcuODJ+gvAq9fJHGpav9woSq5UayIS8I17rg+B2GEXhW4P7BKiKvjGveuIuxq1f5hVPNL9fb3/4rC7bogCwAA"),
  },
  {
    id: "scanner", tab: "Running light", start: 1, tip: "The two inputs on the right set how fast it runs.",
    code: `module tile (
  input            clk, rst,
  input      [7:0] in,
  output reg [7:0] out
);
  reg [3:0] pace;  reg left;
  always @(posedge clk)
    if (rst) begin
      pace <= 0;  left <= 1;  out <= 1;
    end else begin
      pace <= pace + {in[1:0], 1'b1};
      if (pace > 11) begin
        out  <= left ? out << 1 : out >> 1;
        left <= left ? !out[6]  : out[1];
      end
    end
endmodule`,
    tile: laid("house-scanner"),
  },
  {
    id: "fibonacci", tab: "Fibonacci", start: 0, tip: "It counts in 16 bits. The input on the right shows the upper half.",
    code: `module tile (
  input            clk, rst,
  input      [7:0] in,
  output reg [7:0] out
);
  reg  [15:0] a, b;
  wire [16:0] next = a + b;
  always @(posedge clk)
    if (rst) begin
      a <= 0;  b <= 1;  out <= 0;
    end else begin
      {a, b} <= next[16] ? {16'd0, 16'd1}
                         : {b, next[15:0]};
      out <= in[0] ? a[15:8] : a[7:0];
    end
endmodule`,
    tile: laid("house-fibonacci"),
  },
];
