/** lib/lab/benches.ts — ready-made benches to start from (/lab/bench). Each runs as it is: scripts/lab-bench.check.ts. */
import type { Bench } from "./bench";

/** Counts across and down a 160×120 picture (or 320×240 with other numbers); lessons hand it out too. */
export const VIDEO = `// Counts across (x) and down (y) a 160 x 120 picture, one pixel a clock.
// hs and vs are the pulses that end a line and a picture; show is 1 inside it.
module video #(parameter W = 160, HF = 8, HS = 24, HB = 8,
                         H = 120, VF = 2, VS = 2,  VB = 7) (
  input clk, output reg [8:0] x, output reg [8:0] y,
  output hs, output vs, output show);
  initial begin x = 0; y = 0; end
  wire end_of_line = x == W + HF + HS + HB - 1;
  always @(posedge clk) begin
    x <= end_of_line ? 0 : x + 1;
    if (end_of_line) y <= (y == H + VF + VS + VB - 1) ? 0 : y + 1;
  end
  assign hs = x >= W + HF && x < W + HF + HS;
  assign vs = y >= H + VF && y < H + VF + VS;
  assign show = x < W && y < H;
endmodule
`;

const part = (kind: Bench["parts"][number]["kind"], x: number, z: number, pins: Record<string, string>) => ({ id: kind, kind, x, z, pins });

export const BENCHES: (Bench & { slug: string; about: string })[] = [
  {
    slug: "picture", name: "Rings and a knob", about: "Glowing rings, worked out pixel by pixel. Turn the knob to speed them up.", hz: 1_572_000, trigger: null, probes: ["vga_hs", "vga_rgb"],
    parts: [part("screen", -1.5, -5.5, { hs: "vga_hs", vs: "vga_vs", rgb: "vga_rgb" }), part("knob", 4, -5.5, { knob: "knob" })],
    code: `// Rings around the middle of the picture. Every pixel is worked out as it is drawn,
// 60 times a second. Turn the knob to speed them up.
module lab (input clk, input [7:0] knob,
            output vga_hs, output vga_vs, output [5:0] vga_rgb);
  wire [8:0] x, y;
  wire show;
  video timing (.clk(clk), .x(x), .y(y), .hs(vga_hs), .vs(vga_vs), .show(show));

  // How far is a pixel from the middle? (x - 80)^2 + (y - 60)^2, but without a single
  // multiplier: the next square is only ever 2x + 1 away from this one.
  reg [14:0] dx = 6400, dy = 3600;
  reg [9:0] t = 0;
  always @(posedge clk) begin
    if (x < 160) dx <= dx + {x, 1'b0} - 159;
    else begin
      dx <= 6400;
      if (x == 160) dy <= (y < 120) ? dy + {y, 1'b0} - 119 : 3600;
    end
    if (x == 0 && y == 130) t <= t + 1 + knob[7:5];      // once a picture
  end

  wire [14:0] far = dx + dy;
  wire [6:0] ring = far[13:5] - t[9:1];
  wire [1:0] up = ring[4:3], down = ~ring[4:3];
  reg [5:0] colour;                                      // rrggbb
  always @(*) case (ring[6:5])
    0: colour = {up, 2'd0, 2'd1};
    1: colour = {2'd3, up, 2'd0};
    2: colour = {down, 2'd3, up};
    3: colour = {2'd0, down, 2'd2};
  endcase
  assign vga_rgb = show ? colour : 0;
endmodule

${VIDEO}`,
  },
  {
    slug: "synth", name: "Knob synthesizer", about: "Turn the knob to change the pitch. Hold a button for another octave.", hz: 1_000_000, trigger: { ref: "audio", edge: "rise" }, probes: ["audio", "knob"],
    parts: [part("speaker", -1.5, -5.5, { audio: "audio" }), part("knob", 1.25, -5.5, { knob: "knob" })],
    code: `// An 8-bit synthesizer: a counter that wraps around is a sound wave.
module lab #(parameter CLK_HZ = 1_000_000) (
  input clk, input [7:0] knob, input [1:0] btn,
  output [7:0] audio, output [5:0] led);

  // The bigger the step, the sooner phase wraps around, and the higher the note.
  reg [23:0] phase = 0;
  wire [15:0] step = (16'd1800 + {knob, 5'd0}) << btn[0];
  always @(posedge clk) phase <= phase + step;

  // Fold the ramp in half: a triangle sounds softer than a sawtooth.
  wire [7:0] ramp = phase[23:16];
  assign audio = btn[1] ? ramp : (ramp[7] ? ~ramp : ramp) << 1;
  assign led = 6'b1 << knob[7:6];
endmodule
`,
  },
  {
    slug: "robot", name: "Remote-control robot", about: "Drive the robot with the four switches, and watch what its sensors see.", hz: 100_000, trigger: null, probes: ["line", "motor_l", "motor_r"],
    parts: [part("robot", 0, -8, { motor_l: "motor_l", motor_r: "motor_r", line: "line" })],
    code: `// Two wheels, two wires each: 10 is forwards, 01 is backwards, 00 stops.
// SW3 SW2 drive the left wheel, SW1 SW0 the right one.
module lab (input clk, input [3:0] sw, input [2:0] line,
            output [1:0] motor_l, output [1:0] motor_r, output [5:0] led);
  // Switched on 5 cycles in 8, the motors run at about 60% speed.
  reg [2:0] count = 0;
  always @(posedge clk) count <= count + 1;
  wire on = count < 5;

  assign motor_l = sw[3:2] & {2{on}};
  assign motor_r = sw[1:0] & {2{on}};
  assign led = {3'b0, line};      // the three sensors under the robot's nose
endmodule
`,
  },
  {
    slug: "matrix", name: "Smile on 16 wires", about: "64 LEDs drawn one row at a time, too fast to see. Slow the clock in the code to see it happen.", hz: 100_000, trigger: { ref: "mat_row", value: 1 }, probes: ["mat_row", "mat_col"],
    parts: [part("matrix", 0, -5.75, { row: "mat_row", col: "mat_col" })],
    code: `// Only one row is lit at a time. Go round fast enough and the eye sees all eight.
module lab (input clk, input [1:0] btn, output [7:0] mat_row, output reg [7:0] mat_col);
  reg [6:0] slow = 0;
  reg [2:0] row = 0;
  always @(posedge clk) begin
    slow <= slow + 1;
    if (slow == 127) row <= row + 1;
  end

  assign mat_row = 8'b1 << row;
  always @(*) case (row)
    0: mat_col = 8'b00111100;
    1: mat_col = 8'b01000010;
    2: mat_col = btn[0] ? 8'b10000101 : 8'b10100101;     // hold BTN0 to wink
    3: mat_col = 8'b10000001;
    4: mat_col = 8'b10100101;
    5: mat_col = 8'b10011001;
    6: mat_col = 8'b01000010;
    default: mat_col = 8'b00111100;
  endcase
endmodule
`,
  },
];
