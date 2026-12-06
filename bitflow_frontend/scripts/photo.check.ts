import assert from "node:assert/strict";
import { MAX_PHOTO_BYTES, checkPhoto } from "../lib/photo";

const ascii = (s: string) => Array.from(s, (c) => c.charCodeAt(0));
const le16 = (n: number) => [n & 255, n >> 8 & 255];
const le24 = (n: number) => [n & 255, n >> 8 & 255, n >> 16 & 255];

/** A lossy WebP header ("VP8 ") of w×h, padded to `pad` bytes. */
const webpVp8 = (w: number, h: number, pad = 64) => new Uint8Array([
  ...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBP"), ...ascii("VP8 "), 0, 0, 0, 0,
  0, 0, 0, 0x9d, 0x01, 0x2a, ...le16(w), ...le16(h), ...new Array(pad).fill(0),
]);
/** An extended WebP ("VP8X") with the given flags. */
const webpVp8x = (w: number, h: number, flags: number) => new Uint8Array([
  ...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBP"), ...ascii("VP8X"), 10, 0, 0, 0,
  flags, 0, 0, 0, ...le24(w - 1), ...le24(h - 1), ...new Array(32).fill(0),
]);
/** A JPEG: SOI, optional APP1 Exif, SOF0 of w×h. */
const jpeg = (w: number, h: number, exif = false) => new Uint8Array([
  0xff, 0xd8,
  ...(exif ? [0xff, 0xe1, 0, 8, ...ascii("Exif"), 0, 0] : [0xff, 0xe0, 0, 6, ...ascii("JFIF")]),
  0xff, 0xc0, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0,
  0xff, 0xda, 0, 2, 0xff, 0xd9,
]);
const png = new Uint8Array([0x89, ...ascii("PNG"), 13, 10, 26, 10, ...new Array(40).fill(0)]);

assert.deepEqual(checkPhoto(webpVp8(256, 256)), { mime: "image/webp" }, "a 256x256 WebP from the cropper");
assert.deepEqual(checkPhoto(jpeg(256, 256)), { mime: "image/jpeg" }, "a 256x256 JPEG (browsers without WebP encoding)");
assert.deepEqual(checkPhoto(webpVp8x(256, 256, 0x10)), { mime: "image/webp" }, "an extended WebP with alpha");
assert.ok("error" in checkPhoto(png), "a PNG is refused, whatever the upload claims");
const renamed = png; // the bytes decide, not the name or the Content-Type
assert.ok("error" in checkPhoto(renamed), "a PNG renamed to .webp is refused");
assert.ok("error" in checkPhoto(jpeg(256, 256, true)), "a JPEG carrying EXIF is refused");
assert.ok("error" in checkPhoto(webpVp8x(256, 256, 0x08)), "a WebP with the EXIF flag is refused");
assert.ok("error" in checkPhoto(new Uint8Array([...webpVp8x(256, 256, 0), ...ascii("EXIF"), 0, 0, 0, 0])), "a WebP with an EXIF chunk but no flag is refused");
assert.ok("error" in checkPhoto(webpVp8x(256, 256, 0x02)), "an animated WebP is refused");
assert.ok("error" in checkPhoto(webpVp8(2000, 2000)), "an oversized image is refused");
assert.ok("error" in checkPhoto(jpeg(513, 100)), "a JPEG wider than 512 is refused");
assert.ok("error" in checkPhoto(webpVp8(256, 256, MAX_PHOTO_BYTES)), "a file over 64 KB is refused");
assert.ok("error" in checkPhoto(new Uint8Array(0)), "an empty file is refused");
assert.ok("error" in checkPhoto(new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2])), "a JPEG with no frame header is refused");
console.log("photo.check: ok");
