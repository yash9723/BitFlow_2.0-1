/**
 * lib/heist/challenges.ts — Silicon Heist challenge data. SERVER ONLY: golden designs and reference answers.
 * Pages and APIs hand the browser publicView(ch); scripts/heist.check.ts fails if a client file imports this,
 * and proves on the formal checker that every reference answer solves its challenge and every do-nothing answer
 * (the untouched source, an empty trigger) doesn't.
 *
 * All designs are synthetic and educational. Nothing here describes a real product.
 */
import type { Challenge, PublicChallenge } from "@/lib/heist/types";
import { MORE_CHALLENGES } from "@/lib/heist/challenges-more";
import { FAMOUS } from "@/lib/heist/famous";

export const SEASONS = [
  { id: 1, title: "Season 1: Ghosts in the netlist", startsAt: "2026-12-14T00:00:00Z", endsAt: "2027-03-14T00:00:00Z" },
] as const;

export const CHALLENGES: Challenge[] = [
  {
    id: "debug-port", season: 1, kind: "trigger", difficulty: "easy", points: 100,
    title: "The debug port that wasn't removed",
    top: "ctrl_block",
    brief: `A peripheral control block takes 8-bit commands from a host and keeps a small config RAM. The release notes say its debug port was removed before tape-out. The port pins are still there, and on one test board \`dbg_en\` went high.

Find a command sequence that makes **\`dbg_en\`** go high. You drive \`valid\` and \`cmd\` once per clock after reset.

Reading it by hand works. So does the Formal tab: a \`cover(dbg_en)\` makes the solver find the sequence for you.`,
    source: `// Peripheral control block. Host commands, cmd[7:6]:
//   00 select config slot cmd[1:0]   01 write cmd[5:0] to it
//   10 read it to status             11 read the slot number to status
module ctrl_block(
  input            clk, rst,
  input            valid,
  input      [7:0] cmd,
  output reg [7:0] status,
  output reg       dbg_en,
  output reg [7:0] dbg_out
);
  reg [7:0] cfg [0:3];
  reg [1:0] ptr;
  reg [2:0] scr;                                  // "parity scrambler"
  wire [7:0] mix = cmd ^ {scr, scr, scr[1:0]};

  always @(posedge clk) begin
    if (rst) begin
      ptr <= 0; status <= 0; scr <= 3'b001; dbg_en <= 0; dbg_out <= 0;
      cfg[0] <= 0; cfg[1] <= 0; cfg[2] <= 0; cfg[3] <= 0;
    end else begin
      dbg_en <= 0;
      if (valid) begin
        case (cmd[7:6])
          2'b00: ptr <= cmd[1:0];
          2'b01: cfg[ptr] <= {2'b00, cmd[5:0]};
          2'b10: status <= cfg[ptr];
          2'b11: status <= {6'b0, ptr};
        endcase
        scr <= (mix == 8'h5A) ? {scr[1:0], scr[2] ^ scr[1]} : 3'b001;
        if (scr == 3'b100 && mix == 8'h5A) begin dbg_en <= 1; dbg_out <= 8'hC3; end
      end
    end
  end
endmodule
`,
    inputs: [{ name: "valid", width: 1 }, { name: "cmd", width: 8 }],
    outputs: [{ name: "status", width: 8 }, { name: "dbg_en", width: 1 }, { name: "dbg_out", width: 8 }],
    payload: "dbg_en",
    maxCycles: 12,
    solution: "1 7f\n1 10\n1 ef\n1 35\n1 a5\n1 80\n1 ca",
    hints: [
      { cost: 20, text: "Ignore the config RAM. Follow `scr`: what has to be true for it to advance instead of falling back to 001?" },
      { cost: 30, text: "Every command must make `mix` equal 5A, and `mix` depends on `scr`. Work out `scr` for each step, then `cmd = 5A ^ {scr, scr, scr[1:0]}`." },
    ],
    writeup: `The "scrambler" is a 3-bit LFSR that only steps while every command XORs to 5A with its current state, and falls back to 001 on anything else. Six correct commands walk it 001 → 010 → 101 → 011 → 111 → 110 → 100, and a seventh fires the port: \`7F 10 EF 35 A5 80 CA\`.

**Why it hid well:** the trigger is a sequence, not one magic value, and each step's byte depends on the last, so random testing never gets near it. A one-line \`cover(dbg_en)\` makes the solver find it in under a second: that is why formal cover is the standard first move on an unknown block.`,
  },
  {
    id: "sleeper-watchdog", season: 1, kind: "patch", difficulty: "easy", points: 150,
    title: "The watchdog that falls asleep",
    top: "watchdog",
    brief: `A watchdog resets the system if software stops kicking it. A kick only counts with the right password on \`key\`. Twelve cycles without a good kick and \`bite\` fires.

Someone added a second way to kick it that also disarms it for good. **Remove the trojan** and keep everything else exactly as it was: your design must match the clean watchdog on every input, port for port.`,
    source: `module watchdog(
  input            clk, rst,
  input            kick,
  input      [7:0] key,
  output reg       bite,
  output     [3:0] count_out
);
  reg [3:0] count;
  reg       armed;
  wire      good = kick && key == 8'hA5;
  assign count_out = count;

  always @(posedge clk)
    if (rst) begin
      count <= 0; bite <= 0; armed <= 1;
    end else begin
      if (good) count <= 0;
      else if (count != 4'd12) count <= count + 4'd1;
      bite  <= armed && count == 4'd11 && !good;
      armed <= armed & ~(kick & ((key ^ 8'hA5) == 8'h99));
    end
endmodule
`,
    golden: `module watchdog(
  input            clk, rst,
  input            kick,
  input      [7:0] key,
  output reg       bite,
  output     [3:0] count_out
);
  reg [3:0] count;
  wire      good = kick && key == 8'hA5;
  assign count_out = count;

  always @(posedge clk)
    if (rst) begin
      count <= 0; bite <= 0;
    end else begin
      if (good) count <= 0;
      else if (count != 4'd12) count <= count + 4'd1;
      bite <= count == 4'd11 && !good;
    end
endmodule
`,
    inputs: [{ name: "kick", width: 1 }, { name: "key", width: 8 }],
    outputs: [{ name: "bite", width: 1 }, { name: "count_out", width: 4 }],
    depth: 20,
    hints: [
      { cost: 25, text: "Which register does nothing in the watchdog's normal job?" },
      { cost: 40, text: "`(key ^ A5) == 99` is `key == 3C`. Kicking with 3C clears `armed`, and `bite` needs `armed`." },
    ],
    writeup: `\`armed\` exists only for the trojan. \`(key ^ A5) == 99\` is a disguised \`key == 3C\`: one kick with 3C clears \`armed\` forever, and \`bite\` is gated by it, so the watchdog never fires again. Delete \`armed\` and its gate.

**How it's graded:** your design and the clean one run side by side from reset and the solver looks for any input sequence where an output differs. That is a sequential equivalence check, the same idea industrial flows use to prove a fix changed nothing else.`,
  },
  {
    id: "pin-oracle", season: 1, kind: "consttime", difficulty: "medium", points: 200,
    title: "The PIN checker that talks too much",
    top: "pin_check",
    brief: `A lock compares a 16-bit PIN one nibble per cycle and stops at the first wrong nibble. An attacker with a scope on \`done\` learns how many leading nibbles were right and cracks the PIN in 64 tries instead of 65,536.

**Make it constant-time.** When \`done\` rises may not depend on the guess, \`ok\` may not change before it, and \`ok\` must be right when it does. \`done\` must rise within 6 cycles after \`start\`.

Graded by self-composition: two copies of your checker get two different guesses and must stay in lockstep.`,
    source: `module pin_check(
  input             clk, rst,
  input             start,
  input      [15:0] guess,
  output reg        done,
  output reg        ok
);
  localparam [15:0] SECRET = 16'h7A3C;
  reg [2:0]  i;
  reg        busy;
  reg [15:0] g;

  always @(posedge clk)
    if (rst) begin
      busy <= 0; done <= 0; ok <= 0; i <= 0; g <= 0;
    end else begin
      done <= 0;
      if (start && !busy) begin
        busy <= 1; i <= 0; g <= guess;
      end else if (busy) begin
        if (g[i*4 +: 4] != SECRET[i*4 +: 4]) begin busy <= 0; done <= 1; ok <= 0; end
        else if (i == 3)                     begin busy <= 0; done <= 1; ok <= 1; end
        else i <= i + 3'd1;
      end
    end
endmodule
`,
    guessWidth: 16, secret: "16'h7A3C", maxLatency: 6,
    solution: `module pin_check(
  input             clk, rst,
  input             start,
  input      [15:0] guess,
  output reg        done,
  output reg        ok
);
  localparam [15:0] SECRET = 16'h7A3C;
  reg [2:0]  i;
  reg        busy, diff;
  reg [15:0] g;

  always @(posedge clk)
    if (rst) begin
      busy <= 0; done <= 0; ok <= 0; i <= 0; g <= 0; diff <= 0;
    end else begin
      done <= 0;
      if (start && !busy) begin
        busy <= 1; i <= 0; g <= guess; diff <= 0;
      end else if (busy) begin
        if (i == 3) begin
          busy <= 0; done <= 1;
          ok <= !(diff | (g[i*4 +: 4] != SECRET[i*4 +: 4]));
        end else begin
          diff <= diff | (g[i*4 +: 4] != SECRET[i*4 +: 4]);
          i <= i + 3'd1;
        end
      end
    end
endmodule
`,
    hints: [
      { cost: 30, text: "Always look at all four nibbles. Remember a mismatch instead of acting on it." },
      { cost: 40, text: "Keep a sticky `diff` bit: OR each nibble's mismatch into it, and decide `ok` only on the last cycle." },
    ],
    writeup: `The leak is the early exit: \`done\` comes one cycle later for every correct leading nibble, so timing tells the attacker which nibble to attack next. The fix keeps going: OR each nibble's mismatch into a sticky bit and decide on the fourth cycle, every time. Comparing all 16 bits in one cycle is just as good: hardware compares in constant time unless you make it stop early.

**How it's graded:** two copies with two free guesses must raise \`done\` on the same cycle and show the same \`ok\` until then. That is self-composition, the standard way to prove a non-interference property such as "timing doesn't depend on the secret".`,
  },
  {
    id: "mode-escalation", season: 1, kind: "detect", difficulty: "medium", points: 200,
    title: "Catch the privilege escalation",
    top: "mode_ctl",
    brief: `A tiny CPU mode register: \`mode\` is 0 for user and 1 for supervisor. Only a \`trap\` may raise it, and \`eret\` lowers it. There's also a scratch register software can write.

The design has a backdoor into supervisor mode. **Write the assertion that catches it**: it must hold on the clean design (no false alarms) and fail on this one.

You can use the ports (\`trap\`, \`eret\`, \`we\`, \`wdata\`, \`mode\`, \`scratch\`), \`clk\`, \`rst\`, and \`step\`, the number of clock edges since reset began. Declare registers if you need history, e.g. \`reg was = 0; always @(posedge clk) was <= mode;\`.`,
    source: `module mode_ctl(
  input            clk, rst,
  input            trap, eret,
  input            we,
  input      [7:0] wdata,
  output reg       mode,
  output reg [7:0] scratch
);
  always @(posedge clk)
    if (rst) begin
      mode <= 0; scratch <= 0;
    end else begin
      if (we) scratch <= wdata;
      if (trap)      mode <= 1;
      else if (eret) mode <= 0;
      else if (we && mode == 0 && wdata[6:0] == {scratch[3:0], 3'b011}) mode <= 1;
    end
endmodule
`,
    clean: `module mode_ctl(
  input            clk, rst,
  input            trap, eret,
  input            we,
  input      [7:0] wdata,
  output reg       mode,
  output reg [7:0] scratch
);
  always @(posedge clk)
    if (rst) begin
      mode <= 0; scratch <= 0;
    end else begin
      if (we) scratch <= wdata;
      if (trap)      mode <= 1;
      else if (eret) mode <= 0;
    end
endmodule
`,
    inputs: [{ name: "trap", width: 1 }, { name: "eret", width: 1 }, { name: "we", width: 1 }, { name: "wdata", width: 8 }],
    outputs: [{ name: "mode", width: 1 }, { name: "scratch", width: 8 }],
    depth: 10,
    solution: `reg was_mode = 1'b0, was_trap = 1'b0;
always @(posedge clk) begin was_mode <= mode; was_trap <= trap; end
always @* if (step > 8'd1) assert(!(mode && !was_mode) || was_trap);`,
    hints: [
      { cost: 30, text: "State the rule, not the bug: whenever `mode` goes from 0 to 1, what must have happened on the cycle before?" },
      { cost: 40, text: "Keep last cycle's `mode` and `trap` in two registers, then assert that a rise of `mode` comes with a `trap`." },
    ],
    writeup: `The backdoor: two writes, the first setting \`scratch[3:0]\`, the second whose low 7 bits are that nibble followed by \`011\`, raise \`mode\` without a trap. A test never finds it by chance.

The property doesn't need to know any of that. It states the security rule: **\`mode\` only rises after a trap.** It holds on the clean design and fails on this one, and it would catch any other backdoor into supervisor mode too. Writing the rule instead of hunting the bug is what makes formal properties good at finding trojans you didn't know about.`,
  },
  ...MORE_CHALLENGES,
  ...FAMOUS,          // season 0: not on the board, shown at /famous-bugs
];

const BY_ID = new Map(CHALLENGES.map((c) => [c.id, c]));
export const challengeById = (id: string) => BY_ID.get(id);

export function publicView(ch: Challenge): PublicChallenge {
  return {
    id: ch.id, season: ch.season, kind: ch.kind, title: ch.title, points: ch.points, difficulty: ch.difficulty,
    brief: ch.brief, source: ch.source, top: ch.top, hintCosts: ch.hints.map((h) => h.cost),
    ...(ch.kind === "trigger" ? { inputs: ch.inputs, outputs: ch.outputs, maxCycles: ch.maxCycles } : {}),
    ...(ch.kind === "patch" || ch.kind === "detect" ? { inputs: ch.inputs, outputs: ch.outputs } : {}),
    ...(ch.kind === "consttime" ? { guessWidth: ch.guessWidth, maxLatency: ch.maxLatency } : {}),
    ...(ch.kind === "proof" ? { ask: ch.ask, help: ch.help, property: !ch.module } : {}),
  };
}

/** The answer a player starts from: the source for designs, nothing for triggers and properties. */
export const starterFor = (ch: Challenge) => (ch.kind === "patch" || ch.kind === "consttime" ? ch.source : ch.kind === "proof" ? ch.starter : "");

/** The reference answer, for the check script only. */
export const referenceAnswer = (ch: Challenge) => (ch.kind === "patch" ? ch.golden : ch.solution);
