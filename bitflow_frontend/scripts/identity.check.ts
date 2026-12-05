/**
 * scripts/identity.check.ts — self-check for lib/avatar.ts and lib/identity.ts (npx tsx scripts/identity.check.ts).
 */
import assert from "node:assert/strict";
import { CELLS, PRESETS, avatarFor, decodeAvatar, defaultAvatar, encodeAvatar, validAvatar } from "../lib/avatar";
import { cleanLink, linkLabel, profileEdit } from "../lib/identity";

// ── Avatars round-trip, and the default is stable and symmetric ──
const cells = Array.from({ length: CELLS }, (_, i) => (i * 7 + (i >> 3)) % 4);
const a = { palette: PRESETS[2], cells };
const s = encodeAvatar(a);
assert.match(s, /^a1\.[0-9a-f]{24}\.[A-Za-z0-9_-]{48}$/);
assert.deepEqual(decodeAvatar(s), a, "encode → decode is lossless");
assert.equal(decodeAvatar("a1.zz"), null);
assert.equal(decodeAvatar(s.replace("a1.", "a2.")), null);
assert.equal(decodeAvatar(42), null);
const d1 = defaultAvatar("arjun"), d2 = defaultAvatar("arjun"), d3 = defaultAvatar("riya");
assert.deepEqual(d1, d2, "same name, same avatar");
assert.notDeepEqual(d1.cells, d3.cells, "different names, different avatars");
assert.ok(validAvatar(d1));
for (let r = 0; r < 12; r++) for (let c = 0; c < 12; c++) assert.equal(d1.cells[r * 12 + c], d1.cells[r * 12 + 11 - c], "mirrored");
assert.ok(d1.cells.some((c) => c > 0), "draws something");

// ── Under-18s show the default for their pseudonym to others, their own drawing to themselves ──
const kid = { id: "0f1e2d3c-aaaa-bbbb-cccc-111122223333", username: "riya2010", avatar: s, birthYear: 2014, birthMonth: 1, guardianStatus: "granted", guardianAllowAi: false, consentVersion: null };
const adult = { id: "9a8b7c6d-aaaa-bbbb-cccc-444455556666", username: "arjun", avatar: s, birthYear: 2000, birthMonth: 1, guardianStatus: "none", guardianAllowAi: false, consentVersion: null };
assert.deepEqual(avatarFor(kid), defaultAvatar("Student 0f1e"));
assert.deepEqual(avatarFor(kid, kid.id), a, "you see your own drawing");
assert.deepEqual(avatarFor(adult), a);
assert.deepEqual(avatarFor({ ...adult, avatar: null }), defaultAvatar("arjun"));

// ── Links ──
assert.equal(cleanLink("https://github.com/arjun"), "https://github.com/arjun");
assert.equal(cleanLink("javascript:alert(1)"), null);
assert.equal(cleanLink("http://github.com"), null, "https only");
assert.equal(cleanLink("https://user:pw@evil.com"), null);
assert.equal(cleanLink("https://localhost"), null);
assert.equal(linkLabel("https://www.linkedin.com/in/arjun/"), "linkedin.com/in/arjun");

// ── Profile edits ──
const ok = (b: unknown, minor = false) => { const r = profileEdit(b, minor); assert.ok("data" in r, JSON.stringify(r)); return r.data; };
const bad = (b: unknown, minor = false) => assert.ok("error" in profileEdit(b, minor), JSON.stringify(b));
assert.deepEqual(ok({ bio: "  RTL  engineer\n" }), { bio: "RTL engineer" });
assert.deepEqual(ok({ bio: "" }), { bio: null });
bad({ bio: "x".repeat(161) });
assert.deepEqual(ok({ links: ["https://github.com/a", "", "https://github.com/a"] }), { links: JSON.stringify(["https://github.com/a"]) });
bad({ links: ["ftp://x.com"] });
bad({ links: Array(5).fill("https://a.com") });
assert.deepEqual(ok({ pinned: ["s:k3Fq9xZp", "ip:sync-fifo"] }), { pinned: JSON.stringify(["s:k3Fq9xZp", "ip:sync-fifo"]) });
bad({ pinned: ["x:1"] });
bad({ pinned: Array(7).fill("s:a") });
assert.deepEqual(ok({ avatar: s }, true), { avatar: s }, "minors may draw their avatar");
assert.deepEqual(ok({ avatar: null }), { avatar: null });
bad({ avatar: "a1.nope" });
bad({ bio: "hi" }, true);
bad({});

console.log("identity.check: ok");
