/**
 * lib/firmware/board.ts — the little computer that runs C (/firmware), around the CPU a learner built in the RISC-V steps (lib/core/machine.ts), without any change to that CPU. It can
 * only load and store whole words and knows nothing of interrupts, so the board does what real ones have done for such CPUs:
 *
 *   Bytes. Every byte has a second address where it's a word of its own, as the Cortex-M3 does with bits ("bit-banding"). The byte at A is the word at A × 4, a half-word is at A × 2.
 *   The compiler's byte loads become a shift and a word load (api/firmware/bytes.S), and nothing can come between.
 *   Interrupts. The board answers the CPU's next fetch itself, with a jump to the handler, as a device did for the Intel 8080. The jump leaves the way back in tp. When the board sees
 *   the return go by, it may interrupt again: the Z80's devices watched for RETI like that.
 *
 *   0x0000_0000  the program, 16 KB, which only the CPU's fetches see       0x3000_0000  RAM, 8 KB
 *   0x1000_0000  constants, 16 KB, read only                                0x8000_0000  the devices, whole words only
 */
import type { Bus, Core } from "@/lib/core/machine";

export const CODE_BYTES = 16384, ROM_BYTES = 16384, RAM_BYTES = 8192, ROM = 0x10000000, RAM = 0x30000000, IO = 0x80000000;
/** Where the handler's first instruction is, and the return the board watches for: jalr x0, -4(tp). */
export const VECTOR = 0x10, RETURN = 0xffc20067;
export const IRQ = { timer: 1, rx: 2, tx: 4, button: 8 } as const;
/** The devices' registers, in words from IO. */
export const REG = { leds: 0, buttons: 1, uartData: 2, uartStatus: 3, time: 4, timerPeriod: 5, irqEnable: 6, irqPending: 7 } as const;
/** The board's clock. Slow, so that a CPU made of gates keeps up in a browser. */
export const TICKS = 50_000;
/** Clock ticks one byte takes on the serial line. */
export const BYTE_TICKS = 40;
/** Between two typed bytes: 83 a second, faster than anyone types and slow enough for a program that answers each one. */
export const TYPED_TICKS = 600;

/** jal tp, to: what the board puts on the bus. */
export function jumpFrom(pc: number, to = VECTOR): number { const d = to - pc; return ((((d >>> 20) & 1) << 31) | (((d >>> 1) & 0x3ff) << 21) | (((d >>> 11) & 1) << 20) | (((d >>> 12) & 0xff) << 12) | (4 << 7) | 0x6f) >>> 0; }

/** The part between a CPU and its memory that picks bytes out of words: what the extra step on /firmware has a learner build. */
export interface Lsu { load(f3: number, addr: number, word: number): number; store(f3: number, addr: number, value: number): { mask: number; word: number } }
export const softLsu: Lsu = {
  load(f3, addr, word) { const s = (addr & 3) * 8; switch (f3) { case 0: return ((word >>> s) << 24 >> 24) >>> 0; case 1: return ((word >>> (s & 16)) << 16 >> 16) >>> 0; case 4: return (word >>> s) & 0xff; case 5: return (word >>> (s & 16)) & 0xffff; default: return word; } },
  store(f3, addr, value) { const b = addr & 3; return f3 === 0 ? { mask: 1 << b, word: (value << (b * 8)) >>> 0 } : f3 === 1 ? { mask: b & 2 ? 12 : 3, word: (value << ((b & 2) * 8)) >>> 0 } : { mask: 15, word: value }; },
};

export interface Image { code: Uint8Array; rom: Uint8Array }
/** Something that happens to the board from outside, at a clock tick. */
export type Event = { at: number; button: number } | { at: number; receive: number };

export class Board implements Bus {
  readonly ram = new Uint8Array(RAM_BYTES); private ram32 = new Uint32Array(this.ram.buffer); private rom = new Uint8Array(ROM_BYTES); private rom32 = new Uint32Array(this.rom.buffer); private code = new Uint32Array(CODE_BYTES / 4);
  time = 0; leds = 0; buttons = 0; /** What came out of the serial line. */ sent: number[] = []; /** Every change of the LEDs, if anyone wants to know: the tick, and what they show. */ shown: [number, number][] | null = null;
  private lit = new Float64Array(8); private litAt = 0; private litFrom = 0;
  /** Accesses to nowhere, and the first one. */ strays = 0; stray: { pc: number; addr: number; store: boolean } | null = null; /** Bytes lost because the line was still busy, or nobody fetched the last one. */ lost = 0;
  private period = 0; private left = 0; private enable = 0; private pending = 0; private open = true; private inject = false; private now = 0; private busy = 0; private sending = 0; private rx: number[] = []; private queue: Event[] = [];
  interrupts = 0;

  constructor(image: Image, readonly core: Core, events: readonly Event[] = [], private lsu: Lsu | null = null) { if (image.code.length > CODE_BYTES) throw new Error(`The program is ${image.code.length} bytes. ${CODE_BYTES} fit.`); if (image.rom.length > ROM_BYTES) throw new Error(`The constants are ${image.rom.length} bytes. ${ROM_BYTES} fit.`); new Uint8Array(this.code.buffer).set(image.code); this.rom.set(image.rom); this.queue = [...events].sort((a, b) => a.at - b.at); core.reset(); }

  fetch(pc: number) { return this.inject ? jumpFrom(pc) : this.code[(pc >>> 2) & (this.code.length - 1)]; }
  load(addr: number): number { const w = this.wordAt(addr); return this.lsu && ((this.now >>> 12) & 7) !== 2 ? this.lsu.load((this.now >>> 12) & 7, addr, w) : w; }
  private wordAt(addr: number): number {
    const a = addr >>> 0; switch (a >>> 28) {
      case 3: if (a - RAM < RAM_BYTES) return this.ram32[(a - RAM) >>> 2]; break;
      case 1: if (a - ROM < ROM_BYTES) return this.rom32[(a - ROM) >>> 2]; break;
      case 12: { const b = (a - RAM * 4) >>> 2; if (b < RAM_BYTES) return this.ram[b]; break; }
      case 4: { const b = (a - ROM * 4) >>> 2; if (b < ROM_BYTES) return this.rom[b]; break; }
      case 6: { const b = ((a - RAM * 2) >>> 1) & ~1; if (b < RAM_BYTES) return this.ram[b] | (this.ram[b + 1] << 8); break; }
      case 2: { const b = ((a - ROM * 2) >>> 1) & ~1; if (b < ROM_BYTES) return this.rom[b] | (this.rom[b + 1] << 8); break; }
      case 8: return this.read((a & 0xfff) >>> 2);
    }
    this.astray(a, false); return 0;
  }
  store(addr: number, value: number) {
    const a = addr >>> 0, f3 = (this.now >>> 12) & 7; if (this.lsu && f3 !== 2 && a >>> 28 === 3 && a - RAM < RAM_BYTES) { const { mask, word } = this.lsu.store(f3, a, value), at = (a - RAM) & ~3; for (let b = 0; b < 4; b++) if (mask & (1 << b)) this.ram[at + b] = word >>> (b * 8); return; }
    switch (a >>> 28) {
      case 3: if (a - RAM < RAM_BYTES) { this.ram32[(a - RAM) >>> 2] = value; return; } break;
      case 12: { const b = (a - RAM * 4) >>> 2; if (b < RAM_BYTES) { this.ram[b] = value; return; } break; }
      case 6: { const b = ((a - RAM * 2) >>> 1) & ~1; if (b < RAM_BYTES) { this.ram[b] = value; this.ram[b + 1] = value >>> 8; return; } break; }
      case 8: this.write((a & 0xfff) >>> 2, value >>> 0); return;
    }
    this.astray(a, true);
  }
  private astray(addr: number, store: boolean) { this.strays++; this.stray ??= { pc: this.core.pc, addr, store }; }

  private read(r: number): number {
    switch (r) {
      case REG.leds: return this.leds; case REG.buttons: return this.buttons; case REG.uartData: return this.rx[0] ?? 0; case REG.uartStatus: return (this.busy ? 0 : 1) | (this.rx.length ? 2 : 0);
      case REG.time: return this.time >>> 0; case REG.timerPeriod: return this.period; case REG.irqEnable: return this.enable; case REG.irqPending: return this.pending; default: return 0;
    }
  }
  private write(r: number, v: number) {
    if (r === REG.leds) { v &= 0xff; if (v !== this.leds) { this.shown?.push([this.time, v]); this.light(); } this.leds = v; }
    else if (r === REG.uartData) { if (this.busy) this.lost++; else { this.busy = BYTE_TICKS; this.sending = v & 0xff; } }
    else if (r === REG.uartStatus) { if (v & 2) this.rx.shift(); }      // "I've got that byte"
    else if (r === REG.timerPeriod) { this.period = this.left = v; }
    else if (r === REG.irqEnable) this.enable = v & 15; else if (r === REG.irqPending) this.pending &= ~v;      // write 1 to clear, as most chips do
  }

  private light() { for (let i = 0; i < 8; i++) if (this.leds & (1 << i)) this.lit[i] += this.time - this.litAt; this.litAt = this.time; }
  /** How much of the time since the last call each LED was lit, 0 to 1: one that flickers fast enough looks dim. */
  glow(): number[] { this.light(); const all = this.time - this.litFrom, g = Array.from(this.lit, (t, i) => (all ? t / all : (this.leds >> i) & 1)); this.lit.fill(0); this.litFrom = this.time; return g; }
  /** Something from outside, now. */
  happen(e: { button: number } | { receive: number }, at = this.time) { let i = this.queue.length; while (i && this.queue[i - 1].at > at) i--; this.queue.splice(i, 0, { at, ...e } as Event); }
  /** Someone types: one byte at a time on the board's own clock, however fast or in what bursts it's being run. */
  type(bytes: readonly number[]) { for (const receive of bytes) { this.typedTo = Math.max(this.time, this.typedTo + TYPED_TICKS); this.happen({ receive }, this.typedTo); } }
  private typedTo = -TYPED_TICKS;
  /** One instruction, and one tick for the devices. */
  step() {
    this.inject = this.open && (this.pending & this.enable) !== 0; if (this.inject) { this.open = false; this.interrupts++; }
    this.now = this.fetch(this.core.pc); const back = !this.inject && this.now === RETURN; this.core.step(this); this.inject = false; if (back) this.open = true;
    this.time++; if (this.period && --this.left <= 0) { this.left = this.period; this.pending |= IRQ.timer; }
    if (this.busy && !--this.busy) { this.sent.push(this.sending); this.pending |= IRQ.tx; }
    while (this.queue.length && this.queue[0].at <= this.time) { const e = this.queue.shift()!; if ("button" in e) { if (e.button & ~this.buttons) this.pending |= IRQ.button; this.buttons = e.button; } else { if (this.rx.length >= 1) this.lost++; else this.rx.push(e.receive & 0xff); this.pending |= IRQ.rx; } }
  }
  /** Until the program ends (jumps to itself with no interrupt left to wait for), or `max` instructions. */
  run(max: number): "ended" | "running" { for (let n = 0; n < max; n++) { const pc = this.core.pc, was = this.inject; this.step(); if (this.core.pc === pc && !was && this.idle) return "ended"; } return "running"; }
  /** Nothing can wake a program that stands still any more, and its last byte has gone out. */
  get idle() { return !this.enable && !this.busy; }
  get text() { return String.fromCharCode(...this.sent); }
}
