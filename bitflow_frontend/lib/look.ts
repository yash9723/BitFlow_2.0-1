/**
 * lib/look.ts — how a profile looks (User.look, JSON): a 48×12 pixel banner, an accent colour, a status line and a
 * README. Pure (browser and server). `parseLook` reads leniently (bad parts are dropped); `lookEdit` checks a
 * PATCH /api/profile { look } strictly. Shown only on public profiles, which under-18s can't have.
 * Self-check: scripts/look.check.ts.
 *
 * Banner format: "b1.<4 colours as 24 hex digits>.<576 cells, 2 bits each, as 192 base64url characters>"
 */
import type { CSSProperties } from "react";
import { hexPalette, packCells, paletteHex, unpackCells, PRESETS } from "./avatar";

export const BANNER_W = 48;
export const BANNER_H = 12;
export const BANNER_CELLS = BANNER_W * BANNER_H;
export const MAX_STATUS = 60;
export const MAX_README = 4000;

export const ACCENTS = { phosphor: "#00e87a", amber: "#ffb84d", cyan: "#4db8ff", magenta: "#ff6b9a", violet: "#c58bff" } as const;
/** The same accents dark enough to read on a light site theme (4.5:1 on every light page colour, scripts/look.check.ts). */
export const ACCENTS_ON_LIGHT: Record<keyof typeof ACCENTS, string> = { phosphor: "#00672f", amber: "#7a4d00", cyan: "#08589a", magenta: "#961a54", violet: "#5e35a0" };
/**
 * CSS variables for a profile accent's text: --look on a dark site theme, --look-l on a light one. Pair with the class
 * text-[color:var(--look)] [[data-theme=light]_&]:text-[color:var(--look-l)] (written out where it's used, for Tailwind).
 */
export const lookTextVars = (a: keyof typeof ACCENTS) => ({ "--look": ACCENTS[a], "--look-l": ACCENTS_ON_LIGHT[a] }) as CSSProperties;
export type Accent = keyof typeof ACCENTS;
const isAccent = (a: unknown): a is Accent => typeof a === "string" && Object.hasOwn(ACCENTS, a);

export interface Banner { palette: [string, string, string, string]; cells: number[] }
export interface Look { banner: Banner | null; accent: Accent; status: string | null; readme: string | null }
export const EMPTY_LOOK: Look = { banner: null, accent: "phosphor", status: null, readme: null };

const HEX = /^#[0-9a-f]{6}$/;
const BANNER_RE = /^b1\.([0-9a-f]{24})\.([A-Za-z0-9_-]{192})$/;

export const encodeBanner = (b: Banner) => `b1.${paletteHex(b.palette)}.${packCells(b.cells)}`;
export function decodeBanner(s: unknown): Banner | null {
  const m = typeof s === "string" ? BANNER_RE.exec(s) : null;
  return m ? { palette: hexPalette(m[1]), cells: unpackCells(m[2]) } : null;
}
export const validBanner = (b: Banner) =>
  b.palette.length === 4 && b.palette.every((c) => HEX.test(c)) && b.cells.length === BANNER_CELLS && b.cells.every((c) => c >= 0 && c <= 3 && Number.isInteger(c));

/** Text for one line: no control characters (newlines included), spaces collapsed. */
const range = (a: number, b: number) => `${String.fromCharCode(a)}-${String.fromCharCode(b)}`;
const ONE_LINE_JUNK = new RegExp(`[${range(0, 31)}${String.fromCharCode(127, 0x2028, 0x2029)}]`, "g");   // control characters, line breaks
const README_JUNK = new RegExp(`[${range(0, 8)}${range(11, 31)}${String.fromCharCode(127)}]`, "g");          // the same, keeping tab and newline
const oneLine = (s: string) => s.replace(ONE_LINE_JUNK, " ").replace(/\s+/g, " ").trim();
/** README text: control characters other than newline and tab removed, Windows newlines unified. */
const readmeText = (s: string) => s.replace(/\r\n?/g, "\n").replace(README_JUNK, "").trim();

/** The stored look, with anything invalid dropped. */
export function parseLook(json: string | null | undefined): Look {
  let v: Record<string, unknown> = {};
  try { const p = JSON.parse(json ?? "{}"); if (p && typeof p === "object" && !Array.isArray(p)) v = p; } catch { /* default */ }
  const banner = decodeBanner(v.banner);
  const status = typeof v.status === "string" ? oneLine(v.status).slice(0, MAX_STATUS) : "";
  const readme = typeof v.readme === "string" ? readmeText(v.readme).slice(0, MAX_README) : "";
  return { banner: banner && validBanner(banner) ? banner : null, accent: isAccent(v.accent) ? v.accent : "phosphor", status: status || null, readme: readme || null };
}

/** Only what differs from EMPTY_LOOK, as stored (null when nothing is set). */
export function storeLook(l: Look): string | null {
  const o: Record<string, string> = {};
  if (l.banner) o.banner = encodeBanner(l.banner);
  if (l.accent !== "phosphor") o.accent = l.accent;
  if (l.status) o.status = l.status;
  if (l.readme) o.readme = l.readme;
  return Object.keys(o).length ? JSON.stringify(o) : null;
}

/**
 * PATCH /api/profile { look: { banner?, accent?, status?, readme? } }: the merged look to store, or why it's refused.
 * A key set to null clears it. Under-18s get an error: their profile can't be public, so nobody would see it.
 */
export function lookEdit(body: unknown, current: string | null, minor: boolean): { look: string | null } | { error: string } {
  if (minor) return { error: "A profile banner, status and README are for public profiles, which aren't available under 18." };
  const b = body as Record<string, unknown> | null;
  if (!b || typeof b !== "object" || Array.isArray(b)) return { error: "Send the look as an object." };
  const next = parseLook(current);
  if ("banner" in b) {
    if (b.banner === null) next.banner = null;
    else {
      const d = decodeBanner(b.banner);
      if (!d || !validBanner(d)) return { error: "That banner isn't valid." };
      next.banner = d;
    }
  }
  if ("accent" in b) {
    if (b.accent !== null && !isAccent(b.accent)) return { error: `The accent must be one of ${Object.keys(ACCENTS).join(", ")}.` };
    next.accent = isAccent(b.accent) ? b.accent : "phosphor";
  }
  if ("status" in b) {
    if (b.status !== null && typeof b.status !== "string") return { error: "The status must be text." };
    const s = typeof b.status === "string" ? oneLine(b.status) : "";
    if (s.length > MAX_STATUS) return { error: `Keep the status under ${MAX_STATUS} characters.` };
    next.status = s || null;
  }
  if ("readme" in b) {
    if (b.readme !== null && typeof b.readme !== "string") return { error: "The README must be text." };
    const r = typeof b.readme === "string" ? readmeText(b.readme) : "";
    if (r.length > MAX_README) return { error: `Keep the README under ${MAX_README.toLocaleString("en-US")} characters.` };
    next.readme = r || null;
  }
  return { look: storeLook(next) };
}

/** A banner to start from: a few circuit-board motifs (the editor's gallery). */
export function starterBanner(kind: (typeof STARTER_BANNERS)[number], palette = PRESETS[0]): Banner {
  const cells = new Array(BANNER_CELLS).fill(0);
  const set = (x: number, y: number, v: number) => { if (x >= 0 && y >= 0 && x < BANNER_W && y < BANNER_H) cells[y * BANNER_W + x] = v; };
  if (kind === "traces") {
    for (const y of [2, 5, 9]) for (let x = 0; x < BANNER_W; x++) set(x, y, 3);
    for (const x of [6, 17, 29, 41]) { for (let y = 2; y <= 9; y++) set(x, y, 3); set(x, 2, 1); set(x, 9, 1); }
    for (const [x, y] of [[11, 5], [23, 2], [35, 9], [44, 5]]) { set(x, y, 2); set(x + 1, y, 2); }
  } else if (kind === "wave") {
    let hi = true;
    for (let x = 0; x < BANNER_W; x++) {
      if (x % 6 === 0) { hi = !hi; for (let y = 3; y <= 8; y++) set(x, y, 1); }
      set(x, hi ? 3 : 8, 1);
      if (x % 12 === 0) set(x, 10, 2);
    }
  } else if (kind === "chips") {
    for (const x0 of [3, 19, 35]) {
      for (let y = 3; y <= 8; y++) for (let x = x0; x < x0 + 10; x++) set(x, y, 3);
      for (let x = x0 + 1; x < x0 + 10; x += 2) { set(x, 2, 2); set(x, 9, 2); }
      set(x0 + 1, 4, 1);
    }
  } else if (kind === "gates") {
    for (const x0 of [4, 20, 36]) {
      for (let y = 3; y <= 8; y++) for (let x = x0; x < x0 + 5; x++) set(x, y, 1);
      for (let y = 4; y <= 7; y++) set(x0 + 5, y, 1);
      set(x0 + 6, 5, 1); set(x0 + 6, 6, 1);
      for (let x = x0 - 3; x < x0; x++) { set(x, 4, 3); set(x, 7, 3); }
      for (let x = x0 + 7; x < x0 + 12; x++) set(x, 5, 2);
    }
  } else if (kind === "stars") {
    let s = 7;
    for (let i = 0; i < 40; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; set(s % BANNER_W, (s >> 8) % BANNER_H, 1 + (s >> 16) % 3); }
  }
  return { palette: [...palette] as Banner["palette"], cells };
}
export const STARTER_BANNERS = ["traces", "wave", "chips", "gates", "stars", "blank"] as const;
