/**
 * lib/lab/parts/screen.ts — a VGA-style screen: the design counts out every pixel and says when a line and a picture end.
 * It locks on to one of two timings by the length of a line, whichever way round the sync pulses are, and says what's wrong
 * when it can't. A line's picture starts `hBack` clocks after hsync ends, the first line `vBack` lines after vsync ends.
 */
import type { PartSpec } from "./index";

export interface Mode { w: number; h: number; hFront: number; hSync: number; hBack: number; vFront: number; vSync: number; vBack: number }
export const MODES: Mode[] = [
  { w: 320, h: 240, hFront: 16, hSync: 48, hBack: 16, vFront: 4, vSync: 2, vBack: 16 },
  { w: 160, h: 120, hFront: 8, hSync: 24, hBack: 8, vFront: 2, vSync: 2, vBack: 7 },
];
export const lineOf = (m: Mode) => m.w + m.hFront + m.hSync + m.hBack;
export const linesOf = (m: Mode) => m.h + m.vFront + m.vSync + m.vBack;
export const cyclesOf = (m: Mode) => lineOf(m) * linesOf(m);
/** The clock both timings are made for, at 60 pictures a second. */
export const screenHz = (m: Mode) => cyclesOf(m) * 60;

export interface ScreenView {
  /** Pictures finished since the last view, and the latest one: a byte a pixel, rrggbb. Null when there's no new one. */
  frames: number; w: number; h: number; pixels: Uint8Array | null;
  /** Why there's no picture. */
  note: string | null;
}
/** Colours of 1, 3 or 6 wires as rrggbb. */
export const widen = (width: number) => (width >= 6 ? (v: number) => v & 63 : width >= 3 ? (v: number) => ((v >> 2) & 1) * 48 | ((v >> 1) & 1) * 12 | (v & 1) * 3 : (v: number) => (v & 1) * 63);

export const SCREEN: PartSpec = {
  name: "Screen", what: "320×240 or 160×120 pixels, 64 colours. Your circuit draws every pixel as the beam passes.",
  pins: [{ name: "hs", dir: "in", width: 1, what: "a pulse at the end of each line" }, { name: "vs", dir: "in", width: 1, what: "a pulse at the end of each picture" }, { name: "rgb", dir: "in", width: 6, what: "rrggbb, the colour now" }],
  auto: { hs: "vga_hs", vs: "vga_vs", rgb: "vga_rgb" },
  make(io) {
    const hs = io.read("hs"), vs = io.read("vs"), rgb = io.read("rgb"), colour = widen(io.width("rgb"));
    let mode: Mode | null = null, back = new Uint8Array(0), front: Uint8Array | null = null, frames = 0;
    let x = 0, line = 0, sinceLine = 0, length = 0, lastH = 0, lastV = 0, hPulse = 1, vPulse = 1, hFor = 0, vFor = 0, hWas = 0, vWas = 0, cycles = 0, vPulses = 0, first = true;
    const missing = !hs || !vs || !rgb;
    const after = missing ? undefined : () => {
      const h = hs!(), v = vs!();
      cycles++; hFor++; vFor++; sinceLine++;
      if (h !== lastH) {
        hPulse = hFor < hWas ? lastH : hWas ? h : hPulse;      // the pulse is the shorter of the two levels
        hWas = hFor; hFor = 0;
        if (h !== hPulse) {                                    // it just ended: a new line
          length = sinceLine; sinceLine = 0; x = -1; line++;
          if (!mode || length !== lineOf(mode)) { const m = MODES.find((k) => lineOf(k) === length) ?? null; if (m !== mode) { mode = m; back = new Uint8Array(m ? m.w * m.h : 0); front = null; } }
        }
        lastH = h;
      }
      if (v !== lastV) {
        vPulse = vFor < vWas ? lastV : vWas ? v : vPulse;
        vWas = vFor; vFor = 0;
        if (v !== vPulse) {                                    // a new picture
          vPulses++; line = -1;
          if (mode && !first) { front = back; back = new Uint8Array(back.length); frames++; }
          first = false;
        }
        lastV = v;
      }
      x++;
      if (mode) {
        const px = x - mode.hBack, py = line - (mode.vBack - 1);
        if (px >= 0 && px < mode.w && py >= 0 && py < mode.h) back[py * mode.w + px] = colour(rgb!());
      }
    };
    return {
      after,
      view(): ScreenView {
        const m = mode, v: ScreenView = { frames, w: m?.w ?? MODES[0].w, h: m?.h ?? MODES[0].h, pixels: front, note: null };
        const wanted = MODES.map((k) => `${lineOf(k)} (${k.w}×${k.h})`).join(" or ");
        if (missing) v.note = "Wire up hs, vs and rgb to see a picture.";
        else if (cycles > 4 * cyclesOf(MODES[0]) || length) {
          if (!length) v.note = "No picture: hsync never pulses.";
          else if (!m) v.note = `No picture: a line is ${length} clocks long. It should be ${wanted}.`;
          else if (!vPulses && cycles > 4 * cyclesOf(m)) v.note = "No picture: vsync never pulses.";
        }
        frames = 0; front = null;
        return v;
      },
    };
  },
};
