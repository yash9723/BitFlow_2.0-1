/**
 * scripts/theme.check.ts — the site theme tokens in app/globals.css. Dark + phosphor must stay the original palette
 * (what tailwind.config.ts held as hex before the themes), and in every theme × accent the text colours must read at
 * 4.5:1 or more on every background they sit on, including light text on an accent button (text-void on bg-phosphor).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SITE_SKINS, type SiteSkin } from "../lib/prefs";

const css = readFileSync("app/globals.css", "utf8");
/** The custom properties declared in the block whose selector list is exactly `sel`. */
function block(sel: string): Record<string, string> {
  const i = css.indexOf(`  ${sel} {`);
  assert.ok(i >= 0, `no block for ${sel}`);
  const body = css.slice(css.indexOf("{", i) + 1, css.indexOf("}", i));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

const ORIGINAL: Record<string, string> = {
  void: "#07080a", pit: "#0d0e11", shaft: "#13141a", surface: "#1a1b22", rim: "#22232d", muted: "#2e3040",
  dim: "#80839d", ghost: "#9598ac", pale: "#b0b3cc", bright: "#e8eaf6",
  danger: "#ff4f4f", warn: "#ffb84d", info: "#4db8ff",
  phosphor: "#00e87a", "phosphor-dim": "#00b05c", "phosphor-glow": "#00ff88", "phosphor-faint": "#003d22",
};
const hexToRgb = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
const triple = (s: string) => s.split(/\s+/).map(Number);

const accents = {
  phosphor: block(':root, [data-accent="phosphor"]'), amber: block('[data-accent="amber"]'),
  cyan: block('[data-accent="cyan"]'), magenta: block('[data-accent="magenta"]'),
};
const themes = { dark: block(':root, [data-theme="dark"]'), light: block('[data-theme="light"]') };

/** Every --bf-* colour of one theme × accent as [r, g, b]; a skin's block laid over its tone's. */
function palette(theme: keyof typeof themes, accent: keyof typeof accents, skin?: SiteSkin): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  for (const [k, raw] of Object.entries({ ...themes[theme], ...(skin ? block(`[data-skin="${skin}"]`) : {}) })) {
    if (!k.startsWith("bf-")) continue;
    const ref = /^var\(--([\w-]+)\)$/.exec(raw);
    const value = ref ? accents[accent][ref[1]] : raw;
    assert.ok(value, `${theme}/${accent}: ${k} resolves`);
    out[k.slice(3)] = triple(value);
  }
  return out;
}

// Dark + phosphor is exactly the original palette.
const dark = palette("dark", "phosphor");
assert.deepEqual(Object.keys(dark).sort(), Object.keys(ORIGINAL).sort(), "same token names as the original palette");
for (const [k, hex] of Object.entries(ORIGINAL)) assert.deepEqual(dark[k], hexToRgb(hex), `dark ${k} is ${hex}`);
// Both themes define the same tokens, and every accent the same eight values.
assert.deepEqual(Object.keys(themes.light).sort(), Object.keys(themes.dark).sort(), "light defines every dark token");
for (const a of Object.values(accents)) assert.deepEqual(Object.keys(a).sort(), Object.keys(accents.phosphor).sort());

const lum = ([r, g, b]: number[]) => {
  const c = (x: number) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b);
};
const ratio = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const TEXT = ["dim", "ghost", "pale", "bright", "phosphor", "danger", "warn", "info"];
const BG = ["void", "pit", "shaft", "surface"];
const fails: string[] = [];
const looks: { name: string; theme: keyof typeof themes; skin?: SiteSkin }[] = [
  { name: "dark", theme: "dark" }, { name: "light", theme: "light" },
  ...(Object.keys(SITE_SKINS) as SiteSkin[]).map((skin) => ({ name: skin, theme: SITE_SKINS[skin].tone, skin })),
];
for (const { name: theme, theme: tone, skin } of looks) {
  // A skin with its own accent defines all four accent shades; the rest must define none.
  const own = skin ? Object.keys(block(`[data-skin="${skin}"]`)).filter((k) => k.startsWith("bf-phosphor")).length : 0;
  assert.ok(own === 0 || own === 4, `${theme}: all four accent shades or none`);
  assert.equal(own === 4, skin ? SITE_SKINS[skin].accent : false, `${theme}: SITE_SKINS accent flag matches its block`);
  for (const accent of (own ? ["phosphor"] : Object.keys(accents)) as (keyof typeof accents)[]) {
    const p = palette(tone, accent, skin);
    for (const t of TEXT) for (const b of BG) {
      const r = ratio(p[t], p[b]);
      if (r < 4.5) fails.push(`${theme}/${accent}: ${t} on ${b} ${r.toFixed(2)}`);
    }
    // Buttons: page-colour text on the accent, and on its hover (glow) and pressed (dim) shades.
    for (const shade of ["phosphor", "phosphor-glow", "phosphor-dim"]) {
      const r = ratio(p.void, p[shade]);
      if (r < 4.5) fails.push(`${theme}/${accent}: void on ${shade} ${r.toFixed(2)}`);
    }
  }
}
assert.deepEqual(fails, [], `contrast below 4.5:1:\n${fails.join("\n")}`);
console.log("theme.check: ok");
