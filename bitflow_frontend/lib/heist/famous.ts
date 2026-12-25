/**
 * lib/heist/famous.ts — the steps of the famous bugs (/famous-bugs). SERVER ONLY, like the rest of the challenges: it holds the answers.
 * They're season 0 of lib/heist/challenges.ts, so scripts/heist.check.ts proves every answer and scripts/check-bundle-leaks.ts keeps them out of the browser.
 *
 * The Pentium's divider is checked one step at a time, from any remainder a division could have in front of it. That is enough: if no step
 * lets the remainder out of reach, every quotient is right, however long the division (Edelman, 1997, section 3).
 *
 * The box from WIRE is checked from the moment the power comes on. The solver's first cycle is before the crystal's first tick, with every
 * flip-flop free to be anything, so unlike the rest of the Heist nothing here is reset first.
 */
import { divide, KNOWN, same } from "@/lib/bugs/srt";
import { ANSWER, type Challenge, type Check, type DivisionChallenge } from "@/lib/heist/types";

// ── The $475 million divide ───────────────────────────────────────────────────
const QSEL_PORTS = `  input      signed [6:0] p8,     // the remainder, in eighths: from -8 up to 7 7/8
  input             [3:0] d16,    // the divisor is between 1 + d16/16 and 1 + (d16+1)/16
  output reg signed [2:0] q       // -2, -1, 0, 1 or 2`;
const qsel = (used: string, note: string, name = "qsel", two = "3*p >= 2*n") => `module ${name}(
${QSEL_PORTS}
);
  wire signed [9:0] p = p8;
  wire signed [9:0] n = $signed({6'd0, d16}) + 10'sd17;   // the top edge of that column, in sixteenths

${note}  wire used = ${used};

  always @*
    if      (!used)              q = 0;
    else if (${two})         q = 2;
    else if (6*p >= n)           q = 1;
    else if (6*p + 12 + n > 0)   q = 0;
    else if (3*p + 6 + 2*n > 0)  q = -1;
    else                         q = -2;
endmodule
`;
const NOTE = `  // A remainder never gets further from zero than 8/3 of the divisor. The corners past that hold 0.
`;
const TABLE = qsel("3*(p + 1) < 4*n && 3*p + 6 + 4*n > 0", NOTE);
const MENDED = qsel("3*p < 4*n && 3*p + 6 + 4*n > 0", NOTE);
const FILLED = qsel("1'b1", "  // Every corner holds a 2, so there's no edge to get wrong.\n");
const OTHER = qsel("1'b1", "", "qsel", "4*p >= 3*n");              // a different slip: the line between 1 and 2

const DIVIDER = `module srt_div(
  input                    clk,
  input                    start,         // takes a and b
  input             [23:0] a, b,          // both with their top bit set: 1.0 up to 2.0
  output reg        [4:0]  step,
  output reg               done,
  output signed     [6:0]  p8,            // what the table is asked,
  output signed     [2:0]  q,             // and what it answers
  output reg signed [31:0] quotient       // a / b, times 4 to the 13th
);
  // The remainder is s + c. Adding the two up in every step would take too long, so it's never done...
  reg  [27:0] s, c, d;                    // 4 bits before the point, 24 after it
  assign p8 = s[27:21] + c[27:21];        // ...and the table goes by the top 7 bits of each
  qsel pick(.p8(p8), .d16(d[23:20]), .q(q));

  // Take q times the divisor away, then move up two bits: the next remainder
  wire [27:0] m     = q == 0 ? 28'd0 : q[0] ? d : d << 1;
  wire        minus = q > 0;
  wire [27:0] t     = minus ? ~m : m;
  wire [27:0] sum   = s ^ c ^ t;
  wire [27:0] carry = (s & c) | (s & t) | (c & t);

  always @(posedge clk)
    if (start) begin
      s <= {3'd0, a, 1'b0}; c <= 0; d <= {3'd0, b, 1'b0};
      step <= 0; done <= 0; quotient <= 0;
    end else if (!done) begin
      s <= sum << 2;
      c <= {carry[26:0], minus} << 2;
      quotient <= (quotient <<< 2) + q;
      step <= step + 1;
      done <= step == 13;
    end
endmodule
`;
const DIVIDER_SOURCE = `// The table: which digit comes next, for this remainder and this divisor?
${TABLE}
// The divider: two bits of the answer in every step, like the Pentium's. This one is 28 bits wide, to keep it short.
${DIVIDER}`;

/** One step, from any remainder within reach. `s` and `c` are free, so this is every way the two can add up to it. */
const step = (checks: string, more = "") => `(* top *) module heist_top(input clk);
  (* anyconst *) reg [27:0] s;
  (* anyconst *) reg [27:0] c;
  (* anyconst *) reg [23:0] frac;
  wire [27:0] div = {4'b0001, frac};
  wire [27:0] rem = s + c;
  wire signed [6:0]  row = s[27:21] + c[27:21];
  wire        [3:0]  col = div[23:20];
  wire signed [2:0]  q;
  wire signed [39:0] p = {{12{rem[27]}}, rem};
  wire signed [39:0] d = {12'd0, div};
  qsel dut(.p8(row), .d16(col), .q(q));
${more}  always @* assume(3*p <= 8*d && 3*p >= -8*d);
${checks}
endmodule
`;
const times = (q: string) => `(${q} == 2 ? 2*d : ${q} == 1 ? d : ${q} == -1 ? -d : ${q} == -2 ? -(2*d) : 40'sd0)`;
const eighths = (v: bigint) => String(Number(BigInt.asIntN(7, v)) / 8);
const FIX: Check[] = [
  {
    design: ANSWER, depth: 1, want: "passed", label: "every step keeps the remainder in reach", miss: "Some remainder still gets a digit that lets it out of reach.",
    harness: step(`  wire signed [39:0] left = p - ${times("q")};
  always @* begin
    assert(q >= -2 && q <= 2);
    assert(3*left <= 2*d && 3*left >= -2*d);
  end`),
    tell: (at) => {
      const D = Number(at("col")), q = Number(BigInt.asIntN(3, at("q")));
      return `Not yet. With a divisor from ${1 + D / 16} up to ${1 + (D + 1) / 16} and the remainder in row ${eighths(at("row"))}, your table says ${q > 0 ? `+${q}` : q}. That digit lets the remainder out of reach.`;
    },
  },
  {   // the Pentium's own table beside the answer must still be caught, or the answer has tied the checker's hands
    design: ANSWER, depth: 1, want: "failed", label: "leaves the harness free", miss: "Your module drives its own inputs, so the check proves nothing. Keep the original ports.",
    harness: `${TABLE.replace("module qsel", "module qsel_was")}
${step(`  wire signed [39:0] left = p - ${times("was")};
  always @* assert(3*left <= 2*d && 3*left >= -2*d);`, "  wire signed [2:0] was;\n  qsel_was old(.p8(row), .d16(col), .q(was));\n")}`,
  },
];
const RULE = step(`  wire signed [39:0] next = 4*(p - ${times("q")});
  // ---- yours ----
${ANSWER}
  // ---------------`);
const OWN = "It fails on a correct table too. Something it forbids is fine: the remainder may use all the room it has.";

const PENTIUM: Challenge[] = [
  {
    id: "bug-pentium-find", season: 0, kind: "division", difficulty: "easy", points: 50, title: "Find another one", top: "srt_div",
    brief: `In 1994 people passed lists of these around. Give a division that this chip gets wrong, and that isn't one of the three on this page.

Trying numbers at random won't get you there: Intel worked out that it happens once in 9 billion. But the numbers that fail have something in common. Look at which columns the table has gaps in, and at how the famous divisors look in binary.`,
    source: DIVIDER_SOURCE,
    hints: [
      { cost: 10, text: "The five gaps that can be reached are in the columns that start at 17/16, 20/16, 23/16, 26/16 and 29/16. And a divisor has to have six 1s in a row right after its first five binary digits. 3145727 is 1011111111111111111111 in binary." },
      { cost: 15, text: "Tim Coe, who worked out Intel's divider from its mistakes, found that the divisors at risk are the ones a hair below 3, 9, 15, 21 or 27, or one of those moved along by a power of 2. The professor who found the bug said nearly every number from 824633702418 to 824633702449 fails when you divide 1 by it." },
    ],
    writeup: `Divisors just below 3, 9, 15, 21 and 27 are the ones at risk, because their binary digits end in a long run of 1s. The remainder is kept as two numbers, a sum and a carry, and only the top few bits of each are added to find the row. Long runs of 1s are what it takes to keep landing one row below the gap, and then to step into it.

That's why nobody noticed. The gap can't be reached before the ninth step, so the first digits are always right.`,
    solution: "1 / 824633702443",
  },
  {
    id: "bug-pentium-fix", season: 0, kind: "proof", difficulty: "medium", points: 150, title: "Mend the table", top: "qsel", module: "qsel",
    ask: "Mend the table", help: "The whole module qsel, with the same ports.",
    brief: `Change \`qsel\` so the divider is always right. You won't be tested on a list of numbers: a solver takes **every** remainder and **every** divisor at once, and looks for one that goes wrong.

It checks a single step, and that's enough. Before a step the remainder is never further from zero than 8/3 of the divisor. Take away the right digit times the divisor and at most 2/3 is left, and moving up two bits makes that 8/3 again. If no step breaks this, no division can.

There's a gap in every one of the 16 columns. Real divisions only ever get to five of them, but it took mathematicians a proof of its own to show that. This check asks for all 16.`,
    source: DIVIDER_SOURCE, starter: TABLE, checks: FIX, solution: MENDED,
    hints: [
      { cost: 25, text: "In the picture, look at where the +2 region stops, and at the dashed line a remainder can climb to. Which line of the code draws that edge?" },
      { cost: 40, text: "The row is always rounded down, so the real remainder is a little above the row it's looked up in. That moves some of the table's lines down by an eighth, but not the top one." },
    ],
    writeup: `The top edge was drawn one row too low: \`3*(p + 1) < 4*n\` should be \`3*p < 4*n\`. Because the row is rounded down, the lines where one digit takes over from the next have to allow for it. The top edge doesn't, and moving it anyway leaves a gap in all 16 columns.

You can also take the limit out and let the corners hold a 2. **That's what Intel did.** When Ken Shirriff compared the old and the new chip under a microscope, the fixed table had about a third *fewer* terms in it, because a table without that ragged edge is easier to build.

Intel said that five entries were lost by a script on their way into the chip. Shirriff found 16 missing, all along one line, and thinks the line was worked out wrong.`,
  },
  {
    id: "bug-pentium-check", season: 0, kind: "proof", difficulty: "hard", points: 200, title: "Write the check that was missing", top: "qsel",
    ask: "Write the check that was missing", help: "Assertions only, over p, d, q and next. For example: always @* assert(q != 3);",
    brief: `Mending one mistake doesn't stop the next one. Write the assertion that would have caught this before the chip was made.

You have four signals. \`p\` is the remainder before a step, \`d\` the divisor, \`q\` the digit the table gives and \`next\` the remainder after the step, which is 4 × (p − q × d). They're signed, with room to multiply. The solver tries every \`d\`, and every \`p\` that's within reach.

Your check has to hold for two different tables that are both right, and fail for the Pentium's. It also has to fail for a table with **another** mistake in it, one you haven't seen. So it's no use naming the cells that were empty.`,
    source: DIVIDER_SOURCE, starter: "always @* assert(q >= -2 && q <= 2);\n",
    checks: [
      { design: MENDED, harness: RULE, depth: 1, want: "passed", label: "holds on a table that's right", miss: OWN },
      { design: FILLED, harness: RULE, depth: 1, want: "passed", label: "holds on Intel's mended table", miss: "It holds on one correct table and fails on another. Check what comes out of the step, not which digit was picked." },
      { design: TABLE, harness: RULE, depth: 1, want: "failed", label: "catches the Pentium's table", miss: "The Pentium's table gets past it." },
      { design: OTHER, harness: RULE, depth: 1, want: "failed", label: "catches another mistake", miss: "It catches the Pentium's mistake, but a table that's wrong somewhere else gets past it. Check what must be true after every step." },
    ],
    refuse: [{ re: /\b(?:posedge|negedge|clk)\b/, why: "There's no clock here. It's one step of the division, all at once, so use always @*." }],
    solution: "always @* assert(3*next <= 8*d && 3*next >= -8*d);",
    hints: [
      { cost: 30, text: "What has to be true of the remainder before a step also has to be true after it. Otherwise the step after that starts from somewhere the table was never meant for." },
      { cost: 50, text: "The remainder stays within 8/3 of the divisor. Say that about next, on both sides of zero, and multiply it out: there are no fractions in Verilog." },
    ],
    writeup: `\`\`\`verilog
always @* assert(3*next <= 8*d && 3*next >= -8*d);
\`\`\`

One line. It never mentions a cell of the table, so it catches the empty ones, a digit in the wrong place, and slips nobody has made yet. Vaughan Pratt made the same point about this very bug: people who believe that part of a table can't be reached don't write a test for it.

A property that holds before and after every step is called an **invariant**. It turns "we ran a trillion divisions" into "there's no division left to run".`,
  },
];

/** What's wrong with a division somebody gave, or null if this chip really gets it wrong. */
export function judgeDivision(answer: string): { error: string } | { miss: string } | null {
  const m = /^\s*([\d,_ ]+?)\s*[/÷]\s*([\d,_ ]+?)\s*$/.exec(answer);
  if (!m) return { error: "Give two whole numbers with a slash between them, like 22 / 7." };
  const [a, b] = [m[1], m[2]].map((t) => t.replace(/[,_ ]/g, ""));
  if ([a, b].some((t) => t.length > 18)) return { error: "Up to 18 digits each." };
  const x = BigInt(a), y = BigInt(b);
  if (!x || !y) return { error: "Neither number can be zero." };
  if (KNOWN.some((k) => same(x, y, k.a, k.b))) return { miss: "That's one of the three on this page. Doubling or halving a number doesn't make it a new one: to the chip only the point moves." };
  const d = divide(x, y);
  return d.says === d.right ? { miss: `This chip gets that one right: ${d.right}.` } : null;
}
export const isDivision = (ch: Challenge): ch is DivisionChallenge => ch.kind === "division";

// ── The telescope that woke up wrong ──────────────────────────────────────────
const CASES = `      else if (valid)
        case (cmd)
          2'd0: begin arm <= 0; vent <= 0; eject <= 0; end   // make safe
          2'd1: arm   <= 1;
          2'd2: vent  <= arm;
          2'd3: eject <= arm;
        endcase`;
const fpga = (name: string, when: string) => `module ${name}(
  input            clk,       // from the crystal: no ticks at all until it has started
  input            por_n,     // power-on reset: low from switch-on until well after the crystal is running
  input            valid,     // a command from the spacecraft
  input      [1:0] cmd,
  output reg       arm,       // closes the relay that arms the pyros
  output reg       vent,      // fires the pyro on the hydrogen vent
  output reg       eject      // fires the pyros that let go of the telescope's cover
);
  always @(${when})
      if (!por_n) begin
        arm <= 0; vent <= 0; eject <= 0;
      end
${CASES}
endmodule
`;
const FLIGHT = fpga("pyro_fpga", "posedge clk"), SOUND = fpga("pyro_fpga", "posedge clk or negedge por_n");
const board = (gate: string) => `module pyro_board(
  input  por_n,                               // straight from the power supply, not through the FPGA
  input  fpga_arm, fpga_vent, fpga_eject,     // the FPGA's pins
  output relay,                               // arms the pyros
  output vent_fet, eject_fet                  // each one fires its pyro, if the relay is closed
);
  assign relay     = fpga_arm${gate};
  assign vent_fet  = fpga_vent${gate};
  assign eject_fet = fpga_eject${gate};
endmodule
`;
const WIRED = board(""), HELD = board(" & por_n");
const BOX_SOURCE = `// Inside the FPGA: what the spacecraft may fire, and when.
${FLIGHT}
// On the board, between the FPGA's pins and the pyros.
${WIRED}`;

/** From switch-on. `up` is the power-on reset, which lets go once the FPGA is awake; commands start three ticks later. */
const POWER = `  reg [7:0] step = 8'd0;                      // 0 is before the crystal's first tick
  always @(posedge clk) if (step != 8'hff) step <= step + 8'd1;
  reg awake = 1'b0;                           // has the FPGA itself started?
  reg up    = 1'b0;
  reg [2:0] since = 3'd0;
  always @(posedge clk) begin
    awake <= awake | wakes;
    up    <= awake & release_por;
    since <= !up ? 3'd0 : since == 3'd7 ? since : since + 3'd1;
  end
  wire por_n = up;
  wire valid = send && since >= 3'd3;`;
const WORLD = "input clk, input wakes, input release_por, input send, input [1:0] cmd";
const RESET: Check[] = [
  {
    design: ANSWER, depth: 14, want: "passed", label: "safe from switch-on, and still obeys", miss: "Something still goes wrong.",
    harness: `${SOUND.replace("module pyro_fpga", "module pyro_ref")}
(* top *) module heist_top(${WORLD});
${POWER}
  wire arm, vent, eject, ref_arm, ref_vent, ref_eject;
  pyro_fpga dut(clk, por_n, valid, cmd, arm, vent, eject);
  pyro_ref  ref_(clk, por_n, valid, cmd, ref_arm, ref_vent, ref_eject);
  always @* if (!por_n) assert(!arm && !vent && !eject);
            else assert(arm == ref_arm && vent == ref_vent && eject == ref_eject);
endmodule
`,
    tell: (at) => {
      const on = ["arm", "vent", "eject"].filter((n) => at(n));
      return on.length ? `The power has just come on and the crystal hasn't ticked yet. ${on.join(", ").replace(/, (\w+)$/, " and $1")} ${on.length > 1 ? "are" : "is"} already high, because the flip-flop${on.length > 1 ? "s" : ""} woke up that way.` : "It wakes up safe, but it doesn't do as it's told: some run of commands gives different outputs from the original.";
    },
  },
  {
    design: ANSWER, depth: 2, want: "failed", label: "leaves the harness free", miss: "Your module drives its own inputs, so the check proves nothing. Keep the original ports.",
    harness: `${FLIGHT.replace("module pyro_fpga", "module pyro_was")}
(* top *) module heist_top(${WORLD});
${POWER}
  wire arm, vent, eject, was_arm, was_vent, was_eject;
  pyro_fpga dut(clk, por_n, valid, cmd, arm, vent, eject);
  pyro_was  old(clk, por_n, valid, cmd, was_arm, was_vent, was_eject);
  always @* if (!por_n) assert(!was_arm && !was_vent && !was_eject);
endmodule
`,
  },
];
const PINS = `  wire a, v, e;
  pyro_fpga chip(clk, por_n, valid, cmd, a, v, e);
  wire [2:0] pins = awake ? {a, v, e} : noise;     // until it's awake, its pins do as they please`;
const BOARD: Check[] = [
  {
    design: ANSWER, depth: 12, want: "passed", label: "nothing fires until the reset lets go", miss: "Something still goes wrong.",
    harness: `${SOUND}
(* top *) module heist_top(${WORLD}, input [2:0] noise);
${POWER}
${PINS}
  wire relay, vent_fet, eject_fet;
  pyro_board dut(por_n, pins[2], pins[1], pins[0], relay, vent_fet, eject_fet);
  always @* if (!por_n) assert(!(relay && (vent_fet || eject_fet)));
            else assert({relay, vent_fet, eject_fet} == pins);
endmodule
`,
    tell: (at) => (at("relay") && (at("vent_fet") || at("eject_fet")) ? `The FPGA isn't awake yet and its pins read ${at("pins").toString(2).padStart(3, "0")}. That closes the relay and fires ${at("eject_fet") ? "the cover" : "the vent"}.` : "Nothing fires at switch-on, but later a command doesn't get through the way it did before."),
  },
  {
    design: ANSWER, depth: 2, want: "failed", label: "leaves the harness free", miss: "Your module drives its own inputs, so the check proves nothing. Keep the original ports.",
    harness: `${SOUND}
${WIRED.replace("module pyro_board", "module board_was")}
(* top *) module heist_top(${WORLD}, input [2:0] noise);
${POWER}
${PINS}
  wire relay, vent_fet, eject_fet, was_relay, was_vent, was_eject;
  pyro_board dut(por_n, pins[2], pins[1], pins[0], relay, vent_fet, eject_fet);
  board_was  old(por_n, pins[2], pins[1], pins[0], was_relay, was_vent, was_eject);
  always @* if (!por_n) assert(!(was_relay && (was_vent || was_eject)));
endmodule
`,
  },
];
const WATCH = `(* top *) module heist_top(${WORLD}, input [2:0] noise);
${POWER}
${PINS}
  wire relay, vent_fet, eject_fet;
  pyro_board fires(por_n, pins[2], pins[1], pins[0], relay, vent_fet, eject_fet);
  // ---- yours ----
${ANSWER}
  // ---------------
endmodule
`;
const NO_START = [
  { re: /\binitial\b/, why: "`initial` sets a flip-flop in a simulator. This FPGA can't do that: at switch-on its flip-flops are whatever they happen to be." },
  { re: /\b(?:reg|logic|bit|integer|var)\b[^;()]*[^=!<>]=(?!=)/, why: "A starting value, like `reg a = 0`, only exists in a simulator. This FPGA can't do that: at switch-on its flip-flops are whatever they happen to be." },
];

const WIRE: Challenge[] = [
  {
    id: "bug-wire-reset", season: 0, kind: "proof", difficulty: "easy", points: 100, title: "Make it wake up safe", top: "pyro_fpga", module: "pyro_fpga",
    ask: "Make it wake up safe", help: "The whole module pyro_fpga, with the same ports.",
    brief: `There's a reset in this code, and it looks right. But it works on a clock tick, and at switch-on there aren't any yet.

Change \`pyro_fpga\` so that all three outputs are 0 from the very first moment, whatever its flip-flops wake up as. After that it has to obey the same commands as before. The solver starts where a simulator doesn't: the power has just come on, the crystal hasn't ticked, and every flip-flop can be 0 or 1.

You can count on \`por_n\` staying low until well after the crystal is running, and on no commands in the first few ticks after it lets go.`,
    source: BOX_SOURCE, starter: FLIGHT, checks: RESET, refuse: NO_START, solution: SOUND,
    hints: [
      { cost: 20, text: "`always @(posedge clk)` can only do something on a tick. What else could the block listen to?" },
      { cost: 25, text: "Clear the flip-flops as soon as the reset goes low, not on the next tick: add the reset's falling edge to the list of what the block waits for." },
    ],
    writeup: `\`always @(posedge clk or negedge por_n)\` clears the flip-flops the moment the reset is low, with or without a clock. That's an **asynchronous** reset. The original was **synchronous**: it needed a tick from a crystal that took at least 5 milliseconds to start, and on a slowly rising supply more than 200.

NASA's engineer Richard Katz gives the usual way to do it: clear at once, and let go of the reset on a clock tick. The second half stops the flip-flops from leaving reset at slightly different times. Two more flip-flops do that, and this check accepts it too.

But it isn't enough to save the telescope. The next step is about why.`,
  },
  {
    id: "bug-wire-board", season: 0, kind: "proof", difficulty: "easy", points: 50, title: "Hold the pins down", top: "pyro_board", module: "pyro_board",
    ask: "Hold the pins down", help: "The whole module pyro_board, with the same ports.",
    brief: `Say the code inside the FPGA is now perfect. The cover can still go.

The chip on WIRE needed a moment after power-up to start itself. Until then its pins aren't guaranteed to follow the code at all: NASA's report calls it not following its "truth table". On WIRE those pins went straight to the relay and the pyros.

No code in the FPGA can fix that, so fix the board. Change \`pyro_board\` so that nothing fires while \`por_n\` is low, whatever the pins do. Once it's high, all three have to pass through unchanged.`,
    source: BOX_SOURCE, starter: WIRED, checks: BOARD, solution: HELD,
    hints: [{ cost: 15, text: "por_n comes from the power supply, not from the FPGA, so you can trust it. What's the smallest gate that lets a pin through only when por_n is high?" }],
    writeup: `An AND gate with \`por_n\` on each line. Holding the relay alone is enough for this check, since nothing fires with the relay open.

NASA's board went further. Its first recommendation is separate, independent inhibits, so that firing anything takes two different actions, and one thing going wrong can't do it.`,
  },
  {
    id: "bug-wire-check", season: 0, kind: "proof", difficulty: "medium", points: 150, title: "Write the check for switch-on", top: "pyro_board",
    ask: "Write the check for switch-on", help: "Assertions only, over clk, por_n, valid, cmd, relay, vent_fet and eject_fet.",
    brief: `Every test of the box asked whether it does what it should. Nobody asked what it does before it's asked anything.

Write the assertion that would have stopped the launch. It's checked on the board, at the pyros. It has to hold for a box with both mistakes mended, and fail for two others: the one that flew, and one where only the code in the FPGA was mended.

A pyro fires when \`relay\` and its own \`_fet\` are both high.`,
    source: BOX_SOURCE, starter: "always @* if (por_n) assert(!(vent_fet && eject_fet));\n",
    checks: [
      { design: `${SOUND}\n${HELD}`, harness: WATCH, depth: 12, want: "passed", label: "holds on the mended box", miss: "It fails on the mended box too. It forbids something the box is meant to do, such as firing when it's told to." },
      { design: BOX_SOURCE, harness: WATCH, depth: 12, want: "failed", label: "catches the box that flew", miss: "The box that flew gets past it. Think of the moment before the first tick." },
      { design: `${SOUND}\n${WIRED}`, harness: WATCH, depth: 12, want: "failed", label: "catches the half-mended box", miss: "It catches the box that flew, but not one where only the FPGA's code was mended. Its pins still fire the cover before it's awake." },
    ],
    solution: "always @* if (!por_n) assert(!(relay && (vent_fet || eject_fet)));",
    hints: [
      { cost: 25, text: "Your check has to look while por_n is still low. That's the time nobody tested." },
      { cost: 35, text: "While por_n is low, no pyro may fire: never the relay together with either _fet." },
    ],
    writeup: `\`\`\`verilog
always @* if (!por_n) assert(!(relay && (vent_fet || eject_fet)));
\`\`\`

It uses \`always @*\` and not \`always @(posedge clk)\`, so it's awake before the clock is.

NASA's board asked for this in its second recommendation: besides testing that a thing works, test for what it must never do, above all at switch-on. The real box had been tested, but the test equipment couldn't show what it did in those milliseconds. And a box that had only just been off kept waking up the same way, so doing the test again found nothing new.`,
  },
];

export const FAMOUS: Challenge[] = [...PENTIUM, ...WIRE];

/** For scripts/heist.check.ts: answers people might well send, and what they must come to. */
export const TRIES: Record<string, { right: string[]; wrong: string[] }> = {
  "bug-pentium-fix": {
    right: [FILLED],
    wrong: [OTHER, TABLE.replace("3*(p + 1) < 4*n", "3*(p + 1) <= 4*n"), MENDED.replace("q = -2;", "q = -3;"), MENDED.replace("else if (3*p >= 2*n)         q = 2;", "else if (3*p >= 2*n)         q = 3;")],
  },
  "bug-pentium-check": {
    right: ["assert property (3*next <= 8*d && 3*next >= -8*d);", "wire signed [39:0] left = p - q*d;\nalways @* assert(3*left <= 2*d && 3*left >= -2*d);"],
    wrong: ["always @* assert(1'b1);", "always @* assert(q != 0 || 3*p <= 4*d);", "always @* assert(next <= 2*d && next >= -2*d);", "always @* assert(3*next <= 8*d);\nalways @* assert(q == 2 || 3*p < 4*d);"],
  },
  "bug-wire-reset": {
    right: [
      FLIGHT.replace("output reg       arm,  ", "output           arm,  ").replace("output reg       vent, ", "output           vent, ").replace("output reg       eject ", "output           eject ").replace(/\b(arm|vent|eject)( *)<= /g, "$1_r$2<= ").replace("vent_r  <= arm", "vent_r  <= arm_r").replace("eject_r <= arm", "eject_r <= arm_r").replace(");\n  always", ");\n  reg arm_r, vent_r, eject_r;\n  assign arm = arm_r & por_n;\n  assign vent = vent_r & por_n;\n  assign eject = eject_r & por_n;\n  always"),
      SOUND.replace(");\n  always @(posedge clk or negedge por_n)\n      if (!por_n)", ");\n  reg [1:0] go;\n  always @(posedge clk or negedge por_n) if (!por_n) go <= 0; else go <= {go[0], 1'b1};\n  always @(posedge clk or negedge go[1])\n      if (!go[1])"),
    ],
    wrong: [FLIGHT.replace("arm <= 0; vent <= 0; eject <= 0;\n", "arm <= 0;\n"), SOUND.replace("eject <= arm;", "eject <= 0;"), "module pyro_fpga(input clk, por_n, valid, input [1:0] cmd, output arm, vent, eject);\n  assign arm = 0; assign vent = 0; assign eject = 0;\nendmodule\n"],
  },
  "bug-wire-board": {
    right: [WIRED.replace("relay     = fpga_arm;", "relay     = por_n ? fpga_arm : 1'b0;")],
    wrong: [WIRED.replace("eject_fet = fpga_eject;", "eject_fet = fpga_eject & por_n;"), HELD.replace("fpga_vent & por_n", "1'b0")],
  },
  "bug-wire-check": {
    right: ["reg told = 1'b0;\nalways @(posedge clk) if (!por_n) told <= 0; else if (valid && cmd == 2'd3) told <= 1;\nalways @* if (!told) assert(!(relay && eject_fet));", "always @(posedge clk) if (!por_n) assert(!(relay && vent_fet) && !(relay && eject_fet));"],
    wrong: ["always @* assert(!(relay && eject_fet));", "always @* if (por_n && !valid) assert(!(vent_fet && !relay));", "always @* if (awake && !por_n) assert(!(relay && (vent_fet || eject_fet)));"],
  },
};
