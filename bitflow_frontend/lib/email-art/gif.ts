/**
 * lib/email-art/gif.ts — a scene's frames as an animated GIF, each die pixel drawn 2×2.
 * Frame 0 is the whole picture; later frames carry only the pixels that changed (the rest is index 31,
 * transparent, over the previous frame), which keeps a 48-frame header to tens of kilobytes.
 */
import { GIFEncoder } from "gifenc";
import { I, PALETTE, type Raster } from "./raster";
import { FRAME_MS, HOLD_MS, frames, type Scene } from "./scenes";

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function scaled(r: Raster, s: number): Uint8Array {
  const W = r.w * s, out = new Uint8Array(W * r.h * s);
  for (let y = 0; y < r.h * s; y++) for (let x = 0; x < W; x++) out[y * W + x] = r.px[Math.floor(y / s) * r.w + Math.floor(x / s)];
  return out;
}

/** Encodes still or animated pictures. `avatar` fills palette slots 25-28. */
export function encode(list: Raster[], opts: { scale?: number; avatar?: string[]; delays?: number[] } = {}): Uint8Array {
  const s = opts.scale ?? 2;
  const pal = PALETTE.map((c, i) => rgb(opts.avatar && i >= I.av && i < I.av + 4 ? opts.avatar[i - I.av] : c));
  const gif = GIFEncoder();
  let prev: Uint8Array | null = null;
  list.forEach((r, k) => {
    const cur = scaled(r, s), w = r.w * s, h = r.h * s;
    const delay = opts.delays?.[k] ?? 0;
    if (!prev) gif.writeFrame(cur, w, h, { palette: pal, delay, repeat: list.length > 1 ? 0 : -1 });
    else {
      const d = new Uint8Array(cur.length);
      for (let i = 0; i < cur.length; i++) d[i] = cur[i] === prev[i] ? I.keep : cur[i];
      gif.writeFrame(d, w, h, { delay, transparent: true, transparentIndex: I.keep, dispose: 1 });
    }
    prev = cur;
  });
  gif.finish();
  return gif.bytes();
}

/** A scene's header GIF: hold the still picture, play one pass, end on the still picture. */
export function sceneGif(s: Scene): Uint8Array {
  const list = frames(s);
  return encode(list, { avatar: s.avatar?.palette, delays: list.map((_, k) => (k === 0 ? HOLD_MS : FRAME_MS)) });
}
