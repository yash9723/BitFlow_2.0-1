import assert from "node:assert/strict";
import { BANNER_CELLS, EMPTY_LOOK, MAX_README, MAX_STATUS, decodeBanner, encodeBanner, lookEdit, parseLook, starterBanner, STARTER_BANNERS } from "../lib/look";
import { decodeAvatar, defaultAvatar, encodeAvatar, stillAvatar, validAvatar } from "../lib/avatar";

// Banners round-trip; junk is dropped on read and refused on write.
for (const k of STARTER_BANNERS) {
  const b = starterBanner(k);
  assert.equal(b.cells.length, BANNER_CELLS);
  assert.deepEqual(decodeBanner(encodeBanner(b)), b, `banner ${k} round-trips`);
}
assert.deepEqual(parseLook(null), EMPTY_LOOK);
assert.deepEqual(parseLook("not json"), EMPTY_LOOK);
assert.deepEqual(parseLook(JSON.stringify({ banner: "b1.zz", accent: "neon", status: 5 })), EMPTY_LOOK, "invalid parts dropped");

const ok = (r: ReturnType<typeof lookEdit>) => { assert.ok("look" in r, JSON.stringify(r)); return parseLook((r as { look: string | null }).look); };
const err = (r: ReturnType<typeof lookEdit>) => assert.ok("error" in r, JSON.stringify(r));

const banner = encodeBanner(starterBanner("chips"));
let l = ok(lookEdit({ banner, accent: "amber", status: "  building   a\nRISC-V core ", readme: "## Hi\r\nI build FIFOs." }, null, false));
assert.equal(l.accent, "amber");
assert.equal(l.status, "building a RISC-V core", "one line, spaces collapsed");
assert.equal(l.readme, "## Hi\nI build FIFOs.");
assert.equal(encodeBanner(l.banner!), banner);
// Merging: changing one key keeps the others; null clears.
const stored = JSON.stringify({ banner, accent: "amber", status: "x" });
l = ok(lookEdit({ status: null }, stored, false));
assert.equal(l.status, null);
assert.equal(l.accent, "amber");
assert.equal(lookEdit({ banner: null, accent: null, status: null, readme: null }, stored, false).hasOwnProperty("look") && (lookEdit({ banner: null, accent: null, status: null, readme: null }, stored, false) as { look: null }).look, null, "all cleared -> null");

// Refused
err(lookEdit({ status: "x" }, null, true));                                   // under 18
err(lookEdit({ accent: "red" }, null, false));
err(lookEdit({ accent: "constructor" }, null, false));                        // not an own key of ACCENTS
err(lookEdit({ banner: "b1." + "0".repeat(24) + "." + "A".repeat(191) }, null, false));
err(lookEdit({ status: "x".repeat(MAX_STATUS + 1) }, null, false));
err(lookEdit({ readme: "x".repeat(MAX_README + 1) }, null, false));
err(lookEdit({ readme: { toString: () => "x" } }, null, false));
err(lookEdit("not an object", null, false));
err(lookEdit([], null, false));

// Hostile README text is stored as text (the renderer makes React elements, never HTML) and control characters go.
const nul = String.fromCharCode(0), bell = String.fromCharCode(7);
l = ok(lookEdit({ readme: `<script>alert(1)</script>${nul}${bell}\n[x](javascript:alert(1))\n[y](https://ok.example/"onmouseover=")` }, null, false));
assert.ok(!l.readme!.includes(nul) && !l.readme!.includes(bell), "control characters removed");
assert.ok(l.readme!.includes("<script>"), "kept as plain text; the renderer escapes it");
l = ok(lookEdit({ status: `a${String.fromCharCode(0x2028)}b${nul}c` }, null, false));
assert.equal(l.status, "a b c", "line separators and NULs become spaces");

// Two-frame avatars: round-trip, validation, and a still copy for lists and emails.
const a = defaultAvatar("someone");
const a2 = { ...a, frame2: defaultAvatar("someone else").cells };
const enc = encodeAvatar(a2);
assert.match(enc, /^a2\.[0-9a-f]{24}\.[A-Za-z0-9_-]{48}\.[A-Za-z0-9_-]{48}$/);
assert.deepEqual(decodeAvatar(enc), a2);
assert.ok(validAvatar(a2));
assert.match(encodeAvatar(stillAvatar(a2)), /^a1\./, "the still copy is a single frame");
assert.match(encodeAvatar(a), /^a1\./, "one frame stays a1");
assert.equal(decodeAvatar("a2." + "0".repeat(24) + "." + "A".repeat(48)), null, "a2 needs both frames");
console.log("look.check: ok");

// README links (components/ArenaProblemStatement.tsx renderMarkdown): only absolute https URLs become links.
import("../components/ArenaProblemStatement").then(({ httpsUrl }) => {
  assert.equal(httpsUrl("https://example.com/a?b=1"), "https://example.com/a?b=1");
  for (const bad of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", "data:text/html,x", "http://example.com", "/relative", "//evil.example", "vbscript:x"])
    assert.equal(httpsUrl(bad), null, bad);
  console.log("look.check links: ok");
});

// A profile accent's light-theme text colour reads at 4.5:1 on every light site theme's page colours (app/globals.css).
{
  const { readFileSync } = require("node:fs") as typeof import("node:fs");
  const { ACCENTS_ON_LIGHT } = require("../lib/look") as typeof import("../lib/look");
  const css = readFileSync("app/globals.css", "utf8");
  const lum = (c: number[]) => { const f = (x: number) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const sel of ['[data-theme="light"]', '[data-skin="paper"]', '[data-skin="datasheet"]']) {
    const i = css.indexOf(`  ${sel} {`);
    assert.ok(i >= 0, sel);
    const body = css.slice(i, css.indexOf("}", i));
    for (const bg of ["void", "pit", "shaft", "surface"]) {
      const m = new RegExp(String.raw`--bf-${bg}:\s*(\d+) (\d+) (\d+);`).exec(body);
      assert.ok(m, `${sel} ${bg}`);
      for (const [a, hex] of Object.entries(ACCENTS_ON_LIGHT)) {
        const c = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
        const r = ratio(c, m!.slice(1).map(Number));
        assert.ok(r >= 4.5, `${a} on ${sel} ${bg}: ${r.toFixed(2)}`);
      }
    }
  }
  console.log("look.check light accents: ok");
}
