/**
 * lib/email-art/raster.ts — a tiny indexed-colour canvas for the email artwork: rectangles, lines, pixel text
 * (pixelfx's fonts) and 7-segment digits. Pure, no DOM: the art route and the asset script both draw with it.
 * Colours are palette indices into PALETTE, the site's tokens plus the die's layer colours.
 */
import { rasterText, textWidth as fxWidth } from "@/lib/pixelfx/core/font";

/** 32 entries. 25-28 take an avatar's colours; 31 is the GIF's "unchanged" index in delta frames. */
export const PALETTE: string[] = [
  "#07080a", "#0d0e11", "#13141a", "#1a1b22", "#22232d", "#2e3040", "#80839d", "#9598ac",   // 0-7  void … ghost
  "#b0b3cc", "#e8eaf6", "#0a2418", "#00b05c", "#00e87a", "#00ff88", "#ffb84d", "#7a5420",   // 8-15 pale, bright, phosphor ramp, warn
  "#ff4f4f", "#0f2a1c", "#174230", "#2f7a52", "#101218", "#1b1d26", "#3a3d4f", "#5b6080",   // 16-23 danger, m1, m2, via, cell, cell edge, pad, pad lit
  "#00602f", "#0d0e11", "#00e87a", "#7dffb8", "#00863f", "#111217", "#17181f", "#000000",   // 24 tail, 25-28 avatar, 29-30 tiles, 31 spare
];
export const I = {
  void: 0, pit: 1, shaft: 2, surface: 3, rim: 4, muted: 5, dim: 6, ghost: 7, pale: 8, bright: 9,
  faint: 10, phosDim: 11, phos: 12, glow: 13, warn: 14, warnDim: 15, danger: 16,
  m1: 17, m2: 18, via: 19, cell: 20, edge: 21, pad: 22, padLit: 23, tail: 24, av: 25, tileA: 29, tileB: 30, keep: 31,
} as const;

export class Raster {
  readonly px: Uint8Array;
  constructor(readonly w: number, readonly h: number, fill = 0) { this.px = new Uint8Array(w * h).fill(fill); }
  set(x: number, y: number, c: number) {
    x = Math.round(x); y = Math.round(y);
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c;
  }
  rect(x: number, y: number, w: number, h: number, c: number) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }
  frame(x: number, y: number, w: number, h: number, c: number) {
    this.rect(x, y, w, 1, c); this.rect(x, y + h - 1, w, 1, c); this.rect(x, y, 1, h, c); this.rect(x + w - 1, y, 1, h, c);
  }
  clone() { const r = new Raster(this.w, this.h); r.px.set(this.px); return r; }
}

export type Font = "mini" | "big";
export const textWidth = (s: string, font: Font = "big", scale = 1) => fxWidth(s, font) * scale;
export function text(r: Raster, x: number, y: number, s: string, c: number, font: Font = "big", scale = 1) {
  rasterText(s, font, (px: number, py: number) => r.rect(x + px * scale, y + py * scale, scale, scale, c));
}

//      a
//    f   b      A 7-segment digit, w×h, segments t thick: lit segments in `on`, the dark ones in `off`
//      g        (a real display shows its dark segments, which is what makes it read as one).
//    e   c
//      d
const SEG: Record<string, string> = {
  "0": "abcdef", "1": "bc", "2": "abdeg", "3": "abcdg", "4": "bcfg", "5": "acdfg", "6": "acdefg", "7": "abc", "8": "abcdefg", "9": "abcdfg", "-": "g",
};
export function seg7(r: Raster, x: number, y: number, ch: string, on: number, off: number, w = 12, h = 22, t = 3) {
  const lit = SEG[ch] ?? "";
  const mid = y + ((h - t) >> 1), lower = y + h - t - mid - t;
  const parts: Record<string, [number, number, number, number]> = {
    a: [x + 1, y, w - 2, t], g: [x + 1, mid, w - 2, t], d: [x + 1, y + h - t, w - 2, t],
    f: [x, y + 1, t, mid - y - 1], b: [x + w - t, y + 1, t, mid - y - 1], e: [x, mid + t, t, lower], c: [x + w - t, mid + t, t, lower],
  };
  for (const [k, [px, py, pw, ph]] of Object.entries(parts)) r.rect(px, py, pw, ph, lit.includes(k) ? on : off);
}
