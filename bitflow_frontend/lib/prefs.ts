/**
 * lib/prefs.ts — editor and Sandbox preferences (User.prefs, JSON). Pure: the defaults, the allowed values and
 * parsePrefs, which keeps only valid fields and fills the rest from the defaults, so a stored blob from an older
 * version (or a tampered one) can never break the editor. Kept in localStorage too, for signed-out visitors and
 * a first paint without waiting for the server (hooks/usePrefs.ts). Self-check: scripts/prefs.check.ts.
 */

export const THEMES = ["phosphor-dark", "phosphor-amber", "light", "high-contrast"] as const;
export const FONTS = ["jetbrains", "fira", "system"] as const;
export const LINE_NUMBERS = ["on", "relative", "off"] as const;
export const CURSORS = ["line", "block", "underline"] as const;
export const TAB_SIZES = [2, 4, 8] as const;
export const WAVE_COLORS = ["phosphor", "amber", "cyan", "magenta"] as const;
export const FONT_SIZE = { min: 11, max: 20 } as const;

export interface Prefs {
  theme: (typeof THEMES)[number];
  fontSize: number;
  font: (typeof FONTS)[number];
  ligatures: boolean;
  tabSize: (typeof TAB_SIZES)[number];
  wordWrap: boolean;
  minimap: boolean;
  lineNumbers: (typeof LINE_NUMBERS)[number];
  cursor: (typeof CURSORS)[number];
  waveColor: (typeof WAVE_COLORS)[number];
  /** The Sandbox's AI panel starts open. */
  aiOpen: boolean;
}

/** Today's look: what everyone had before preferences existed. */
export const DEFAULT_PREFS: Prefs = {
  theme: "phosphor-dark", fontSize: 13, font: "jetbrains", ligatures: true, tabSize: 4, wordWrap: false,
  minimap: false, lineNumbers: "on", cursor: "line", waveColor: "phosphor", aiOpen: false,
};

export const WAVE_HEX: Record<Prefs["waveColor"], string> = { phosphor: "#00e87a", amber: "#ffb84d", cyan: "#4dd8ff", magenta: "#ff6bd6" };

const oneOf = <T,>(list: readonly T[], v: unknown, d: T): T => (list.includes(v as T) ? (v as T) : d);
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);

/** Any input (a parsed object, a JSON string, junk) to a complete, valid Prefs. */
export function parsePrefs(input: unknown): Prefs {
  let o: Record<string, unknown> = {};
  if (typeof input === "string") { try { input = JSON.parse(input); } catch { input = null; } }
  if (input && typeof input === "object" && !Array.isArray(input)) o = input as Record<string, unknown>;
  const d = DEFAULT_PREFS;
  const size = typeof o.fontSize === "number" && Number.isInteger(o.fontSize) ? Math.min(FONT_SIZE.max, Math.max(FONT_SIZE.min, o.fontSize)) : d.fontSize;
  return {
    theme: oneOf(THEMES, o.theme, d.theme),
    fontSize: size,
    font: oneOf(FONTS, o.font, d.font),
    ligatures: bool(o.ligatures, d.ligatures),
    tabSize: oneOf(TAB_SIZES, o.tabSize, d.tabSize),
    wordWrap: bool(o.wordWrap, d.wordWrap),
    minimap: bool(o.minimap, d.minimap),
    lineNumbers: oneOf(LINE_NUMBERS, o.lineNumbers, d.lineNumbers),
    cursor: oneOf(CURSORS, o.cursor, d.cursor),
    waveColor: oneOf(WAVE_COLORS, o.waveColor, d.waveColor),
    aiOpen: bool(o.aiOpen, d.aiOpen),
  };
}

/** Only the fields that differ from the defaults: what gets stored. */
export function diffPrefs(p: Prefs): Partial<Prefs> {
  return Object.fromEntries(Object.entries(p).filter(([k, v]) => DEFAULT_PREFS[k as keyof Prefs] !== v)) as Partial<Prefs>;
}
