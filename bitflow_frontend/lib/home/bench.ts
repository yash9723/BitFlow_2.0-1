/** lib/home/bench.ts — the landing page's line as a bench (/lab/bench?line=…): the same pattern on the Bench's 160 x 120 screen, with a knob for its speed. */
import { readLine } from "@/lib/home/line";
import { BANDS } from "@/lib/home/palette";
import type { Bench } from "@/lib/lab/bench";
import { VIDEO } from "@/lib/lab/benches";

/** The screen's nearest colour: two bits each of red, green and blue. */
const six = ([r, g, b]: number[]) => [r, g, b].map((c) => Math.round(c / 85).toString(2).padStart(2, "0")).join("");

export function benchOf(src: string): Bench | null {
  const read = readLine(src); if (!read.ok) return null;
  return {
    name: "My line", hz: 1_572_000, trigger: null, probes: ["vga_hs", "vga_rgb"],
    parts: [{ id: "screen", kind: "screen", x: -1.5, z: -5.5, pins: { hs: "vga_hs", vs: "vga_vs", rgb: "vga_rgb" } }, { id: "knob", kind: "knob", x: 4, z: -5.5, pins: { knob: "knob" } }],
    code: `// The line from BitFlow's front page, on the Bench's screen. Change it and press run.
// Turn the knob to speed it up.
module lab (input clk, input [7:0] knob,
            output vga_hs, output vga_vs, output [5:0] vga_rgb);
  wire [8:0] across, down;
  wire show;
  video timing (.clk(clk), .x(across), .y(down), .hs(vga_hs), .vs(vga_vs), .show(show));

  wire [7:0] x = across[7:0], y = down[7:0];
  reg [9:0] slow = 0;
  always @(posedge clk)
    if (across == 0 && down == 130) slow <= slow + 1 + knob[7:5];   // once a picture
  wire [7:0] t = slow[9:2];

  wire [7:0] out = ${read.line};

  reg [5:0] colour;                                      // rrggbb
  always @(*) case (out[7:4])
${BANDS.map((c, i) => `    ${i}: colour = 6'b${six(c)};`).join("\n")}
  endcase
  assign vga_rgb = show ? colour : 0;
endmodule

${VIDEO}`,
  };
}
