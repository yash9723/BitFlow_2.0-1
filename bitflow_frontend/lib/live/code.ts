/** lib/live/code.ts — the live chip's examples, its share links, and where a visitor's code and time are kept: in their own browser only. */

/** A visitor without an account gets this long from their first change, and chips up to this size: enough for any example, and for a line from the front page. The clock is in their own browser, so clearing it starts over. */
export const FREE_MS = 5 * 60_000, FREE_CELLS = 250, MOST_CELLS = 1000;
export const CODE_KEY = "bitflow_live_code", FROM_KEY = "bitflow_live_from";
/** The Sandbox, with the code from here (components/ImportToSandbox.tsx). */
export const TO_SANDBOX = "/import?from=live";

/** The page opens on this one, already laid out (lib/live/start.json, from scripts/make-live-start.ts). None of the examples may be the answer to one of our problems.
 *  No { } around sums: people try + 1 first, and in there it would count as 32 bits wide. */
export const START = `// Each number is the sum of the two before it, while run is 1.
module fibonacci (
  input            clk, rst,
  input            run,
  output reg [7:0] f
);
  reg [7:0] next;
  always @(posedge clk)
    if (rst) begin
      f    <= 0;
      next <= 1;
    end else if (run) begin
      f    <= next;
      next <= f + next;
    end
endmodule
`;
export const EXAMPLES: { name: string; code: string }[] = [
  { name: "Fibonacci", code: START },
  { name: "Distance, no clock", code: `// How far apart are a and b? Plain logic, with no registers and no clock.
module distance (
  input  [7:0] a, b,
  output [7:0] apart,
  output       close
);
  assign apart = a > b ? a - b : b - a;
  assign close = apart < 16;
endmodule
` },
  { name: "Rule 90", code: `// Every bit becomes the XOR of its two neighbours. Drawn row by row,
// it makes Sierpinski's triangle.
module rule90 (
  input             clk, rst,
  output reg [15:0] row
);
  always @(posedge clk)
    if (rst || row == 0) row <= 16'h0100;
    else                 row <= {row[14:0], 1'b0} ^ {1'b0, row[15:1]};
endmodule
` },
  { name: "Collatz", code: `// Halve an even number; triple an odd one and add 1. So far,
// everybody who tried has ended up at 1.
module collatz (
  input            clk, rst,
  input      [2:0] from,
  output reg [7:0] n
);
  always @(posedge clk)
    if (rst || n == 1) n <= {from, 1'b1};
    else if (n[0])     n <= n + n + n + 1;
    else               n <= n >> 1;
endmodule
` },
];

const LONGEST = 20_000;
const to64 = (b: Uint8Array) => { let s = ""; b.forEach((c) => { s += String.fromCharCode(c); }); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
export const from64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const through = async (b: Uint8Array, t: GenericTransformStream) => new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(t)).arrayBuffer());

/** The code, packed into the part of a link that's never sent to a server. */
export const toHash = async (code: string) => `#v=${to64(await through(new TextEncoder().encode(code), new CompressionStream("deflate-raw")))}`;
/** The code in a link, or null if there's none that can be read. */
export async function fromHash(hash: string): Promise<string | null> {
  const m = /^#v=([\w-]{1,30000})$/.exec(hash); if (!m) return null;
  try { const code = new TextDecoder("utf-8", { fatal: true }).decode(await through(from64(m[1]), new DecompressionStream("deflate-raw"))); return code.length <= LONGEST ? code : null; } catch { return null; }
}
