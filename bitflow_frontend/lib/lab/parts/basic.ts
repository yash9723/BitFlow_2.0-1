/** lib/lab/parts/basic.ts — the parts fixed on the lab board: LEDs, an RGB LED, four 7-segment digits, two buttons, four switches, a serial port. */
import { HEX_SEGS } from "../../board-io";
import { UartReceiver, UartTransmitter } from "../../uart";
import type { PartIo, PartSpec } from "./index";

/** Cycles of the simulated clock per serial bit (lessons with BAUD set it to CLK_HZ / 16). */
export const UART_CYCLES = 16;

/** Adds up how often each bit is 1: brightness, so an LED switched on and off fast looks dim. */
export function brightness(read: (() => number) | null, bits: number, decode: (v: number) => number = (v) => v) {
  const on = new Float64Array(bits);
  return {
    after() { if (!read) return; const v = decode(read()); for (let i = 0; i < bits; i++) on[i] += (v >>> i) & 1; },
    take(looks: number) { const out = Array.from(on, (x) => x / looks); on.fill(0); return out; },
  };
}
/** A row of inputs that hold what the person set. */
function levels(io: PartIo, pin: string) {
  const drive = io.drive(pin);
  let value = 0;
  return { view: () => value, send: (v: number) => { value = v >>> 0; drive?.(value); } };
}

export const BASICS = {
  leds: {
    name: "LEDs", what: "Six LEDs. Switch one fast and it looks dim.", onBoard: true, light: true,
    pins: [{ name: "led", dir: "in", width: 6, what: "1 lights the LED" }], auto: { led: "led" },
    make(io) { const b = brightness(io.read("led"), 6); return { after: b.after, view: b.take }; },
  },
  rgb: {
    name: "RGB LED", what: "Red, green and blue in one LED.", onBoard: true, light: true,
    pins: [{ name: "rgb", dir: "in", width: 3, what: "bit 2 red, bit 1 green, bit 0 blue" }], auto: { rgb: "rgb" },
    make(io) { const b = brightness(io.read("rgb"), 3); return { after: b.after, view: (n) => b.take(n).reverse() }; },
  },
  digits: {
    name: "Display", what: "Four 7-segment digits. Four wires show a number, seven or eight drive the segments.", onBoard: true, light: true,
    pins: [0, 1, 2, 3].map((d) => ({ name: `d${d}`, dir: "in" as const, width: 8, optional: true, what: d ? "a digit" : "the rightmost digit" })),
    auto: { d0: "hex0|seg0", d1: "hex1|seg1", d2: "hex2|seg2", d3: "hex3|seg3" },
    make(io) {
      const ds = [0, 1, 2, 3].map((d) => brightness(io.read(`d${d}`), 8, io.width(`d${d}`) <= 4 ? (v) => HEX_SEGS[v & 15] : undefined)).map((b, d) => ({ ...b, on: io.width(`d${d}`) > 0 }));
      return { after() { for (const d of ds) if (d.on) d.after(); }, view: (n) => ds.map((d) => d.take(n)) };
    },
  },
  buttons: {
    name: "Buttons", what: "Two buttons: 1 while you hold one down.", onBoard: true,
    pins: [{ name: "btn", dir: "out", width: 2, what: "1 while held" }], auto: { btn: "btn" }, make: (io) => levels(io, "btn"),
  },
  switches: {
    name: "Switches", what: "Four switches.", onBoard: true,
    pins: [{ name: "sw", dir: "out", width: 4, what: "1 when on" }], auto: { sw: "sw" }, make: (io) => levels(io, "sw"),
  },
  serial: {
    name: "Serial port", what: "Text to and from the computer (8 data bits, 1 stop bit).", onBoard: true,
    pins: [{ name: "tx", dir: "in", width: 1, optional: true, what: "what the design sends" }, { name: "rx", dir: "out", width: 1, optional: true, what: "what it receives" }],
    auto: { tx: "tx", rx: "rx" },
    make(io) {
      const cycles = io.opts.cycles ?? UART_CYCLES, tx = io.read("tx"), rx = io.drive("rx");
      const out = new UartReceiver(cycles), into = new UartTransmitter(cycles);
      let text = "", errors = 0;
      rx?.(1);
      return {
        before: rx ? () => rx(into.next()) : undefined,
        after: tx ? () => { const r = out.sample(tx()); if (r === "error") { errors++; text += "\ufffd"; } else if (r !== null) text += String.fromCharCode(r); } : undefined,
        view: () => { const v = { text, errors }; text = ""; return v; },
        send: (t: string) => into.send(new TextEncoder().encode(t)),
      };
    },
  },
} satisfies Record<string, PartSpec>;
