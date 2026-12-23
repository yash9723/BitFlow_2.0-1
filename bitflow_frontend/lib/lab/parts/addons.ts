/** lib/lab/parts/addons.ts — parts to add to the bench: buzzer, speaker, servo, 74HC595 shift register, keypad, knob, 8×8 LED matrix. */
import { Keypad, ServoMeter, ShiftRegister595 } from "../peripherals";
import type { PartSpec } from "./index";

/** The fastest sound is recorded at, in samples a second. */
const MAX_RATE = 48_000;

export const ADDONS = {
  buzzer: {
    name: "Buzzer", what: "Sounds a note: switch it on and off 440 times a second for an A.",
    pins: [{ name: "buzz", dir: "in", width: 1, what: "flip it to make a sound" }], auto: { buzz: "buzz" },
    make(io) {
      const read = io.read("buzz");
      let edges = 0, cycles = 0, last = 0;
      return {
        after: read ? () => { const v = read(); if (v && !last) edges++; last = v; cycles++; } : undefined,
        view: () => { const hz = cycles ? (edges * io.hz) / cycles : 0; edges = cycles = 0; return hz; },
      };
    },
  },
  speaker: {
    name: "Speaker", what: "Plays exactly what you send: one wire, or a bus for smoother sound.",
    pins: [{ name: "audio", dir: "in", width: 8, what: "the sound wave" }], auto: { audio: "audio" },
    make(io) {
      const read = io.read("audio"), top = 2 ** Math.max(1, io.width("audio")) - 1, rate = Math.min(io.hz, MAX_RATE), step = rate / io.hz;
      let due = 0, sum = 0, n = 0, samples: number[] = [];
      return {
        after: read ? () => { sum += read(); n++; due += step; if (due >= 1) { due -= 1; samples.push(sum / n / top); sum = n = 0; } } : undefined,
        view: () => { const v = { rate, samples: Float32Array.from(samples) }; samples = []; return v; },
      };
    },
  },
  servo: {
    name: "Servo", what: "Turns its arm to the angle your pulse asks for: 1 ms is one end, 2 ms the other.",
    pins: [{ name: "servo", dir: "in", width: 1, what: "a pulse every 20 ms" }], auto: { servo: "servo" },
    make(io) { const m = new ServoMeter(), read = io.read("servo"); return { after: read ? () => m.sample(read()) : undefined, view: () => m.angle(io.hz) }; },
  },
  sr: {
    name: "Shift register", what: "A 74HC595: eight more LEDs from three wires.",
    pins: [{ name: "data", dir: "in", width: 1, what: "the next bit" }, { name: "clk", dir: "in", width: 1, what: "shifts it in" }, { name: "latch", dir: "in", width: 1, what: "shows all eight" }],
    auto: { data: "sr_data", clk: "sr_clk", latch: "sr_latch" },
    make(io) {
      const r = new ShiftRegister595(), d = io.read("data"), c = io.read("clk"), l = io.read("latch");
      return { after: c ? () => r.step(d?.() ?? 0, c(), l?.() ?? 0) : undefined, view: () => r.out };
    },
  },
  keypad: {
    name: "Keypad", what: "Sixteen keys on eight wires: pull one row low and see which column follows.",
    pins: [{ name: "row", dir: "in", width: 4, what: "drive one low at a time" }, { name: "col", dir: "out", width: 4, what: "low where a key is down" }],
    auto: { row: "row", col: "col" },
    make(io) {
      const k = new Keypad(), row = io.read("row"), col = io.drive("col");
      col?.(0xf);
      return {
        before: row && col ? () => col(k.cols(row())) : undefined,
        view: () => Array.from({ length: 16 }, (_, i) => k.pressed.has(i)),
        send: (m: { key: number; down: boolean }) => { if (m.down) k.pressed.add(m.key); else k.pressed.delete(m.key); },
      };
    },
  },
  knob: {
    name: "Knob", what: "Turn it for a number from 0 to 255.",
    pins: [{ name: "knob", dir: "out", width: 8, what: "0 to 255" }], auto: { knob: "knob" },
    make(io) { const drive = io.drive("knob"); let v = 0; return { view: () => v, send: (x: number) => { v = Math.max(0, Math.min(255, Math.round(x))); drive?.(v >>> Math.max(0, 8 - io.width("knob"))); } }; },
  },
  matrix: {
    name: "LED matrix", what: "64 LEDs on 16 wires: light one row at a time, faster than the eye can follow.", light: true,
    pins: [{ name: "row", dir: "in", width: 8, what: "1 picks a row (bit 0 is the top)" }, { name: "col", dir: "in", width: 8, what: "1 lights a column (bit 7 is the left)" }],
    auto: { row: "mat_row", col: "mat_col" },
    make(io) {
      const row = io.read("row"), col = io.read("col"), on = new Float64Array(64);
      return {
        after: row && col ? () => { const r = row(), c = col(); if (r && c) for (let y = 0; y < 8; y++) if ((r >> y) & 1) for (let x = 0; x < 8; x++) on[y * 8 + x] += (c >> (7 - x)) & 1; } : undefined,
        // One row in eight is as bright as a scanned matrix gets, so that counts as full.
        view: (looks) => { const v = Array.from(on, (n) => Math.min(1, (n * 8) / looks)); on.fill(0); return v; },
      };
    },
  },
} satisfies Record<string, PartSpec>;
