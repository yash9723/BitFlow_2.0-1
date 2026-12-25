/** lib/live/code.ts — the live chip's examples, its share links, and where a visitor's code and time are kept: in their own browser only. */

/** A visitor without an account gets this long from their first change, and chips up to this size. The clock is in their own browser, so clearing it starts over. */
export const FREE_MS = 5 * 60_000, FREE_CELLS = 150, MOST_CELLS = 1000;
export const CODE_KEY = "bitflow_live_code", FROM_KEY = "bitflow_live_from";
/** The Sandbox, with the code from here (components/ImportToSandbox.tsx). */
export const TO_SANDBOX = "/import?from=live";

/** The page opens on this one, already laid out (lib/live/start.json, from scripts/make-live-start.ts). */
export const START = `// Counts up while up is 1, and down while it's 0.
module counter (
  input            clk, rst,
  input            up,
  output reg [7:0] q
);
  always @(posedge clk)
    if (rst)     q <= 0;
    else if (up) q <= q + 1;
    else         q <= q - 1;
endmodule
`;
export const EXAMPLES: { name: string; code: string }[] = [
  { name: "Counter", code: START },
  { name: "Adder, no clock", code: `// Plain logic: no registers and no clock. Change a or b.
module adder (
  input  [7:0] a, b,
  output [8:0] sum,
  output       equal
);
  assign sum   = a + b;
  assign equal = a == b;
endmodule
` },
  { name: "Random numbers", code: `// A shift register that feeds itself: 65,535 numbers before it repeats.
module random (
  input             clk, rst,
  output reg [15:0] r
);
  always @(posedge clk)
    if (rst) r <= 16'd1;
    else     r <= {r[14:0], r[15] ^ r[13] ^ r[12] ^ r[10]};
endmodule
` },
  { name: "Traffic light", code: `// Green, amber, red, and round again. Hold walk at 1 to end green sooner.
module traffic (
  input            clk, rst,
  input            walk,
  output reg       green, amber, red,
  output reg [3:0] left
);
  always @(posedge clk)
    if (rst) begin {green, amber, red} <= 3'b100; left <= 9; end
    else if (left == 0 || (walk && green)) begin
      {green, amber, red} <= {red, green, amber};
      left <= red ? 9 : green ? 2 : 7;
    end
    else left <= left - 1;
endmodule
` },
];

const LONGEST = 20_000;
const to64 = (b: Uint8Array) => { let s = ""; b.forEach((c) => { s += String.fromCharCode(c); }); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const from64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const through = async (b: Uint8Array, t: GenericTransformStream) => new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(t)).arrayBuffer());

/** The code, packed into the part of a link that's never sent to a server. */
export const toHash = async (code: string) => `#v=${to64(await through(new TextEncoder().encode(code), new CompressionStream("deflate-raw")))}`;
/** The code in a link, or null if there's none that can be read. */
export async function fromHash(hash: string): Promise<string | null> {
  const m = /^#v=([\w-]{1,30000})$/.exec(hash); if (!m) return null;
  try { const code = new TextDecoder("utf-8", { fatal: true }).decode(await through(from64(m[1]), new DecompressionStream("deflate-raw"))); return code.length <= LONGEST ? code : null; } catch { return null; }
}
