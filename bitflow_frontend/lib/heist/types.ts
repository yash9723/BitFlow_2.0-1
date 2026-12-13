/**
 * lib/heist/types.ts — Silicon Heist, the hardware-security CTF: types shared by server and client.
 * The challenge data with its golden designs and reference answers lives in lib/heist/challenges.ts and is
 * server-only (scripts/heist.check.ts fails if a client file imports it). What reaches the browser is a PublicChallenge.
 *
 * Every design uses the same port convention: `clk`, a synchronous active-high `rst`, then the listed ports.
 */

export type HeistKind = "trigger" | "patch" | "consttime" | "detect";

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

export type Challenge = TriggerChallenge | PatchChallenge | ConstTimeChallenge | DetectChallenge;

/** What the browser gets: no golden design, no reference answer, hints only once unlocked. */
export interface PublicChallenge {
  id: string; season: number; kind: HeistKind; title: string; points: number; difficulty: Base["difficulty"];
  brief: string; source: string; top: string;
  inputs?: Port[]; outputs?: Port[]; maxCycles?: number; guessWidth?: number; maxLatency?: number;
  hintCosts: number[];
}

export const KIND_LABEL: Record<HeistKind, string> = {
  trigger: "Find the trigger",
  patch: "Patch it",
  consttime: "Close the timing leak",
  detect: "Write the detector",
};

export const KIND_ANSWER: Record<HeistKind, string> = {
  trigger: "One line per clock cycle after reset, each input's value in hex, in port order.",
  patch: "Your fixed design: the whole module, same name and ports.",
  consttime: "Your constant-time checker: the whole module, same name and ports.",
  detect: "Assertions over the design's ports, e.g. always @* if (!rst) assert(...);",
};
