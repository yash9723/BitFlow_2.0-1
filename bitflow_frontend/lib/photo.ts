/**
 * lib/photo.ts — checks on an uploaded profile photo, from its bytes alone (no image library). The browser crops and
 * redraws the photo as a 256×256 WebP or JPEG before upload (components/PhotoCropper.tsx), which drops EXIF/GPS;
 * the server still refuses anything that isn't a small, still WebP or JPEG without EXIF, whatever the client claims.
 * Pure. Self-check: scripts/photo.check.ts.
 */
import { isMinor } from "./privacy";

export const MAX_PHOTO_BYTES = 64 * 1024;
export const MAX_PHOTO_SIDE = 512;
export const PHOTO_SIDE = 256;           // what the cropper produces
export const PHOTO_BLOCK_DAYS = 7;       // after an admin removes a photo, no new one for this long

export type PhotoMime = "image/webp" | "image/jpeg";

const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...Array.from(b.subarray(at, at + n)));
const u16le = (b: Uint8Array, at: number) => b[at] | b[at + 1] << 8;
const u24le = (b: Uint8Array, at: number) => b[at] | b[at + 1] << 8 | b[at + 2] << 16;
const u16be = (b: Uint8Array, at: number) => b[at] << 8 | b[at + 1];

/** Whether the 4 ASCII bytes `tag` appear anywhere in `b`. */
function hasTag(b: Uint8Array, tag: string) {
  const t = Array.from(tag, (c) => c.charCodeAt(0));
  outer: for (let i = 0; i + t.length <= b.length; i++) {
    for (let k = 0; k < t.length; k++) if (b[i + k] !== t[k]) continue outer;
    return true;
  }
  return false;
}

/** WebP: size from the first chunk; VP8X flags tell us about EXIF (0x08) and animation (0x02). */
function webp(b: Uint8Array): { w: number; h: number; exif: boolean; animated: boolean } | null {
  if (b.length < 30 || ascii(b, 0, 4) !== "RIFF" || ascii(b, 8, 4) !== "WEBP") return null;
  const chunk = ascii(b, 12, 4);
  if (chunk === "VP8 ") {
    if (b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null;   // key frame start code
    return { w: u16le(b, 26) & 0x3fff, h: u16le(b, 28) & 0x3fff, exif: false, animated: false };
  }
  if (chunk === "VP8L") {
    if (b[20] !== 0x2f) return null;
    const bits = b[21] | b[22] << 8 | b[23] << 16 | b[24] << 24;
    return { w: (bits & 0x3fff) + 1, h: (bits >>> 14 & 0x3fff) + 1, exif: false, animated: false };
  }
  if (chunk === "VP8X") {
    // EXIF can also sit in an "EXIF" chunk without the flag: look for one anywhere.
    return { w: u24le(b, 24) + 1, h: u24le(b, 27) + 1, exif: (b[20] & 0x08) !== 0 || hasTag(b, "EXIF"), animated: (b[20] & 0x02) !== 0 };
  }
  return null;
}

/** JPEG: walk the markers to the frame header; an APP1 "Exif" segment means EXIF. */
function jpeg(b: Uint8Array): { w: number; h: number; exif: boolean } | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2, exif = false;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01) { i += 2; continue; }   // markers without a length
    const len = u16be(b, i + 2);
    if (len < 2) return null;
    if (m === 0xe1 && ascii(b, i + 4, 4) === "Exif") exif = true;
    const sof = m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc;
    if (sof) return i + 9 <= b.length ? { h: u16be(b, i + 5), w: u16be(b, i + 7), exif } : null;
    if (m === 0xda) return null;   // scan data before any frame header
    i += 2 + len;
  }
  return null;
}

/** The photo's type, or why it's refused. */
export function checkPhoto(bytes: Uint8Array): { mime: PhotoMime } | { error: string } {
  if (bytes.length === 0) return { error: "That file is empty." };
  if (bytes.length > MAX_PHOTO_BYTES) return { error: "That photo is too large. Crop it again (the editor makes a small one)." };
  const w = webp(bytes);
  const info = w ?? jpeg(bytes);
  if (!info) return { error: "Upload a WebP or JPEG photo." };
  if (w?.animated) return { error: "Animated photos aren't allowed." };
  if (info.exif) return { error: "That photo still carries camera data (EXIF). Crop it in the editor, which removes it." };
  if (!info.w || !info.h || info.w > MAX_PHOTO_SIDE || info.h > MAX_PHOTO_SIDE) return { error: `Photos can be at most ${MAX_PHOTO_SIDE}×${MAX_PHOTO_SIDE} pixels.` };
  return { mime: w ? "image/webp" : "image/jpeg" };
}

/** The address a shown photo is served from; `v` changes with each upload so caches refresh. */
export const photoUrl = (username: string, photoAt: Date | string) =>
  `/api/u/${encodeURIComponent(username)}/photo?v=${new Date(photoAt).getTime().toString(36)}`;

/**
 * The photo URL to show for `u`, or null for the pixel avatar: only on a public profile of an adult who isn't banned
 * (the owner always sees their own). A profile hidden by reports still gets a URL here; the photo route answers 404
 * and <UserFace> falls back to the avatar.
 */
export function photoFor(
  u: { id: string; username: string; photoAt?: Date | string | null; publicProfile?: boolean; bannedAt?: Date | string | null; birthYear?: number | null; birthMonth?: number | null },
  viewerId?: string | null,
): string | null {
  if (!u.photoAt) return null;
  if (u.id === viewerId) return photoUrl(u.username, u.photoAt);
  return u.publicProfile && !u.bannedAt && !isMinor(u) ? photoUrl(u.username, u.photoAt) : null;
}
