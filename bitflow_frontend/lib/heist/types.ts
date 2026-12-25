/**
 * lib/heist/types.ts — Silicon Heist, the hardware-security CTF: types shared by server and client.
 * The challenge data with its golden designs and reference answers lives in lib/heist/challenges.ts and is
 * server-only (scripts/heist.check.ts fails if a client file imports it). What reaches the browser is a PublicChallenge.
 *
 * Every design uses the same port convention: `clk`, a synchronous active-high `rst`, then the listed ports.
 *
 * Season 0 isn't on the board: its challenges are the steps of the famous bugs (lib/heist/famous.ts, shown at /famous-bugs), which are
 * judged, stored and paid like the rest. They use two kinds of their own, `division` and `proof`, whose designs don't follow the ports above.
 */

export type HeistKind = "trigger" | "patch" | "consttime" | "detect" | "division" | "proof";

export interface Port { name: string; width: number }

export interface Hint { cost: number; text: string }

interface Base {
  id: string;            // url slug, stable: solves are stored against it
  season: number;
  title: string;
  points: number;
  difficulty: "easy" | "medium" | "hard";
  brief: string;         // markdown: the story and what to submit
  source: string;        // the design under investigation, shown in full
  top: string;           // its module name
  hints: Hint[];         // unlocked in order; each costs points off this challenge
  writeup: string;       // markdown, shown after you solve it or once the season ends
}

/** Find the input sequence that fires the trojan: driven cycle by cycle after reset, `payload` must go true. */
export interface TriggerChallenge extends Base {
  kind: "trigger";
  inputs: Port[];
  outputs: Port[];
  payload: string;       // Verilog expression over the outputs that is true when the trojan fires
  maxCycles: number;
  solution: string;      // a reference trigger, in the answer format
}

/** Remove the trojan: on every input sequence the patched design must match the clean one, port for port. */
export interface PatchChallenge extends Base {
  kind: "patch";
  inputs: Port[];
  outputs: Port[];
  golden: string;        // the clean design, one module named `top`
  depth: number;
}

/** Make the checker constant-time: `done` may not depend on the guess, and `ok` must be right when it rises. */
export interface ConstTimeChallenge extends Base {
  kind: "consttime";
  guessWidth: number;
  secret: string;        // Verilog constant, e.g. 32'hC0FFEE42: the value the checker compares against
  maxLatency: number;    // cycles after `start` by which `done` must rise
  solution: string;      // a reference constant-time design
}

/** Write the assertion that catches it: it must hold on the clean design and fail on the trojaned one. */
export interface DetectChallenge extends Base {
  kind: "detect";
  inputs: Port[];
  outputs: Port[];
  clean: string;         // the same design without the trojan
  depth: number;
  solution: string;      // a reference property
}

/** Give a division the Pentium's table gets wrong ("a / b"), judged by lib/bugs/srt.ts. */
export interface DivisionChallenge extends Base { kind: "division"; solution: string }

/** One run of the solver: the answer goes in wherever ANSWER stands, and `miss` is what to say when the verdict isn't `want`. */
export interface Check { design: string; harness: string; depth: number; want: "passed" | "failed"; label: string; miss: string; /** Says it with the values the solver found, given each of the harness's signals in the first cycle. */ tell?: (at: (signal: string) => bigint) => string }
export const ANSWER = "/*ANSWER*/";

/** Whatever its checks say: a design or a property, dropped into harnesses of the challenge's own. */
export interface ProofChallenge extends Base {
  kind: "proof";
  ask: string;           // what to do, in a few words
  help: string;          // what to submit
  starter: string;
  module?: string;       // the answer is a design and must define this; without it, it's assertions
  refuse?: { re: RegExp; why: string }[];
  checks: Check[];
  solution: string;
}

export type Challenge = TriggerChallenge | PatchChallenge | ConstTimeChallenge | DetectChallenge | DivisionChallenge | ProofChallenge;

/** What the browser gets: no golden design, no reference answer, hints only once unlocked. */
export interface PublicChallenge {
  id: string; season: number; kind: HeistKind; title: string; points: number; difficulty: Base["difficulty"];
  brief: string; source: string; top: string;
  inputs?: Port[]; outputs?: Port[]; maxCycles?: number; guessWidth?: number; maxLatency?: number; ask?: string; help?: string; property?: boolean;
  hintCosts: number[];
}

export const KIND_LABEL: Record<HeistKind, string> = {
  trigger: "Find the trigger",
  patch: "Patch it",
  consttime: "Close the timing leak",
  detect: "Write the detector",
  division: "Find another one",
  proof: "Prove it",
};

export const KIND_ANSWER: Record<HeistKind, string> = {
  trigger: "One line per clock cycle after reset, each input's value in hex, in port order.",
  patch: "Your fixed design: the whole module, same name and ports.",
  consttime: "Your constant-time checker: the whole module, same name and ports.",
  detect: "Assertions over the design's ports, e.g. always @* if (!rst) assert(...);",
  division: "Two whole numbers, like 22 / 7.",
  proof: "Your answer, checked by the solver.",
};
