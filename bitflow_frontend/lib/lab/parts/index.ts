/**
 * lib/lab/parts — everything that can be wired to a design in the Board Lab, simulated cycle by cycle beside it.
 * A part says which pins it has, and make() gives it the wires: read() a pin the design drives, drive() one it doesn't.
 *   basic.ts    LEDs, RGB LED, 7-segment digits, buttons, switches, serial port
 *   addons.ts   buzzer, speaker, servo, 74HC595, keypad, knob, 8×8 LED matrix
 *   screen.ts   a VGA-style screen          robot.ts   a two-wheeled robot on a mat, with line and distance sensors
 * Pure, no DOM. Self-check: scripts/lab-engine.check.ts.
 */
import { ADDONS } from "./addons";
import { BASICS } from "./basic";
import { ROBOT } from "./robot";
import { SCREEN } from "./screen";

export interface PartIo {
  hz: number;
  opts: Record<string, number>;
  /** How many bits are wired to a pin (0: none). */
  width(pin: string): number;
  /** What the design puts on a pin, or null when nothing is wired to it. */
  read(pin: string): (() => number) | null;
  /** Put a value on one of the design's inputs, or null when it isn't wired to one. */
  drive(pin: string): ((value: number) => void) | null;
}
export interface Part {
  /** Before each clock edge: put values on the design's inputs. */
  before?: () => void;
  /** After each clock edge: look at its outputs. */
  after?: () => void;
  /** What to draw since the last call. `looks`: how many times after() ran, for a light. */
  view: (looks: number) => unknown;
  /** Something the person did: a button, a key, text to send. */
  send?: (message: any) => void;
}
/** in: the design drives it. out: the part drives the design. */
export interface Pin { name: string; dir: "in" | "out"; width: number; what: string; optional?: boolean }
export interface PartSpec {
  name: string;
  what: string;
  pins: Pin[];
  /** The port each pin goes to by itself, by name. */
  auto: Record<string, string>;
  /** Only its brightness matters, so it needn't be looked at on every cycle. */
  light?: boolean;
  /** Fixed on the lab board, not something to add. */
  onBoard?: boolean;
  make: (io: PartIo) => Part;
}

const ALL = { ...BASICS, ...ADDONS, screen: SCREEN, robot: ROBOT } satisfies Record<string, PartSpec>;
export type PartKind = keyof typeof ALL;
export const PARTS: Record<PartKind, PartSpec> = ALL;
export const PART_KINDS = Object.keys(ALL) as PartKind[];

/** The parts a design's port names ask for, each pin wired to the port of its name (`led`, `vga_hs`, `motor_l`…). */
export function autoWire(ports: Record<string, { direction: string }>, kinds: PartKind[] = PART_KINDS): { id: string; kind: PartKind; pins: Record<string, string> }[] {
  return kinds.flatMap((kind) => {
    const pins = Object.fromEntries(PARTS[kind].pins.flatMap((p) => {
      const port = PARTS[kind].auto[p.name]?.split("|").find((n) => ports[n] && (ports[n].direction === "input") === (p.dir === "out"));
      return port ? [[p.name, port]] : [];
    }));
    return Object.keys(pins).length ? [{ id: kind, kind, pins }] : [];
  });
}
