/**
 * lib/avatar.ts — pixel avatars: a 12×12 grid in 4 colours (index 0 is the background), stored as a short
 * string on User.avatar. No uploads, so there is nothing to host or scan. Everyone has a default drawn from
 * a hash of their name. Pure (browser and server). Self-check: scripts/identity.check.ts.
 *
 * Format: "a1.<4 colours as 24 hex digits>.<144 cells, 2 bits each, as 48 base64url characters>", or
 * "a2.<colours>.<frame 1>.<frame 2>" for a two-frame animation (the Avatar component alternates them when asked;
 * everything else, emails and share images included, uses frame 1 = `cells`).
 */
import { isMinor, publicName, type PrivacyUser } from "./privacy";

export const SIZE = 12;
export const CELLS = SIZE * SIZE;
export interface Avatar { palette: [string, string, string, string]; cells: number[]; frame2?: number[] }

/** Dark background plus three inks, in the site's phosphor style. The editor offers these first. */
export const PRESETS: Avatar["palette"][] = [
  ["#0d0e11", "#00e87a", "#7dffb8", "#00863f"],
  ["#0d0e11", "#ffb84d", "#ffe0a8", "#b86a00"],
  ["#0d0e11", "#4db8ff", "#b3e1ff", "#1d6fb0"],
  ["#0d0e11", "#ff6b9a", "#ffc2d6", "#b02a55"],
  ["#0d0e11", "#c58bff", "#e8d4ff", "#6d3ab0"],
  ["#14161b", "#eeeeee", "#9598ac", "#ff4f4f"],
];

const HEX = /^#[0-9a-f]{6}$/;
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** 2-bit cells (a multiple of 12 long) as base64url: 4 cells per byte, 3 bytes per 4 characters, no padding. */
export function packCells(cells: number[]): string {
  const bytes: number[] = [];
  for (let i = 0; i < cells.length; i += 4) bytes.push(cells[i] << 6 | cells[i + 1] << 4 | cells[i + 2] << 2 | cells[i + 3]);
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = bytes[i] << 16 | bytes[i + 1] << 8 | bytes[i + 2];
    out += B64[n >> 18 & 63] + B64[n >> 12 & 63] + B64[n >> 6 & 63] + B64[n & 63];
  }
  return out;
}
export function unpackCells(s: string): number[] {
  const cells: number[] = [];
  for (let i = 0; i < s.length; i += 4) {
    const n = B64.indexOf(s[i]) << 18 | B64.indexOf(s[i + 1]) << 12 | B64.indexOf(s[i + 2]) << 6 | B64.indexOf(s[i + 3]);
    for (const b of [n >> 16 & 255, n >> 8 & 255, n & 255]) cells.push(b >> 6 & 3, b >> 4 & 3, b >> 2 & 3, b & 3);
  }
  return cells;
}
export const paletteHex = (p: string[]) => p.map((c) => c.slice(1)).join("");
export const hexPalette = (h: string) => [0, 1, 2, 3].map((i) => "#" + h.slice(i * 6, i * 6 + 6)) as Avatar["palette"];

export function encodeAvatar(a: Avatar): string {
  const pal = paletteHex(a.palette);
  return a.frame2 ? `a2.${pal}.${packCells(a.cells)}.${packCells(a.frame2)}` : `a1.${pal}.${packCells(a.cells)}`;
}

/** The avatar a string holds, or null when it isn't one (anything malformed falls back to the default). */
export function decodeAvatar(s: unknown): Avatar | null {
  if (typeof s !== "string") return null;
  const m = /^a1\.([0-9a-f]{24})\.([A-Za-z0-9_-]{48})$/.exec(s) ?? /^a2\.([0-9a-f]{24})\.([A-Za-z0-9_-]{48})\.([A-Za-z0-9_-]{48})$/.exec(s);
  if (!m) return null;
  return { palette: hexPalette(m[1]), cells: unpackCells(m[2]), ...(m[3] ? { frame2: unpackCells(m[3]) } : {}) };
}

/** Just the first frame: for lists, emails and share images. */
export const stillAvatar = (a: Avatar): Avatar => ({ palette: a.palette, cells: a.cells });

const validCells = (cells: number[]) => cells.length === CELLS && cells.every((c) => c === 0 || c === 1 || c === 2 || c === 3);
export const validAvatar = (a: Avatar) =>
  a.palette.length === 4 && a.palette.every((c) => HEX.test(c)) && validCells(a.cells) && (!a.frame2 || validCells(a.frame2));

/** FNV-1a: a stable seed from a name. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

/** A symmetric space-invader style sprite from a seed: the same name always draws the same avatar. */
export function defaultAvatar(seed: string): Avatar {
  let x = hash(seed) || 1;
  const rand = () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; };
  const palette = PRESETS[Math.floor(rand() * 5)];   // the coloured presets, not the grey one
  const cells = new Array(CELLS).fill(0);
  for (let r = 1; r < SIZE - 1; r++) {
    for (let c = 1; c < SIZE / 2; c++) {
      const p = rand();
      const v = p < 0.42 ? 1 : p < 0.52 ? 2 : p < 0.6 ? 3 : 0;
      cells[r * SIZE + c] = cells[r * SIZE + (SIZE - 1 - c)] = v;
    }
  }
  return { palette, cells };
}

/** What someone else sees: under-18s always get the default for their "Student xxxx" name, so a drawing can't identify them. */
export function avatarFor(u: PrivacyUser & { id: string; username: string; avatar?: string | null }, viewerId?: string | null): Avatar {
  if (isMinor(u) && u.id !== viewerId) return defaultAvatar(publicName(u));
  return decodeAvatar(u.avatar) ?? defaultAvatar(u.username);
}
