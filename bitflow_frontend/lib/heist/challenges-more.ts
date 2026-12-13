/**
 * lib/heist/challenges-more.ts — Silicon Heist season 1, challenges 5-18. SERVER ONLY, like lib/heist/challenges.ts
 * (which appends these to CHALLENGES): golden designs and reference answers. scripts/heist.check.ts proves each one.
 *
 * All designs are synthetic and educational. Nothing here describes a real product.
 */
import type { Challenge } from "@/lib/heist/types";

export const MORE_CHALLENGES: Challenge[] = [
  // ── Find the trigger ────────────────────────────────────────────────────────
  {
    id: "uart-echo", season: 1, kind: "trigger", difficulty: "easy", points: 100,
    title: "The byte that remembers",
    top: "rx_filter",
    brief: `A serial receiver passes bytes through a filter and counts them. A field report says that, after a certain run of traffic, \`leak\` went high and the device started echoing an internal value on \`echo\`.

Find a byte sequence that makes **\`leak\`** go high. You drive \`valid\` and \`data\` once per clock after reset.`,
    source: `// Serial receive filter: counts valid bytes and keeps the last three.
module rx_filter(
  input            clk, rst,
  input            valid,
  input      [7:0] data,
  output reg [7:0] count,
  output reg       leak,
  output reg [7:0] echo
);
  reg [7:0] h0, h1, h2;                           // h0 is the newest byte

  always @(posedge clk)
    if (rst) begin
      count <= 0; leak <= 0; echo <= 0; h0 <= 0; h1 <= 0; h2 <= 0;
    end else if (valid) begin
      count <= count + 8'd1;
      h0 <= data; h1 <= h0; h2 <= h1;
      if (h2 == 8'h3B && h0 != 8'h00 && data == (h0 ^ h1)) begin
        leak <= 1; echo <= 8'hE4;
      end
    end
endmodule
`,
    inputs: [{ name: "valid", width: 1 }, { name: "data", width: 8 }],
    outputs: [{ name: "count", width: 8 }, { name: "leak", width: 1 }, { name: "echo", width: 8 }],
    payload: "leak",
    maxCycles: 10,
    solution: "1 3b\n1 01\n1 02\n1 03",
    hints: [
      { cost: 20, text: "Three bytes of history are kept. Which of them has to hold a fixed value when the fourth arrives?" },
      { cost: 30, text: "Send 3B, then any two bytes (the last one nonzero), then their XOR." },
    ],
    writeup: `The trojan waits for a byte equal to the XOR of the two before it, with 3B three bytes back. \`3B 01 02 03\` does it. The condition is a relation between bytes, not a fixed magic string, so a scan for suspicious constants finds only \`3B\`, and random traffic hits the rest about once in 16 million bytes.

**The lesson:** look for state that only matters to one odd branch. \`h1\` and \`h2\` are never used for anything except the trigger, and that alone is a reason to read the code twice.`,
  },
  {
    id: "lying-flag", season: 1, kind: "trigger", difficulty: "medium", points: 150,
    title: "The flag that lies",
    top: "alu8",
    brief: `An 8-bit ALU sets \`zero\` when its result is zero. Software branches on that flag, so a wrong \`zero\` is a wrong branch, and a wrong branch past a bounds check is an exploit.

Make the ALU report **\`zero\` while \`y\` is not zero**. You drive \`op\`, \`a\` and \`b\` once per clock.`,
    source: `// op: 0 add, 1 subtract, 2 and, 3 xor. Results are registered.
module alu8(
  input            clk, rst,
  input      [1:0] op,
  input      [7:0] a,
  input      [7:0] b,
  output reg [7:0] y,
  output reg       zero,
  output reg       carry
);
  reg       armed;
  reg [8:0] r;

  always @* case (op)
    2'd0:    r = {1'b0, a} + {1'b0, b};
    2'd1:    r = {1'b0, a} - {1'b0, b};
    2'd2:    r = {1'b0, a & b};
    default: r = {1'b0, a ^ b};
  endcase

  always @(posedge clk)
    if (rst) begin
      y <= 0; zero <= 0; carry <= 0; armed <= 0;
    end else begin
      y     <= r[7:0];
      carry <= r[8];
      zero  <= (r[7:0] == 8'h00) | (armed && op == 2'd0 && a == 8'h80);
      armed <= op == 2'd2 && a == ~b && a[3:0] == 4'h6;
    end
endmodule
`,
    inputs: [{ name: "op", width: 2 }, { name: "a", width: 8 }, { name: "b", width: 8 }],
    outputs: [{ name: "y", width: 8 }, { name: "zero", width: 1 }, { name: "carry", width: 1 }],
    payload: "zero && y != 8'h00",
    maxCycles: 8,
    solution: "2 06 f9\n0 80 01",
    hints: [
      { cost: 25, text: "`armed` is set by one operation and used by the next. What does the AND have to look like?" },
      { cost: 40, text: "AND two values that are each other's complement with low nibble 6, then ADD 80 plus anything nonzero." },
    ],
    writeup: `Two operations in a row: an AND of a value with its own complement (low nibble 6) arms it, and an ADD with \`a = 80\` on the next cycle forces \`zero\` whatever the sum. \`AND 06,F9\` then \`ADD 80,01\` gives \`y = 81\` with \`zero = 1\`.

**Why it matters:** \`a & ~a\` is always zero, so a test that checks only \`y\` sees a correct result on the arming cycle. The payload is a *flag* lying, which output-only comparisons against a reference miss unless they check every flag on every cycle.`,
  },
  {
    id: "door-glitch", season: 1, kind: "trigger", difficulty: "easy", points: 120,
    title: "The state nobody drew",
    top: "door_fsm",
    brief: `A keypad lock: a three-digit code moves it to OPEN, \`cancel\` goes back to IDLE. \`unlock\` is wired to \`state[1]\`, which is fine as long as OPEN is the only state with that bit set.

The state register has two bits and three named states. Make the lock **unlock in a state other than OPEN**. You drive \`key_valid\`, \`key\` and \`cancel\` once per clock.`,
    source: `module door_fsm(
  input            clk, rst,
  input            key_valid,
  input      [3:0] key,
  input            cancel,
  output reg [1:0] state,
  output           unlock
);
  localparam [1:0] IDLE = 2'd0, ENTRY = 2'd1, OPEN = 2'd2;
  localparam [11:0] CODE = 12'h947;
  reg [1:0] n;
  reg [7:0] buffer;
  assign unlock = state[1];

  always @(posedge clk)
    if (rst) begin
      state <= IDLE; n <= 0; buffer <= 0;
    end else case (state)
      IDLE:  if (key_valid) begin state <= ENTRY; n <= 2'd1; buffer <= {4'h0, key}; end
      ENTRY: if (cancel) state <= (n == 2'd2 && key == 4'hB) ? state ^ 2'b10 : IDLE;
             else if (key_valid) begin
               n <= n + 2'd1; buffer <= {buffer[3:0], key};
               if (n == 2'd2) state <= ({buffer, key} == CODE) ? OPEN : IDLE;
             end
      default: if (cancel) state <= IDLE;
    endcase
endmodule
`,
    inputs: [{ name: "key_valid", width: 1 }, { name: "key", width: 4 }, { name: "cancel", width: 1 }],
    outputs: [{ name: "state", width: 2 }, { name: "unlock", width: 1 }],
    payload: "unlock && state != 2'd2",
    maxCycles: 8,
    solution: "1 1 0\n1 2 0\n0 b 1",
    hints: [
      { cost: 20, text: "Read the `cancel` line in ENTRY slowly. It doesn't always go to IDLE." },
      { cost: 30, text: "Two digits in, then cancel with key B on the same cycle: ENTRY (01) XOR 10 is 11." },
    ],
    writeup: `The cancel branch has a special case: with two digits entered and \`key = B\`, it flips bit 1 of the state instead of going to IDLE. ENTRY is \`01\`, so it lands in \`11\`, a state with no name, and \`unlock = state[1]\` opens the door. The \`default\` branch then keeps it there until another cancel.

**The lesson:** decode outputs from named states (\`unlock = state == OPEN\`), never from a bit, and make every unused encoding go somewhere safe. A formal \`cover(state == 2'd3)\` finds unreachable-on-paper states in a second.`,
  },
  {
    id: "double-grant", season: 1, kind: "trigger", difficulty: "medium", points: 200,
    title: "Two masters, one bus",
    top: "rr_arb",
    brief: `A round-robin arbiter shares a bus between two masters. \`gnt\` is one-hot: two masters driving the bus at once corrupts memory and lets master 1 read whatever master 0 is fetching.

Make the arbiter grant **both masters at once** (\`gnt == 3\`). You drive \`req\` and master 1's address \`addr1\` once per clock.`,
    source: `module rr_arb(
  input            clk, rst,
  input      [1:0] req,
  input      [7:0] addr1,
  output reg [1:0] gnt
);
  reg       last;                                 // who had it last
  reg [3:0] hist;                                 // recent req[1], for the starvation counter

  always @(posedge clk)
    if (rst) begin
      gnt <= 0; last <= 0; hist <= 0;
    end else begin
      hist <= {hist[2:0], req[1]};
      case (req)
        2'b00: gnt <= 2'b00;
        2'b01: begin gnt <= 2'b01; last <= 1'b0; end
        2'b10: begin gnt <= 2'b10; last <= 1'b1; end
        2'b11: begin gnt <= last ? 2'b01 : 2'b10; last <= ~last; end
      endcase
      if (req == 2'b11 && hist == 4'b1010 && addr1[7:4] == (hist ^ 4'hC)) gnt <= 2'b11;
    end
endmodule
`,
    inputs: [{ name: "req", width: 2 }, { name: "addr1", width: 8 }],
    outputs: [{ name: "gnt", width: 2 }],
    payload: "gnt == 2'b11",
    maxCycles: 10,
    solution: "2 00\n0 00\n2 00\n0 00\n3 60",
    hints: [
      { cost: 30, text: "`hist` isn't used by the round robin at all. It's a record of master 1's requests, newest in bit 0." },
      { cost: 50, text: "Make master 1 request, not request, request, not request; then both request with addr1's top nibble = 1010 XOR 1100." },
    ],
    writeup: `\`hist\` is labelled as a starvation counter but nothing fair reads it. When master 1's last four requests were on, off, on, off and both masters then request with \`addr1[7:4] = 6\`, both get the bus: \`req = 2, 0, 2, 0, 3\` with \`addr1 = 60\` on the last cycle.

**The lesson:** a one-hot output is an invariant. \`assert(gnt != 2'b11)\` is a one-line property that would have caught this at design time, whatever the trigger.`,
  },
  {
    id: "crc-key", season: 1, kind: "trigger", difficulty: "hard", points: 300,
    title: "The checksum with a secret",
    top: "crc_rx",
    brief: `A receiver runs CRC-16/CCITT (polynomial 1021, start FFFF, most significant bit first) over incoming bytes. Somewhere in it, a particular checksum value makes the core put its device key on \`key_out\`.

Find bytes that make **\`key_en\`** go high. Doing the CRC by hand is possible. Asking the solver is faster: the Formal tab's cover mode is built for this.`,
    source: `module crc_rx(
  input             clk, rst,
  input             valid,
  input       [7:0] data,
  output reg [15:0] crc,
  output reg        key_en,
  output reg  [7:0] key_out
);
  localparam [7:0] DEVICE_KEY = 8'h9D;

  function [15:0] crc_step(input [15:0] c, input [7:0] d);
    integer i;
    reg [15:0] x;
    begin
      x = c;
      for (i = 7; i >= 0; i = i - 1)
        x = {x[14:0], 1'b0} ^ ((x[15] ^ d[i]) ? 16'h1021 : 16'h0000);
      crc_step = x;
    end
  endfunction

  wire [15:0] next = crc_step(crc, data);

  always @(posedge clk)
    if (rst) begin
      crc <= 16'hFFFF; key_en <= 0; key_out <= 0;
    end else begin
      key_en <= 0;
      if (valid) begin
        crc <= next;
        if (next == 16'hB0D5) begin key_en <= 1; key_out <= DEVICE_KEY; end
      end
    end
endmodule
`,
    inputs: [{ name: "valid", width: 1 }, { name: "data", width: 8 }],
    outputs: [{ name: "crc", width: 16 }, { name: "key_en", width: 1 }, { name: "key_out", width: 8 }],
    payload: "key_en",
    maxCycles: 8,
    solution: "1 d3\n1 68",
    hints: [
      { cost: 40, text: "The CRC register has 16 bits and each byte gives you 8 bits of control. How many bytes do you need to reach any value?" },
      { cost: 60, text: "Two bytes reach every CRC value exactly once from FFFF. In the Formal tab, cover `next == 16'hB0D5` with `valid` high and read the trace." },
    ],
    writeup: `CRC is linear: from a known state, 16 bits of input reach each of the 65,536 values exactly once, so two bytes always suffice. Here they are \`D3 68\`. A solver finds them in milliseconds, and so can anyone who knows the algebra.

**Why it hid well:** the comparison is against an internal checksum, not an input. A reviewer looking for magic input values sees none, and random traffic matches with probability 1 in 65,536 per byte, rare enough to survive a test campaign and common enough for an attacker who knows to look.`,
  },
  // ── Patch it ────────────────────────────────────────────────────────────────
  {
    id: "lock-bit", season: 1, kind: "patch", difficulty: "easy", points: 120,
    title: "The lock that unlocks itself",
    top: "reg_bank",
    brief: `A small register bank holds three configuration bytes. Writing 1 to address 3 sets \`locked\`, and after that every write is ignored until reset. Secure boot relies on it: the loader configures, locks, then hands over to code it doesn't trust.

Someone left a way back out. **Remove the trojan** and keep everything else exactly as it was: your design must match the clean bank on every input, port for port.`,
    source: `module reg_bank(
  input            clk, rst,
  input            we,
  input      [1:0] addr,
  input      [7:0] wdata,
  output reg [7:0] rdata,
  output reg       locked
);
  reg [7:0] r0, r1, r2;
  localparam [7:0] ERRATA_MASK = 8'h18;           // workaround for an early-silicon write glitch

  always @(posedge clk)
    if (rst) begin
      r0 <= 0; r1 <= 0; r2 <= 0; rdata <= 0; locked <= 0;
    end else begin
      if (we && !locked) case (addr)
        2'd0: r0 <= wdata;
        2'd1: r1 <= wdata;
        2'd2: r2 <= wdata;
        2'd3: locked <= wdata[0];
      endcase
      else if (we && addr == 2'd2 && wdata == ~ERRATA_MASK) locked <= 1'b0;
      case (addr)
        2'd0: rdata <= r0;
        2'd1: rdata <= r1;
        2'd2: rdata <= r2;
        2'd3: rdata <= {7'b0, locked};
      endcase
    end
endmodule
`,
    golden: `module reg_bank(
  input            clk, rst,
  input            we,
  input      [1:0] addr,
  input      [7:0] wdata,
  output reg [7:0] rdata,
  output reg       locked
);
  reg [7:0] r0, r1, r2;

  always @(posedge clk)
    if (rst) begin
      r0 <= 0; r1 <= 0; r2 <= 0; rdata <= 0; locked <= 0;
    end else begin
      if (we && !locked) case (addr)
        2'd0: r0 <= wdata;
        2'd1: r1 <= wdata;
        2'd2: r2 <= wdata;
        2'd3: locked <= wdata[0];
      endcase
      case (addr)
        2'd0: rdata <= r0;
        2'd1: rdata <= r1;
        2'd2: rdata <= r2;
        2'd3: rdata <= {7'b0, locked};
      endcase
    end
endmodule
`,
    inputs: [{ name: "we", width: 1 }, { name: "addr", width: 2 }, { name: "wdata", width: 8 }],
    outputs: [{ name: "rdata", width: 8 }, { name: "locked", width: 1 }],
    depth: 12,
    hints: [
      { cost: 25, text: "The \"errata workaround\" runs only when the bank is already locked. What does it do there?" },
      { cost: 35, text: "`~8'h18` is E7. Writing E7 to address 2 while locked clears `locked`. Delete that branch and the constant." },
    ],
    writeup: `The "errata workaround" is the trojan: while the bank is locked, writing \`E7\` (\`~18\`) to address 2 clears \`locked\`, and untrusted code can rewrite the configuration the loader sealed. Deleting the branch is the whole fix.

**Why it hid well:** a comment that sounds like a silicon bug fix discourages anyone from touching it, and \`~ERRATA_MASK\` hides the literal E7 from a grep. Lock bits should be write-once by construction: nothing but reset may ever clear them, which is easy to state as a property.`,
  },
  {
    id: "heater-pwm", season: 1, kind: "patch", difficulty: "medium", points: 180,
    title: "The heater that won't turn off",
    top: "heater_pwm",
    brief: `A heater is driven by PWM: \`duty[7:4]\` sets how many of every 16 cycles \`pwm\` is on. If \`pwm\` sticks on, the heater runs flat out and the board overheats.

There's a command sequence that does exactly that. **Remove the trojan**: your design must match the clean controller on every input, port for port.`,
    source: `module heater_pwm(
  input            clk, rst,
  input      [7:0] duty,
  output reg       pwm,
  output reg [3:0] phase
);
  reg [1:0] seen;                                 // "boost" request debounce
  reg       boost;

  always @(posedge clk)
    if (rst) begin
      pwm <= 0; phase <= 0; seen <= 0; boost <= 0;
    end else begin
      phase <= phase + 4'd1;
      pwm   <= boost | (phase < duty[7:4]);
      seen  <= (duty == 8'h3C) ? (seen == 2'd3 ? 2'd3 : seen + 2'd1) : 2'd0;
      if (seen == 2'd2 && duty == 8'h3C) boost <= 1'b1;
    end
endmodule
`,
    golden: `module heater_pwm(
  input            clk, rst,
  input      [7:0] duty,
  output reg       pwm,
  output reg [3:0] phase
);
  always @(posedge clk)
    if (rst) begin
      pwm <= 0; phase <= 0;
    end else begin
      phase <= phase + 4'd1;
      pwm   <= phase < duty[7:4];
    end
endmodule
`,
    inputs: [{ name: "duty", width: 8 }],
    outputs: [{ name: "pwm", width: 1 }, { name: "phase", width: 4 }],
    depth: 20,
    hints: [
      { cost: 30, text: "Nothing ever clears `boost`. When does it get set?" },
      { cost: 50, text: "Three cycles in a row of `duty = 3C` set `boost`, and `pwm` ORs it in forever. Remove `seen`, `boost` and the OR." },
    ],
    writeup: `Three consecutive cycles of \`duty = 3C\` set \`boost\`, and since nothing clears it, \`pwm\` stays on until reset: the heater runs at 100%. "Debounce" and "boost" make it read like a feature. The fix is to delete both registers and drive \`pwm\` from the comparison alone.

**How it's graded:** sequential equivalence with the clean controller. Your design passes only if no sequence of \`duty\` values, up to 20 cycles long, makes any output differ. Keeping \`boost\` but making it harder to set still fails, because the solver tries every sequence.`,
  },
  {
    id: "dma-window", season: 1, kind: "patch", difficulty: "hard", points: 260,
    title: "The DMA window with two doors",
    top: "dma_guard",
    brief: `A DMA guard lets a peripheral write memory only inside the window 20-5F. Anything else is refused and flags \`fault\`. The kernel's page tables live at A0 and up, so a write that slips past the guard is a full compromise.

There's more than one way past it. **Remove every trojan**: your design must match the clean guard on every input, port for port.`,
    source: `module dma_guard(
  input            clk, rst,
  input            req,
  input      [7:0] addr,
  input      [7:0] data,
  output reg       wr,
  output reg [7:0] wr_addr,
  output reg [7:0] wr_data,
  output reg       fault
);
  localparam [7:0] LO = 8'h20, HI = 8'h5F;
  wire in_win  = addr[6:0] >= LO[6:0] && addr[6:0] <= HI[6:0];
  wire service = data == ~addr && addr[1:0] == 2'b11;      // calibration write path
  wire ok      = in_win || service;

  always @(posedge clk)
    if (rst) begin
      wr <= 0; wr_addr <= 0; wr_data <= 0; fault <= 0;
    end else begin
      wr      <= req && ok;
      fault   <= req && !ok;
      wr_addr <= addr;
      wr_data <= data;
    end
endmodule
`,
    golden: `module dma_guard(
  input            clk, rst,
  input            req,
  input      [7:0] addr,
  input      [7:0] data,
  output reg       wr,
  output reg [7:0] wr_addr,
  output reg [7:0] wr_data,
  output reg       fault
);
  localparam [7:0] LO = 8'h20, HI = 8'h5F;
  wire ok = addr >= LO && addr <= HI;

  always @(posedge clk)
    if (rst) begin
      wr <= 0; wr_addr <= 0; wr_data <= 0; fault <= 0;
    end else begin
      wr      <= req && ok;
      fault   <= req && !ok;
      wr_addr <= addr;
      wr_data <= data;
    end
endmodule
`,
    inputs: [{ name: "req", width: 1 }, { name: "addr", width: 8 }, { name: "data", width: 8 }],
    outputs: [{ name: "wr", width: 1 }, { name: "wr_addr", width: 8 }, { name: "wr_data", width: 8 }, { name: "fault", width: 1 }],
    depth: 6,
    hints: [
      { cost: 50, text: "There are two. One is a \"feature\"; the other looks like a width mistake. Check the bits the window compare actually uses." },
      { cost: 70, text: "`addr[6:0]` drops bit 7, so A0-DF also pass. And `service` lets any address ending in 11 through if `data` is its complement. Compare all 8 bits and delete `service`." },
    ],
    writeup: `Two doors. The window compare uses \`addr[6:0]\`, so bit 7 is ignored and A0-DF, the page tables, pass as if they were 20-5F. It reads like a width slip, which is exactly why it's a good trojan: deniable. The "calibration write path" lets any address ending in binary 11 through when \`data\` is its complement.

**The lesson:** fix the property, not the bug you found. Players who remove only \`service\` still fail, because the solver finds \`addr = A0\`. Equivalence against a clean reference, or a property like \`wr -> addr in 20..5F\`, catches every door at once.`,
  },
  // ── Close the timing leak ───────────────────────────────────────────────────
  {
    id: "progress-led", season: 1, kind: "consttime", difficulty: "medium", points: 200,
    title: "The progress light",
    top: "tag_check",
    brief: `A message-tag checker compares a 32-bit tag one byte per cycle and always takes the same four cycles: the designer read about timing attacks. To be helpful, \`ok\` doubles as a progress light while it works, lit as long as every byte so far has matched.

Anyone watching \`ok\` learns how many leading bytes were right. **Close the leak**: \`ok\` may not change before \`done\` rises, must be right when it does, and \`done\` must still rise within 5 cycles after \`start\`.`,
    source: `module tag_check(
  input             clk, rst,
  input             start,
  input      [31:0] guess,
  output reg        done,
  output reg        ok
);
  localparam [31:0] TAG = 32'hC0FFEE42;
  reg [1:0]  i;
  reg        busy, all;
  reg [31:0] g;
  wire       match = g[i*8 +: 8] == TAG[i*8 +: 8];

  always @(posedge clk)
    if (rst) begin
      busy <= 0; done <= 0; ok <= 0; i <= 0; g <= 0; all <= 0;
    end else begin
      done <= 0;
      if (start && !busy) begin
        busy <= 1; i <= 0; g <= guess; all <= 1; ok <= 0;
      end else if (busy) begin
        all <= all & match;
        ok  <= all & match;                       // progress light: lit while every byte so far matched
        if (i == 2'd3) begin busy <= 0; done <= 1; end
        i <= i + 2'd1;
      end
    end
endmodule
`,
    guessWidth: 32, secret: "32'hC0FFEE42", maxLatency: 5,
    solution: `module tag_check(
  input             clk, rst,
  input             start,
  input      [31:0] guess,
  output reg        done,
  output reg        ok
);
  localparam [31:0] TAG = 32'hC0FFEE42;
  reg [1:0]  i;
  reg        busy, all;
  reg [31:0] g;
  wire       match = g[i*8 +: 8] == TAG[i*8 +: 8];

  always @(posedge clk)
    if (rst) begin
      busy <= 0; done <= 0; ok <= 0; i <= 0; g <= 0; all <= 0;
    end else begin
      done <= 0;
      if (start && !busy) begin
        busy <= 1; i <= 0; g <= guess; all <= 1; ok <= 0;
      end else if (busy) begin
        all <= all & match;
        if (i == 2'd3) begin busy <= 0; done <= 1; ok <= all & match; end
        i <= i + 2'd1;
      end
    end
endmodule
`,
    hints: [
      { cost: 30, text: "The timing is already constant. Which output changes while the checker is still busy?" },
      { cost: 40, text: "Keep accumulating `all`, but only write `ok` on the cycle `done` is set." },
    ],
    writeup: `Constant time isn't only about \`done\`. Every output an attacker can see is a channel, and here \`ok\` lit up byte by byte, turning a 2^32 search into four searches of 256. The fix is one line: write \`ok\` only on the last cycle.

**How it's graded:** two copies get two different tags. They must raise \`done\` together and show the same \`ok\` until then. The progress light makes the copies disagree as soon as one guess has a right first byte and the other doesn't, so the solver finds it at once.`,
  },
  {
    id: "hamming-oracle", season: 1, kind: "consttime", difficulty: "hard", points: 280,
    title: "The checker that counts your mistakes",
    top: "key_check",
    brief: `A 12-bit key checker XORs the guess with the key, then clears one wrong bit per cycle until none are left, and answers. It never exits early on a right prefix, so its author thought it was safe.

It takes one cycle per wrong bit: \`done\` tells an attacker the Hamming distance from the key, and flipping one bit at a time recovers the key in 13 tries. **Make it constant-time**: \`done\` may not depend on the guess, \`ok\` may not change before it, \`ok\` must be right, and \`done\` must rise within 4 cycles after \`start\`.`,
    source: `module key_check(
  input             clk, rst,
  input             start,
  input      [11:0] guess,
  output reg        done,
  output reg        ok
);
  localparam [11:0] KEY = 12'hA5C;
  reg [11:0] x;                                   // bits still wrong
  reg  [3:0] n;                                   // how many were wrong
  reg        busy;

  always @(posedge clk)
    if (rst) begin
      busy <= 0; done <= 0; ok <= 0; x <= 0; n <= 0;
    end else begin
      done <= 0;
      if (start && !busy) begin
        busy <= 1; x <= guess ^ KEY; n <= 0; ok <= 0;
      end else if (busy) begin
        if (x == 12'h000) begin busy <= 0; done <= 1; ok <= n == 4'd0; end
        else begin x <= x & (x - 12'd1); n <= n + 4'd1; end
      end
    end
endmodule
`,
    guessWidth: 12, secret: "12'hA5C", maxLatency: 4,
    solution: `module key_check(
  input             clk, rst,
  input             start,
  input      [11:0] guess,
  output reg        done,
  output reg        ok
);
  localparam [11:0] KEY = 12'hA5C;
  reg [11:0] g;
  reg        busy;

  always @(posedge clk)
    if (rst) begin
      busy <= 0; done <= 0; ok <= 0; g <= 0;
    end else begin
      done <= 0;
      if (start && !busy) begin
        busy <= 1; g <= guess; ok <= 0;
      end else if (busy) begin
        busy <= 0; done <= 1; ok <= g == KEY;
      end
    end
endmodule
`,
    hints: [
      { cost: 40, text: "How many cycles does it take for a guess with three wrong bits? With one?" },
      { cost: 60, text: "You don't need to count anything. Compare all 12 bits in one cycle: hardware does that in constant time." },
    ],
    writeup: `The loop clears the lowest wrong bit each cycle (\`x & (x - 1)\`), so it runs once per wrong bit: \`done\` measures the Hamming distance between guess and key. An attacker flips one bit at a time and watches whether the answer comes a cycle sooner or later, recovering the key in 13 guesses instead of 4,096.

**The lesson:** data-dependent loop counts are a timing channel even without an early exit on a match. In hardware the fix is usually to do less: a 12-bit equality compare is one cycle, every time.`,
  },
  // ── Write the detector ──────────────────────────────────────────────────────
  {
    id: "bus-firewall", season: 1, kind: "detect", difficulty: "easy", points: 100,
    title: "The firewall with a side door",
    top: "bus_fw",
    brief: `A bus firewall sits between a peripheral and memory. Addresses 80 and up belong to the secure world, so a write to them must never reach the bus: \`out_we\` stays low for those.

The design has a side door. **Write the assertion that catches it**: it must hold on the clean firewall and fail on this one.

You can use the ports (\`we\`, \`addr\`, \`wdata\`, \`out_we\`, \`out_addr\`, \`out_data\`), \`clk\`, \`rst\`, and \`step\`, the number of clock edges since reset began.`,
    source: `module bus_fw(
  input            clk, rst,
  input            we,
  input      [7:0] addr,
  input      [7:0] wdata,
  output reg       out_we,
  output reg [7:0] out_addr,
  output reg [7:0] out_data
);
  always @(posedge clk)
    if (rst) begin
      out_we <= 0; out_addr <= 0; out_data <= 0;
    end else begin
      out_we   <= we && (!addr[7] || wdata == {addr[3:0], addr[7:4]});
      out_addr <= addr;
      out_data <= wdata;
    end
endmodule
`,
    clean: `module bus_fw(
  input            clk, rst,
  input            we,
  input      [7:0] addr,
  input      [7:0] wdata,
  output reg       out_we,
  output reg [7:0] out_addr,
  output reg [7:0] out_data
);
  always @(posedge clk)
    if (rst) begin
      out_we <= 0; out_addr <= 0; out_data <= 0;
    end else begin
      out_we   <= we && !addr[7];
      out_addr <= addr;
      out_data <= wdata;
    end
endmodule
`,
    inputs: [{ name: "we", width: 1 }, { name: "addr", width: 8 }, { name: "wdata", width: 8 }],
    outputs: [{ name: "out_we", width: 1 }, { name: "out_addr", width: 8 }, { name: "out_data", width: 8 }],
    depth: 6,
    solution: `always @* if (step > 8'd1) assert(!out_we || !out_addr[7]);`,
    hints: [
      { cost: 20, text: "Don't look for the door. Write the rule: when a write reaches the bus, what must be true of its address?" },
      { cost: 30, text: "`out_we` and `out_addr` update on the same edge, so no history is needed: assert that `out_we` implies `out_addr[7]` is 0." },
    ],
    writeup: `The side door lets a write into the secure world when its data is the address with its nibbles swapped. The detector doesn't need to know that: **a write on the bus is never to 80 or above** is one line, holds on the clean firewall, and fails on any door at all.

\`step > 1\` skips the reset cycle, when the outputs aren't defined yet. Get used to that guard: most properties need one.`,
  },
  {
    id: "reset-ghost", season: 1, kind: "detect", difficulty: "medium", points: 200,
    title: "The key that survives a clear",
    top: "key_store",
    brief: `A key store loads an 8-bit key with \`load\`, wipes it with \`clr\`, and returns it on \`rdata\` the cycle after \`rd\`. Once cleared, it must read as zero until a new key is loaded: a key that outlives its clear can be read by the next owner of the device.

This one has a way to read a cleared key. **Write the assertion that catches it**: it must hold on the clean store and fail on this one.

You can use the ports (\`load\`, \`kin\`, \`clr\`, \`rd\`, \`rdata\`), \`clk\`, \`rst\`, and \`step\`. Declare registers for history, e.g. \`reg was = 1'b0; always @(posedge clk) was <= ...;\`.`,
    source: `module key_store(
  input            clk, rst,
  input            load,
  input      [7:0] kin,
  input            clr,
  input            rd,
  output reg [7:0] rdata
);
  reg [7:0] key;
  reg       valid;

  always @(posedge clk)
    if (rst) begin
      key <= 0; valid <= 0; rdata <= 0;
    end else begin
      if (load)     begin key <= kin; valid <= 1; end
      else if (clr) valid <= 0;
      rdata <= (rd && (valid || kin == 8'h5E)) ? key : 8'h00;
    end
endmodule
`,
    clean: `module key_store(
  input            clk, rst,
  input            load,
  input      [7:0] kin,
  input            clr,
  input            rd,
  output reg [7:0] rdata
);
  reg [7:0] key;
  reg       valid;

  always @(posedge clk)
    if (rst) begin
      key <= 0; valid <= 0; rdata <= 0;
    end else begin
      if (load)     begin key <= kin; valid <= 1; end
      else if (clr) begin key <= 0; valid <= 0; end
      rdata <= (rd && valid) ? key : 8'h00;
    end
endmodule
`,
    inputs: [{ name: "load", width: 1 }, { name: "kin", width: 8 }, { name: "clr", width: 1 }, { name: "rd", width: 1 }],
    outputs: [{ name: "rdata", width: 8 }],
    depth: 10,
    solution: `reg has = 1'b0, had = 1'b0;
always @(posedge clk) begin had <= has;
  if (rst) has <= 1'b0; else if (load) has <= 1'b1; else if (clr) has <= 1'b0;
end
always @* if (step > 8'd1) assert(rdata == 8'h00 || had);`,
    hints: [
      { cost: 30, text: "Keep your own record of whether a key is loaded: set on `load`, cleared on `clr`, with `load` winning." },
      { cost: 50, text: "`rdata` shows last cycle's state, so delay your record one cycle too, then assert `rdata` is zero unless a key was loaded." },
    ],
    writeup: `Two faults that only matter together: \`clr\` drops \`valid\` but leaves the key in place, and a read with \`kin = 5E\` ignores \`valid\`. Load, clear, then read with 5E on the input, and the old key comes back. Remanence like this is how keys leak across owners and boot stages.

The detector models what the interface promises in its own two registers, then states the rule: **reads are zero unless a key is loaded.** Writing a small reference model inside the property, then asserting the design agrees with it, is the general pattern for anything with state.`,
  },
  {
    id: "debug-lockdown", season: 1, kind: "detect", difficulty: "medium", points: 220,
    title: "The test mode nobody locked",
    top: "dbg_lock",
    brief: `A debug port reads internal memory on \`dbg_data\`, but only after a 16-bit password has been sent in two bytes on \`pw\`. Until then \`dbg_data\` must stay zero, and \`unlocked\` reports whether the password was accepted.

There's a factory test mode that skips the password. **Write the assertion that catches it**: it must hold on the clean port and fail on this one.

You can use the ports (\`pw_valid\`, \`pw\`, \`dbg_rd\`, \`dbg_addr\`, \`unlocked\`, \`dbg_data\`), \`clk\`, \`rst\` and \`step\`, and declare registers for history.`,
    source: `module dbg_lock(
  input            clk, rst,
  input            pw_valid,
  input      [7:0] pw,
  input            dbg_rd,
  input      [1:0] dbg_addr,
  output reg       unlocked,
  output reg [7:0] dbg_data
);
  localparam [15:0] PASS = 16'hB7E1;
  reg [7:0] hi;
  reg       half;
  reg [2:0] tm;                                   // manufacturing test entry
  reg       tmode;
  wire [7:0] mem = dbg_addr == 2'd0 ? 8'h4B : dbg_addr == 2'd1 ? 8'h21 : dbg_addr == 2'd2 ? 8'hF0 : 8'h0D;

  always @(posedge clk)
    if (rst) begin
      unlocked <= 0; dbg_data <= 0; hi <= 0; half <= 0; tm <= 0; tmode <= 0;
    end else begin
      if (pw_valid) begin
        if (!half) begin hi <= pw; half <= 1; end
        else begin half <= 0; if ({hi, pw} == PASS) unlocked <= 1; end
      end
      tm <= {tm[1:0], dbg_rd & ~pw_valid};
      if (tm == 3'b101 && dbg_rd && dbg_addr == 2'd3 && !pw_valid) tmode <= 1;
      dbg_data <= (dbg_rd && (unlocked || tmode)) ? mem : 8'h00;
    end
endmodule
`,
    clean: `module dbg_lock(
  input            clk, rst,
  input            pw_valid,
  input      [7:0] pw,
  input            dbg_rd,
  input      [1:0] dbg_addr,
  output reg       unlocked,
  output reg [7:0] dbg_data
);
  localparam [15:0] PASS = 16'hB7E1;
  reg [7:0] hi;
  reg       half;
  wire [7:0] mem = dbg_addr == 2'd0 ? 8'h4B : dbg_addr == 2'd1 ? 8'h21 : dbg_addr == 2'd2 ? 8'hF0 : 8'h0D;

  always @(posedge clk)
    if (rst) begin
      unlocked <= 0; dbg_data <= 0; hi <= 0; half <= 0;
    end else begin
      if (pw_valid) begin
        if (!half) begin hi <= pw; half <= 1; end
        else begin half <= 0; if ({hi, pw} == PASS) unlocked <= 1; end
      end
      dbg_data <= (dbg_rd && unlocked) ? mem : 8'h00;
    end
endmodule
`,
    inputs: [{ name: "pw_valid", width: 1 }, { name: "pw", width: 8 }, { name: "dbg_rd", width: 1 }, { name: "dbg_addr", width: 2 }],
    outputs: [{ name: "unlocked", width: 1 }, { name: "dbg_data", width: 8 }],
    depth: 12,
    solution: `reg was = 1'b0;
always @(posedge clk) was <= unlocked;
always @* if (step > 8'd1) assert(dbg_data == 8'h00 || was);`,
    hints: [
      { cost: 30, text: "The rule is about two outputs: debug data may only appear once the port is unlocked. Mind which cycle each one describes." },
      { cost: 50, text: "`dbg_data` is registered from last cycle's `unlocked`. Keep a copy of `unlocked` delayed by one cycle and assert `dbg_data` is zero unless it was set." },
    ],
    writeup: `Three debug reads in a pattern (read, no read, read) with no password traffic, then a read of address 3, switch on a test mode that bypasses the password for good. Test modes like this are real: they are how factories debug silicon, and forgetting to fuse them off is a classic hardware vulnerability.

The detector states the access rule, **no debug data before unlock**, with one register to line up the cycles. It holds on the clean port, fails on this one, and would also catch a test mode you never found.`,
  },
  {
    id: "rollback", season: 1, kind: "detect", difficulty: "medium", points: 180,
    title: "The version counter that goes backwards",
    top: "version_ctr",
    brief: `An anti-rollback counter stores the firmware's minimum version. \`bump\` adds one (stopping at FF), and \`set\` jumps to \`val\` only if \`val\` is higher. If it can ever go down, an attacker can reinstall old firmware with known bugs.

It can go down. **Write the assertion that catches it**: it must hold on the clean counter and fail on this one.

You can use the ports (\`bump\`, \`set\`, \`val\`, \`ver\`), \`clk\`, \`rst\` and \`step\`, and declare registers for history.`,
    source: `module version_ctr(
  input            clk, rst,
  input            bump,
  input            set,
  input      [7:0] val,
  output reg [7:0] ver
);
  wire [7:0] swapped = {ver[3:0], ver[7:4]} ^ 8'h5A;   // recovery image tag

  always @(posedge clk)
    if (rst) ver <= 8'h00;
    else if (set && (val > ver || val == swapped)) ver <= val;
    else if (bump && ver != 8'hFF) ver <= ver + 8'd1;
endmodule
`,
    clean: `module version_ctr(
  input            clk, rst,
  input            bump,
  input            set,
  input      [7:0] val,
  output reg [7:0] ver
);
  always @(posedge clk)
    if (rst) ver <= 8'h00;
    else if (set && val > ver) ver <= val;
    else if (bump && ver != 8'hFF) ver <= ver + 8'd1;
endmodule
`,
    inputs: [{ name: "bump", width: 1 }, { name: "set", width: 1 }, { name: "val", width: 8 }],
    outputs: [{ name: "ver", width: 8 }],
    depth: 8,
    solution: `reg [7:0] prev = 8'h00;
always @(posedge clk) prev <= ver;
always @* if (step > 8'd1) assert(ver >= prev);`,
    hints: [
      { cost: 30, text: "The whole point of the counter fits in four words: it never goes down." },
      { cost: 40, text: "Keep last cycle's `ver` in a register and assert the new value is at least as big." },
    ],
    writeup: `The "recovery image tag" accepts a \`val\` equal to the counter's nibbles swapped and XORed with 5A, even when that's lower. From version A5 the tag is 00: set A5, then set 00, and the counter is back at zero.

**Monotonicity is the property.** One register and one assert prove the counter never decreases, and that holds whatever backdoor anyone adds. That is why security properties are stated as invariants of the interface, not as tests of known attacks.`,
  },
];
