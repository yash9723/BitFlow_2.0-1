/**
 * lib/home/palette.ts — the colours of the landing page's picture: `out` picks one of sixteen bands with its upper four bits.
 * BitFlow's own green, near-black and pale mint, and one pink edge, so any line anyone types still looks like BitFlow.
 */
const VOID = [7, 8, 10], DEEP = [0, 61, 34], DIM = [0, 176, 92], PHOSPHOR = [0, 232, 122], MINT = [184, 255, 219], PLUM = [74, 14, 48], PINK = [255, 79, 139];
export const BANDS = [VOID, DEEP, DIM, PHOSPHOR, PHOSPHOR, MINT, PHOSPHOR, PHOSPHOR, DIM, DEEP, DEEP, VOID, PLUM, PINK, PLUM, VOID];

/** Each band as one pixel of ImageData (little-endian RGBA). */
export const PIXELS = Uint32Array.from(BANDS, ([r, g, b]) => (255 << 24 | b << 16 | g << 8 | r) >>> 0);

const linear = (c: number) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
/** Each band's relative luminance, 0 to 1 (WCAG). */
export const LIGHT = BANDS.map(([r, g, b]) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b));
