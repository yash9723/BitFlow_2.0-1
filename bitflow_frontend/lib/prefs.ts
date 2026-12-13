/**
 * lib/prefs.ts — editor, Sandbox, site theme and dashboard layout preferences (User.prefs, JSON). Pure: the defaults, the allowed values and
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
/**
 * Named themes (app/globals.css [data-skin] blocks). tone: which base palette and art rules they build on (data-theme
 * on <html>); accent: true when the theme brings its own accent, so the accent picker doesn't apply.
 */
export const SITE_SKINS = {
  paper: { tone: "light", accent: false },
  datasheet: { tone: "light", accent: true },
  blueprint: { tone: "dark", accent: true },
  crt: { tone: "dark", accent: true },
  midnight: { tone: "dark", accent: true },
  nord: { tone: "dark", accent: true },
  contrast: { tone: "dark", accent: true },
} as const;
export type SiteSkin = keyof typeof SITE_SKINS;
/** The whole site's look. "system" follows the device's light or dark setting; the rest of the list are SITE_SKINS. */
export const SITE_THEMES = ["dark", "light", "system", ...(Object.keys(SITE_SKINS) as SiteSkin[])] as const;

/** What goes on <html>: data-theme (light or dark) and data-skin (a named theme, or none). */
export function resolveTheme(theme: string, prefersLight: boolean): { tone: "light" | "dark"; skin: SiteSkin | null } {
  if (theme in SITE_SKINS) return { tone: SITE_SKINS[theme as SiteSkin].tone, skin: theme as SiteSkin };
  return { tone: theme === "light" || (theme === "system" && prefersLight) ? "light" : "dark", skin: null };
}
export const SITE_ACCENTS = ["phosphor", "amber", "cyan", "magenta"] as const;
/** The dashboard's sections, in their default order. "steps" (a new account's first steps) can only be hidden. */
export const DASH_SECTIONS = ["today", "week", "workspaces", "studio", "activity", "following", "invite", "steps"] as const;
export type DashSection = (typeof DASH_SECTIONS)[number];
const DEFAULT_DASH = DASH_SECTIONS.join(",");

/**
 * The dashboard layout is a string ("today,-studio,workspaces,…": the order, "-" for hidden) so it compares with
 * === like every other pref. Unknown ids and repeats are dropped and sections added later are appended, shown.
 */
export function normalizeDash(v: unknown): string {
  const seen = new Set<string>(), out: string[] = [];
  for (const t of typeof v === "string" ? v.split(",") : []) {
    const id = t.trim().replace(/^-/, "");
    if (!(DASH_SECTIONS as readonly string[]).includes(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(t.trim().startsWith("-") ? `-${id}` : id);
  }
  for (const id of DASH_SECTIONS) if (!seen.has(id)) out.push(id);
  return out.join(",");
}
/** The layout as a list: every section once, in order, and whether it is hidden. */
export const dashLayout = (dash: string) => normalizeDash(dash).split(",").map((t) => ({ id: t.replace(/^-/, "") as DashSection, hidden: t.startsWith("-") }));
export const dashString = (layout: { id: DashSection; hidden: boolean }[]) => normalizeDash(layout.map((s) => (s.hidden ? `-${s.id}` : s.id)).join(","));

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
  siteTheme: (typeof SITE_THEMES)[number];
  siteAccent: (typeof SITE_ACCENTS)[number];
  /** The dashboard's section order and hidden sections (normalizeDash). */
  dash: string;
}

/** Today's look: what everyone had before preferences existed. */
export const DEFAULT_PREFS: Prefs = {
  theme: "phosphor-dark", fontSize: 13, font: "jetbrains", ligatures: true, tabSize: 4, wordWrap: false,
  minimap: false, lineNumbers: "on", cursor: "line", waveColor: "phosphor", aiOpen: false,
  siteTheme: "dark", siteAccent: "phosphor", dash: DEFAULT_DASH,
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
    siteTheme: oneOf(SITE_THEMES, o.siteTheme, d.siteTheme),
    siteAccent: oneOf(SITE_ACCENTS, o.siteAccent, d.siteAccent),
    dash: normalizeDash(o.dash),
  };
}

/** Only the fields that differ from the defaults: what gets stored. */
export function diffPrefs(p: Prefs): Partial<Prefs> {
  return Object.fromEntries(Object.entries(p).filter(([k, v]) => DEFAULT_PREFS[k as keyof Prefs] !== v)) as Partial<Prefs>;
}
