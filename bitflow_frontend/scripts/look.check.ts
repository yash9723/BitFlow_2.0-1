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
