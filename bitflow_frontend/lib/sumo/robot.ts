/**
 * lib/sumo/robot.ts — a sumo robot's circuit: its ports, what it weighs, its class, and how its gates drive it in the ring.
 * Pure (server and browser). The ring and its rules: lib/sumo/ring.ts.
 */
import { compile, type Sim } from "@/lib/core/compile";
import type { Bit, BoardNetlist } from "@/lib/gate-sim";
import { STARTS, bout, pack, type Bout, type Pilot } from "@/lib/sumo/ring";

export const TOP_MODULE = "sumo", MAX_CODE_CHARS = 30_000;
export const PORTS: { name: string; dir: "input" | "output"; width: number; needed?: boolean; what: string }[] = [
  { name: "clk", dir: "input", width: 1, what: "100 ticks a second" },
  { name: "rst", dir: "input", width: 1, what: "1 for the first two ticks" },
  { name: "rim", dir: "input", width: 4, what: "1 over the white rim: [3] front left, [2] front right, [1] back left, [0] back right" },
  { name: "left", dir: "input", width: 3, what: "the other robot on your left: 0 not seen, 1 far to 7 touching" },
  { name: "ahead", dir: "input", width: 3, what: "the same, straight ahead" },
  { name: "right", dir: "input", width: 3, what: "the same, on your right" },
  { name: "motor_l", dir: "output", width: 4, needed: true, what: "left wheel, signed: -7 full speed back to 7 full speed forward" },
  { name: "motor_r", dir: "output", width: 4, needed: true, what: "right wheel, the same" },
];

/** A flip-flop is about six gates of silicon. */
export const FF_WEIGHT = 6;
export const CLASSES = [
  { id: "feather", name: "Feather", limit: 100, about: "Reflexes and a few bits of memory." },
  { id: "middle", name: "Middle", limit: 400, about: "Room for a plan: timers, a state machine, a feint." },
  { id: "open", name: "Open", limit: 2000, about: "Anything goes. Lighter robots are welcome." },
] as const;
export type ClassId = (typeof CLASSES)[number]["id"];
export const isClass = (s: unknown): s is ClassId => CLASSES.some((c) => c.id === s);
export const classFor = (weight: number): ClassId | null => CLASSES.find((c) => weight <= c.limit)?.id ?? null;

/** Where a learner starts: it looks around, charges, and backs away from the edge. */
export const STARTER = `// Your robot. A hundred times a second it looks, and sets its two wheels
// from -7 (full speed back) to 7 (full speed forward).
module sumo (
  input                   clk, rst,
  input             [3:0] rim,                 // white edge under a corner: front left, front right, back left, back right
  input             [2:0] left, ahead, right,  // the other robot: 0 not seen, 1 far, up to 7 touching
  output reg signed [3:0] motor_l, motor_r
);
  always @* begin
    if (rim[3] || rim[2])  begin motor_l = -7; motor_r = -4; end   // the edge is in front: back away, turning
    else if (ahead != 0)   begin motor_l =  7; motor_r =  7; end   // there it is: push
    else                   begin motor_l =  3; motor_r = -3; end   // look around
  end
endmodule
`;

/** Registers start at 0. Yosys honours another starting value in some designs and drops it in others, so none is allowed: a sentence, or null. */
export function startProblem(code: string): string | null {
  const bare = code.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, " "), rule = "Registers start at 0 here. Give them other values while rst is 1.";
  if (/\binitial\b/.test(bare)) return `An initial block doesn't run in a chip. ${rule}`;
  for (const [decl] of bare.matchAll(/\b(?:reg|logic|bit)\b[^;()]*/g)) for (const [, name, value] of decl.matchAll(/(\w+)\s*=\s*([^,]+)/g)) if (!/^(?:\d*\s*'[sS]?[bdhoBDHO]\s*)?0+\s*$/.test(value)) return `${name} starts at ${value.trim().slice(0, 20)}. ${rule}`;
  return null;
}

/** What's wrong with a robot's ports, checked on the netlist, or null. Inputs a robot doesn't use can be left out. */
export function portProblem(net: BoardNetlist): string | null {
  const say = (p: (typeof PORTS)[number]) => `${p.name} (${p.dir}, ${p.width} bit${p.width > 1 ? "s" : ""})`;
  const wrong = PORTS.filter((p) => { const have = net.ports[p.name]; return have ? have.direction !== p.dir || have.bits.length !== p.width : p.needed; });
  if (wrong.length) return `The robot's ports don't match. Check ${wrong.map(say).join(", ")}. The top module must be ${TOP_MODULE}.`;
  const extra = Object.keys(net.ports).filter((n) => !PORTS.some((p) => p.name === n));
  return extra.length ? `A robot has no port called ${extra.join(" or ")}.` : null;
}

/** sim: the compiled circuit, just switched on. Two of them, so that a robot can fight itself. */
export interface Robot { sim: (side: 0 | 1) => Sim; gates: number; ffs: number; weight: number; kind: ClassId }
/** A netlist as a robot, or a sentence about why it can't be one. */
export function robotFrom(net: BoardNetlist): { ok: true; robot: Robot } | { ok: false; error: string } {
  const ports = portProblem(net);
  if (ports) return { ok: false, error: ports };
  let first: Sim;
  try { first = compile(net); } catch (e) { return { ok: false, error: e instanceof Error ? e.message : "The design can't be run." }; }
  if (first.slow) return { ok: false, error: "Every register must be clocked by the rising edge of clk itself: no falling edges, latches, divided or gated clocks." };
  const { gates, ffs } = first, weight = gates + FF_WEIGHT * ffs, kind = classFor(weight);
  if (!kind) return { ok: false, error: `This robot weighs ${weight.toLocaleString("en")} gates (${gates.toLocaleString("en")} and ${ffs.toLocaleString("en")} flip-flops at ${FF_WEIGHT} each). The heaviest class takes ${CLASSES[2].limit.toLocaleString("en")}.` };
  const sims: [Sim, Sim | null] = [first, null];
  return { ok: true, robot: { gates, ffs, weight, kind, sim: (side) => { const s = sims[side] ??= compile(net); s.reset(); return s; } } };
}

const signed = (v: number) => (v > 7 ? v - 16 : v);
/** The circuit at the controls: its inputs, the logic between, its motors, then one clock edge. */
export function pilot(sim: Sim): Pilot {
  const { clk: _clk, ...set } = sim.set, l = sim.get.motor_l, r = sim.get.motor_r;
  return (s, rst) => {
    set.rst?.(rst); set.rim?.(s.rim); set.left?.(s.left); set.ahead?.(s.ahead); set.right?.(s.right);
    sim.settle(0);
    const m = pack(signed(l()), signed(r()));
    sim.clock();
    return m;
  };
}
export const fight = (start: number, a: Robot, b: Robot): Bout => bout(start, pilot(a.sim(0)), pilot(b.sim(1)));
/** All three starts, as one short string from the first robot's side: "WwL". */
export const match = (a: Robot, b: Robot) => STARTS.map((_, s) => fight(s, a, b).ending).join("");

/** A netlist as a short string to store or send: each cell is a number for its kind and pins, then its nets. */
export function packNet(net: BoardNetlist): string {
  const kinds: string[] = [], cells = net.cells.map((c) => {
    const pins = Object.keys(c.conn), key = `${c.type}:${pins}`;
    let k = kinds.indexOf(key); if (k < 0) k = kinds.push(key) - 1;
    return [k, ...pins.map((p) => c.conn[p][0])];
  });
  return JSON.stringify([Object.entries(net.ports).map(([n, p]) => [n, p.direction, p.bits]), kinds, cells]);
}
export function unpackNet(text: string): BoardNetlist {
  const [ports, kinds, cells] = JSON.parse(text) as [[string, string, Bit[]][], string[], [number, ...Bit[]][]];
  const known = kinds.map((k) => { const i = k.indexOf(":"); return { type: k.slice(0, i), pins: k.slice(i + 1).split(",") }; });
  return {
    ports: Object.fromEntries(ports.map(([n, direction, bits]) => [n, { direction, bits }])),
    cells: cells.map(([k, ...nets]) => ({ type: known[k].type, conn: Object.fromEntries(known[k].pins.map((p, i) => [p, [nets[i]]])) })),
  };
}

const FIRST = ["Copper", "Iron", "Silver", "Cobalt", "Amber", "Velvet", "Paper", "Thunder", "Quiet", "Crooked", "Lucky", "Stubborn", "Rusty", "Polite", "Hungry", "Sleepy", "Electric", "Granite", "Midnight", "Golden", "Wobbly", "Swift", "Grumpy", "Cosmic", "Salty", "Turbo", "Hollow", "Brave", "Pocket", "Neon", "Marble", "Restless"];
const SECOND = ["Badger", "Tortoise", "Falcon", "Mango", "Teapot", "Rhino", "Pebble", "Comet", "Otter", "Walrus", "Beetle", "Cactus", "Panda", "Kettle", "Moose", "Lobster", "Yak", "Pickle", "Cobra", "Turnip", "Bison", "Anvil", "Gecko", "Hippo", "Magnet", "Marmot", "Boulder", "Samosa", "Dumpling", "Piston", "Mantis", "Puffin"];
const COLOURS = ["#2bff88", "#ff7a3c", "#4db8ff", "#ffd23c", "#ff5c8a", "#b98cff", "#35e0d0", "#f2f2ea"];
/** A robot's name and colour come from its id: nothing to type, so nothing to moderate. */
export function looksOf(id: string): { name: string; colour: string } {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h ^= h >>> 13;
  return { name: `${FIRST[h & 31]} ${SECOND[(h >>> 5) & 31]}`, colour: COLOURS[(h >>> 10) & 7] };
}
