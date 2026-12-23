/**
 * lib/lab/lessons-bench.ts — the Board Lab's last six lessons, with parts beside the board: pictures on a screen, a tune on a
 * speaker, and a robot. Their checks use the parts too (Tester.bench): they read the picture the design draws, play against
 * it, listen to it and watch where the robot goes.
 */
import { VIDEO } from "./benches";
import type { LabEngine } from "./engine";
import { TRACK, type RobotView } from "./parts/robot";
import { MODES, cyclesOf, screenHz, type ScreenView } from "./parts/screen";
import type { LabLesson, Tester } from "./run";

const SCREEN = { hz: screenHz(MODES[1]), params: {} }, FRAME = cyclesOf(MODES[1]), W = 160;
const SCREEN_PORTS: LabLesson["ports"] = { vga_hs: ["output", 1], vga_vs: ["output", 1], vga_rgb: ["output", 6] };
const HEAD = `  wire [8:0] x, y;       // the pixel being drawn now
  wire       show;       // 1 inside the picture
  video timing (.clk(clk), .x(x), .y(y), .hs(vga_hs), .vs(vga_vs), .show(show));
`;
/** The next picture the design draws, or null with the reason there isn't one. */
function picture(e: LabEngine): { pixels: Uint8Array | null; why: string } {
  let why = "No picture arrives on the screen.";
  for (let i = 0; i < 4; i++) { e.run(FRAME); const v = e.views().screen as ScreenView; if (v.pixels) return { pixels: v.pixels, why: "" }; why = v.note ?? why; }
  return { pixels: null, why };
}
/** The box around all pixels of a colour. */
function find(p: Uint8Array, colour: number): { x: number; y: number; w: number; h: number; n: number } | null {
  let x0 = W, y0 = 999, x1 = -1, y1 = -1, n = 0;
  for (let i = 0; i < p.length; i++) if (p[i] === colour) { const x = i % W, y = (i / W) | 0; n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return n ? { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, n } : null;
}
const rgb = (v: number) => `6'b${v.toString(2).padStart(6, "0")}`;
const WHITE = 63, GREEN = 0b001100;

const NOTES = [330, 330, 349, 392, 392, 349, 330, 294], NAMES = ["E", "E", "F", "G", "G", "F", "E", "D"], TUNE_HZ = 96_000, SLOT = TUNE_HZ / 4;
const ROBOT_HZ = 100_000, FACING_WALL = { x: 150, y: 640, a: 0 };
const robot = (e: LabEngine) => e.views().robot as RobotView;
/** Runs the robot, looking 20 times a second; stops early when `look` says so. */
function drive(e: LabEngine, seconds: number, look: (r: RobotView, t: number) => boolean | void): RobotView {
  let r = robot(e);
  for (let k = 1; k <= seconds * 20; k++) { e.run(ROBOT_HZ / 20); r = robot(e); if (look(r, k / 20)) break; }
  return r;
}
const nearest = (r: RobotView) => { let best = 0, d = Infinity; TRACK.forEach(([x, y], i) => { const n = Math.hypot(x - r.x, y - r.y); if (n < d) { d = n; best = i; } }); return { i: best, d }; };

export const BENCH_LESSONS: LabLesson[] = [
  // ── Pictures ──────────────────────────────────────────────────────────────
  {
    slug: "first-pixel",
    title: "First pixel",
    summary: "Draw a square on a screen: your circuit decides the colour of every pixel as the beam passes.",
    intro: [
      "A screen has no memory of its own here. It sweeps along the picture, left to right and top to bottom, and at every clock cycle it shows whatever colour is on `vga_rgb` at that moment. Two bits each for red, green and blue: `6'b110000` is red, `6'b111111` white.",
      "The `video` module does the counting: `x` and `y` say which pixel is being drawn, `show` is 1 inside the 160 × 120 picture. So a shape is just a question about `x` and `y`: is this pixel in it?",
      "Outside the picture, while the beam flies back, the colour has to be 0. Real monitors work the same way, with bigger numbers: 640 × 480 needs a clock of about 25 MHz.",
    ],
    goals: ["A white square, from x = 70 to 89 and y = 50 to 69", "Dark blue (`6'b000001`) everywhere else in the picture", "0 on `vga_rgb` outside the picture"],
    hints: ["`wire square = x >= 70 && x < 90 && y >= 50 && y < 70;`", "Choose with `? :`, one question after another: outside the picture, in the square, or neither.", "`assign vga_rgb = !show ? 6'b000000 : square ? 6'b111111 : 6'b000001;` has everything in it."],
    ports: { clk: ["input", 1], ...SCREEN_PORTS },
    sim: SCREEN,
    starter: `module lab (
  input        clk,
  output       vga_hs, vga_vs,
  output [5:0] vga_rgb       // rrggbb
);
${HEAD}
  // White inside the square, dark blue around it, 0 outside the picture.
  assign vga_rgb = 6'b110000;
endmodule

${VIDEO}`,
    check(t) {
      const e = t.bench(SCREEN.hz), { pixels: p, why } = picture(e);
      if (!p) return t.expect(0, false, why);
      const inside = (x: number, y: number) => x >= 70 && x < 90 && y >= 50 && y < 70;
      for (let i = 0; i < p.length; i++) {
        const x = i % W, y = (i / W) | 0, want = inside(x, y) ? WHITE : 1;
        if (p[i] !== want) t.expect(inside(x, y) ? 0 : 1, false, `The pixel at x = ${x}, y = ${y} is ${rgb(p[i])}; it should be ${rgb(want)}.`);
      }
      t.expect(0, true, ""); t.expect(1, true, "");
      let leak = 0;
      for (let k = 0; k < FRAME; k++) { e.run(1); if (e.sim.get("vga_hs") || e.sim.get("vga_vs")) leak ||= e.sim.get("vga_rgb"); }
      t.expect(2, leak === 0, `vga_rgb is ${rgb(leak)} while the beam flies back; use show to make it 0 there.`);
    },
  },
  {
    slug: "bouncing-ball",
    title: "Bouncing ball",
    summary: "Move a ball a little between pictures, and it comes alive.",
    intro: [
      "Animation is a drawing that changes between pictures. Keep the ball's place in two registers, and add to them once a picture: 60 small steps a second look like movement.",
      "`tick` is 1 for a single clock cycle at the end of each picture, when nothing is being drawn, so the ball never changes halfway down the screen. Keep a direction for each axis, and turn it round at the edges.",
    ],
    goals: ["A white ball of 8 × 8 pixels on a black screen", "It moves 2 pixels sideways and 2 up or down, once a picture", "It bounces off all four edges and never leaves the screen"],
    hints: ["`if (tick) ball_x <= right ? ball_x + 2 : ball_x - 2;`", "Turn round before it's too late: `if (ball_x >= 150) right <= 0; else if (ball_x <= 2) right <= 1;` in the same `if (tick)`.", "A pixel is in the ball when `x >= ball_x && x < ball_x + 8`, and the same for y."],
    ports: { clk: ["input", 1], ...SCREEN_PORTS },
    sim: SCREEN,
    starter: `module lab (
  input        clk,
  output       vga_hs, vga_vs,
  output [5:0] vga_rgb
);
${HEAD}
  // 1 for one clock cycle, once a picture, when the drawing is done.
  wire tick = x == 0 && y == 120;

  reg [8:0] ball_x = 40, ball_y = 30;
  reg       right = 1, down = 1;

  always @(posedge clk) if (tick) begin
    // Move the ball by 2 each way, and turn it round at the edges.
  end

  wire ball = 0;      // is this pixel in the ball?
  assign vga_rgb = show && ball ? 6'b111111 : 6'b000000;
endmodule

${VIDEO}`,
    check(t) {
      const e = t.bench(SCREEN.hz), turned = { left: false, right: false, up: false, down: false };
      let last: { x: number; y: number } | null = null, dx = 0, dy = 0;
      for (let k = 0; k < 175; k++) {
        const { pixels: p, why } = picture(e);
        if (!p) return t.expect(0, false, why);
        const b = find(p, WHITE), other = p.find((v) => v !== 0 && v !== WHITE);
        if (!b) return t.expect(0, false, k ? "The ball has left the screen." : "There's no white ball on the screen.");
        if (b.w !== 8 || b.h !== 8 || b.n !== 64) { t.expect(k ? 2 : 0, false, k ? `At x = ${b.x}, y = ${b.y} only ${b.w} × ${b.h} pixels of the ball are left on the screen.` : `The ball is ${b.w} × ${b.h} pixels.`); return; }
        t.expect(0, other === undefined, `There's something of colour ${rgb(other ?? 0)} on the screen besides the ball.`);
        if (last) {
          const mx = b.x - last.x, my = b.y - last.y, atX = last.x <= 2 || last.x >= 150 || b.x <= 1 || b.x >= 151, atY = last.y <= 2 || last.y >= 110 || b.y <= 1 || b.y >= 111;
          if ((Math.abs(mx) !== 2 && !atX) || (Math.abs(my) !== 2 && !atY) || Math.abs(mx) > 2 || Math.abs(my) > 2) return t.expect(1, false, `From one picture to the next the ball went from (${last.x}, ${last.y}) to (${b.x}, ${b.y}).`);
          if (mx && dx && Math.sign(mx) !== dx) turned[mx > 0 ? "left" : "right"] = true;
          if (my && dy && Math.sign(my) !== dy) turned[my > 0 ? "up" : "down"] = true;
          if ((mx && dx && Math.sign(mx) !== dx && !atX) || (my && dy && Math.sign(my) !== dy && !atY)) return t.expect(2, false, `The ball turned round at (${b.x}, ${b.y}), before it reached an edge.`);
          if (mx) dx = Math.sign(mx); if (my) dy = Math.sign(my);
        }
        last = b;
        if (turned.left && turned.right && turned.up && turned.down) break;
      }
      t.expect(1, true, "");
      const missing = Object.entries(turned).filter(([, v]) => !v).map(([k]) => ({ left: "the left edge", right: "the right edge", up: "the top", down: "the bottom" })[k]);
      t.expect(2, !missing.length, `In three seconds the ball didn't bounce off ${missing.join(" or ")}.`);
    },
  },
  {
    slug: "pong",
    title: "Pong",
    summary: "A paddle, a ball and a score: the first video game that made money, in your own gates.",
    intro: [
      "Pong (1972) had no processor and no program: it was built from counters and gates, like yours. You have the ball from the last lesson; now give it an opponent.",
      "Draw a green paddle (`6'b001100`) at x = 4 to 7, 24 pixels tall, that moves 2 pixels a picture: up while `btn[1]` is held, down while `btn[0]` is. The white ball, 4 × 4 now, bounces off the top, the bottom and the right-hand wall, and off the paddle, which scores a point on `hex0`.",
      "If the ball gets past the paddle, it starts again from the middle and the score goes back to 0. Your design is checked by playing against it.",
    ],
    goals: ["The paddle moves with the buttons and stays on the screen", "The ball bounces off the walls and the paddle", "Every hit adds one to `hex0`", "A miss puts the ball back in the middle and the score at 0"],
    hints: ["It's a hit when the ball is going left, has reached `ball_x <= 8`, and overlaps the paddle: `ball_y + 4 > pad_y && ball_y < pad_y + 24`.", "It's a miss when `ball_x` gets below 2: put the ball at 78, 58 and the score at 0.", "Stop the paddle at the edges: `if (btn[1] && pad_y >= 2) pad_y <= pad_y - 2; else if (btn[0] && pad_y <= 94) pad_y <= pad_y + 2;`", "Do everything inside one `if (tick)`, and colour with `ball ? 6'b111111 : pad ? 6'b001100 : 0`."],
    ports: { clk: ["input", 1], btn: ["input", 2], hex0: ["output", 4], ...SCREEN_PORTS },
    sim: SCREEN,
    starter: `module lab (
  input        clk,
  input  [1:0] btn,          // [1] up, [0] down
  output [3:0] hex0,         // the score
  output       vga_hs, vga_vs,
  output [5:0] vga_rgb
);
${HEAD}  wire tick = x == 0 && y == 120;     // once a picture

  reg [8:0] ball_x = 78, ball_y = 58, pad_y = 48;
  reg       right = 0, down = 1;
  reg [3:0] score = 0;

  always @(posedge clk) if (tick) begin
    // The paddle: up with btn[1], down with btn[0].

    // The ball: walls, paddle, misses.

  end

  wire ball = 0;
  wire pad  = 0;
  assign vga_rgb = !show ? 6'b000000 : ball ? 6'b111111 : pad ? 6'b001100 : 6'b000000;
  assign hex0 = score;
endmodule

${VIDEO}`,
    check(t) {
      const e = t.bench(SCREEN.hz);
      let ball = { x: 0, y: 0 }, pad = { y: 0 }, score = 0;
      const points = () => score;
      const frame = (btn: number): string | null => {
        e.send("buttons", btn);
        const { pixels: p, why } = picture(e); if (!p) return why;
        const b = find(p, WHITE), q = find(p, GREEN);
        if (!q || !b) return !q && !b ? "There's no green paddle and no white ball on the screen." : !q ? "There's no green paddle on the screen." : "There's no white ball on the screen.";
        if (q.x > 4 || q.x + q.w !== 8 || q.h < 20 || q.h > 24) return `The paddle covers x = ${q.x} to ${q.x + q.w - 1} and is ${q.h} pixels tall; it should be x = 4 to 7 and 24 tall.`;
        ball = b; pad = q; score = e.sim.get("hex0"); return null;
      };
      let why = frame(0); if (why) return t.expect(0, false, why);
      if (points() !== 0) return t.expect(2, false, `Before the first hit hex0 shows ${score}.`);
      // Up to the top, against the edge.
      let y = pad.y; why = frame(2); if (why) return t.expect(0, false, why);
      why = frame(2); if (why) return t.expect(0, false, why);
      if (!(pad.y < y)) return t.expect(0, false, "Holding btn[1] doesn't move the paddle up.");
      // Play: keep the paddle on the ball until it has been hit twice.
      // The score may change a picture before or after the ball is seen to turn.
      let hits = 0, going = 0, lastX = ball.x, off = 0;
      for (let k = 0; k < 420 && hits < 2; k++) {
        const aim = ball.y + 2 - (pad.y + 12); why = frame(aim < -2 ? 2 : aim > 2 ? 1 : 0);
        if (why) return t.expect(1, false, why);
        const dir = Math.sign(ball.x - lastX);
        if (dir > 0 && going < 0 && lastX < 20) hits++;
        off = score === hits ? 0 : off + 1;
        if (off > 3) return t.expect(2, false, `After ${hits} hit${hits === 1 ? "" : "s"} hex0 shows ${score}.`);
        if (dir) going = dir; lastX = ball.x;
      }
      for (let k = 0; k < 4 && score !== hits; k++) frame(0);
      t.expect(1, hits === 2, hits ? "The ball came back from the paddle once, but not a second time." : "With the paddle on it, the ball never bounced off the paddle.");
      t.expect(2, hits === 2 && score === 2, hits < 2 ? "The score can't be checked until the ball bounces off the paddle." : `After 2 hits hex0 shows ${score}.`);
      if (hits < 2) return;
      // Miss: get out of the ball's way, to whichever edge is further from it.
      const was = score; let missed = false, edge = false;
      for (let k = 0; k < 260 && !missed; k++) {
        const up = ball.y > 58, x0 = ball.x; why = frame(up ? 2 : 1); if (why) return t.expect(0, false, why);
        edge ||= up ? pad.y === 0 : pad.y === 96;
        if (Math.abs(ball.x - x0) > 20 || (score === 0 && was !== 0)) missed = true;
      }
      if (missed) frame(0);
      t.expect(0, edge, `Held at the edge, the paddle stops at y = ${pad.y}; it should reach 0 at the top and 96 at the bottom.`);
      if (!missed) return t.expect(3, false, "Nothing happens when the ball gets past the paddle.");
      t.expect(3, score === 0, `After a miss hex0 still shows ${score}.`);
      t.expect(3, Math.abs(ball.x - 78) <= 8, `After a miss the ball starts at x = ${ball.x}, not in the middle.`);
    },
  },

  // ── Sound ─────────────────────────────────────────────────────────────────
  {
    slug: "play-a-tune",
    title: "Play a tune",
    summary: "Read notes from a table and play the start of the Ode to Joy.",
    intro: [
      "A tune is a list of notes, and a circuit can keep a list in a `case`: give it the note's number and it answers with the pitch. Count through the list and you have a music box.",
      "The speaker takes 8 bits, but a square wave is enough: switch `audio` between 0 and 255. Play E E F G G F E D, a quarter of a second each. To hear two of the same note as two notes, keep `audio` at 0 for the last 1/32 of a second of each one.",
    ],
    goals: ["E E F G G F E D, in tune (within 3%)", "A quarter of a second each, silent for the last 1/32 of a second", "After the last note it starts again"],
    hints: ["A `timer` that counts to `CLK_HZ / 4 - 1` and then moves `note` on; `note` is 3 bits, so it goes round by itself.", "`half` is the number of cycles between flips: `CLK_HZ / (2 * 330)` for E, 349 for F, 392 for G and 294 for D.", "`assign audio = tone && timer < CLK_HZ / 4 - CLK_HZ / 32 ? 255 : 0;`"],
    ports: { clk: ["input", 1], audio: ["output", 8] },
    sim: { hz: TUNE_HZ, params: { CLK_HZ: TUNE_HZ } },
    starter: `module lab #(parameter CLK_HZ = 27_000_000) (
  input        clk,
  output [7:0] audio
);
  reg [31:0] timer = 0;      // how long this note has played
  reg [2:0]  note = 0;       // which note of the eight
  reg [31:0] count = 0;
  reg        tone = 0;       // flips at the note's pitch

  reg [31:0] half;
  always @(*) case (note)
    0: half = CLK_HZ / (2 * 330);      // E
    // 1 to 7: E F G G F E D
    default: half = CLK_HZ / (2 * 330);
  endcase

  always @(posedge clk) begin
    if (count >= half - 1) begin count <= 0; tone <= ~tone; end
    else count <= count + 1;
    // Move on to the next note every quarter of a second.
  end

  assign audio = tone ? 255 : 0;
endmodule
`,
    check(t) {
      const heard: (number | null)[] = [], quiet: boolean[] = [];
      for (let k = 0; k < 10; k++) {
        let first = 0, final = 0, n = 0, was = t.get("audio") > 127, changed = false, held = -1;
        const start = t.cycle;
        t.run(SLOT, (c) => {
          const at = c - start, v = t.get("audio"), up = v > 127;
          if (at > 1000 && at < SLOT * 0.8 && up && !was) { if (!first) first = c; final = c; n++; }
          if (at > SLOT * 0.9 && at < SLOT * 0.98) { if (held < 0) held = v; else if (v !== held) changed = true; }
          was = up;
        });
        heard.push(n > 3 ? ((n - 1) * TUNE_HZ) / (final - first) : null); quiet.push(!changed);
      }
      const wrong = NOTES.findIndex((f, i) => heard[i] === null || Math.abs(heard[i]! - f) > f * 0.03);
      t.expect(0, wrong < 0, wrong < 0 ? "" : `Note ${wrong + 1} should be ${NAMES[wrong]} (${NOTES[wrong]} Hz), but ${heard[wrong] === null ? "there's silence" : `it plays ${heard[wrong]!.toFixed(0)} Hz`}.`);
      const loud = quiet.findIndex((q) => !q);
      t.expect(1, loud < 0, `Note ${loud + 1} is still sounding just before the next one starts.`);
      const again = [8, 9].every((i) => heard[i] !== null && Math.abs(heard[i]! - NOTES[i - 8]) <= NOTES[i - 8] * 0.03);
      t.expect(2, wrong < 0 && again, "After the eighth note it should start again with E.");
    },
  },

  // ── Robots ────────────────────────────────────────────────────────────────
  {
    slug: "drive-the-robot",
    title: "Drive the robot",
    summary: "Drive up to a wall, and stop before you hit it.",
    intro: [
      "The robot has two motors with two wires each: `2'b10` turns the wheel forwards, `2'b01` backwards, and `2'b00` lets it stop. Both forwards drives straight on.",
      "Its eyes are an ultrasonic distance sensor, the HC-SR04 found in most robot kits. Pulse `trig` for one clock cycle (10 µs here) and it shouts; then `echo` stays high for as long as the sound takes there and back: 5.83 µs for every millimetre.",
      "So the longer `echo` is high, the further you can drive. Count its length, and stop the motors when the wall is 100 to 200 mm away. At 100 kHz, 150 mm is about 87 cycles.",
    ],
    goals: ["`trig` is pulsed at least 10 times a second", "It drives forwards while the way is clear", "It stops 100 to 200 mm from what's in front, without touching it", "It works from anywhere, so it really measures"],
    hints: ["A counter for the pulses: `assign trig = timer == 0;` with a timer that goes round every 2,000 cycles (20 ms).", "Count while `echo` is high. When it falls, that count is the distance: keep it in another register and start counting from 0 again.", "`wire clear = distance > 90;` and `assign motor_l = clear ? 2'b10 : 2'b00;`, the same for the right one."],
    ports: { clk: ["input", 1], echo: ["input", 1], trig: ["output", 1], motor_l: ["output", 2], motor_r: ["output", 2] },
    sim: { hz: ROBOT_HZ, params: { CLK_HZ: ROBOT_HZ } },
    robot: FACING_WALL,
    starter: `module lab (
  input        clk,           // 100 kHz: one cycle is 10 us
  input        echo,          // high for 5.83 us per millimetre
  output       trig,          // pulse it to measure
  output [1:0] motor_l,       // 10 forwards, 01 backwards, 00 stop
  output [1:0] motor_r
);
  reg [10:0] timer = 0;       // goes round about 49 times a second
  reg [15:0] count = 0;       // how long echo has been high
  reg [15:0] distance = 0;    // how long it was last time

  always @(posedge clk) begin
    timer <= timer + 1;
    // Measure how long echo stays high.
  end

  assign trig = 0;

  // Drive while there's room.
  assign motor_l = 2'b00;
  assign motor_r = 2'b00;
endmodule
`,
    check(t) {
      const e = t.bench(ROBOT_HZ);
      e.send("robot", FACING_WALL);
      let pulses = 0, was = 0;
      for (let k = 0; k < ROBOT_HZ / 2; k++) { e.run(1); const v = e.sim.get("trig"); if (v && !was) pulses++; was = v; }
      t.expect(0, pulses >= 5, pulses ? `trig was pulsed ${pulses} time${pulses === 1 ? "" : "s"} in half a second.` : "trig never goes high, so the sensor never measures.");
      const place = (goal: number, from: typeof FACING_WALL, room: number) => {
        e.send("robot", from);
        const start = robot(e); let hit = false;
        const end = drive(e, 5, (r) => { hit ||= r.bumped; return hit; }), went = Math.hypot(end.x - start.x, end.y - start.y);
        if (goal === 3 || went < 60) t.expect(goal === 3 ? 3 : 1, went > 60, `With ${room} mm clear ahead it drove ${went.toFixed(0)} mm.`);
        t.expect(1, went > 60 || goal === 3, "");
        if (went <= 60) return;
        t.expect(goal, !hit, "It ran into the wall.");
        t.expect(goal, hit || Math.max(Math.abs(end.left), Math.abs(end.right)) < 0.03, `After five seconds it's still moving, ${end.mm} mm from the wall.`);
        t.expect(goal, hit || (end.mm >= 100 && end.mm <= 200), `It stopped ${end.mm} mm from the wall${goal === 3 ? ` when it started ${room} mm away` : ""}.`);
      };
      place(2, FACING_WALL, 1050);
      place(3, { x: 200, y: 400, a: 0 }, 340);
      place(3, { x: 900, y: 130, a: Math.PI }, 900);
    },
  },
  {
    slug: "follow-the-line",
    title: "Follow the line",
    summary: "Three sensors, two motors and no remote control: a robot that finds its own way round.",
    intro: [
      "Under the robot's nose are three sensors that see black: `line[2]` on the left, `line[1]` in the middle, `line[0]` on the right. While only the middle one sees the line, all is well.",
      "When the left sensor sees it, the line is bending left, so turn left: slow down or stop the left wheel. The same the other way round. That's all a line follower is, and it's a circuit without a single instruction.",
      "If yours swings wide or loses its way, there are two classic cures. Drive slower: motors can be dimmed like an LED, by switching them on for only some of the time (PWM). And remember: when no sensor sees the line, the last one that did knows where it went.",
    ],
    goals: ["It sets off along the line", "Its sensors keep the line in sight", "It gets all the way round in under 30 seconds"],
    hints: ["Start simple: `assign motor_l = line[2] ? 2'b00 : 2'b10;` and `assign motor_r = line[0] ? 2'b00 : 2'b10;`", "Too wild? A 3-bit counter, with the motors only on while `count < 5`, takes the speed down to about 60%.", "Lost the line? Remember the side it was last seen on: `if (line[2]) side <= 1; else if (line[0]) side <= 0;` and turn that way while `line == 0`."],
    ports: { clk: ["input", 1], line: ["input", 3], motor_l: ["output", 2], motor_r: ["output", 2] },
    sim: { hz: ROBOT_HZ, params: { CLK_HZ: ROBOT_HZ } },
    starter: `module lab (
  input        clk,
  input  [2:0] line,          // 1 over the line: left, middle, right
  output [1:0] motor_l,       // 10 forwards, 01 backwards, 00 stop
  output [1:0] motor_r
);
  // Straight on, whatever the sensors say. It won't get far.
  assign motor_l = 2'b10;
  assign motor_r = 2'b10;
endmodule
`,
    check(t) {
      const e = t.bench(ROBOT_HZ);
      let at = nearest(robot(e)).i, gone = 0, far = 0, when = 0, looks = 0, blind = 0;
      const end = drive(e, 30, (r, time) => {
        const n = nearest(r); let step = n.i - at; if (step > 120) step -= 240; if (step < -120) step += 240;
        at = n.i; gone += step; far = Math.max(far, n.d); when = time; looks++; if (!r.line) blind++;
        return far > 90 || gone >= 240 || (time > 4 && gone < 5);
      });
      t.expect(0, gone >= 5, end.left < 0 && end.right < 0 ? "It drives backwards." : `After ${when.toFixed(0)} seconds it hasn't moved along the line.`);
      t.expect(1, far > 90 || blind <= looks / 4, `None of its sensors saw the line ${Math.round((blind / looks) * 100)}% of the time. Is it turning the right way?`);
      t.expect(1, far <= 90, `It lost the line after ${when.toFixed(1)} seconds, ${Math.round((Math.max(0, gone) / 240) * 100)}% of the way round.`);
      t.expect(2, gone >= 240, `It got ${Math.round((Math.max(0, gone) / 240) * 100)}% of the way round.`);
    },
  },
];
