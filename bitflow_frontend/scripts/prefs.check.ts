import assert from "node:assert/strict";
import { DASH_SECTIONS, DEFAULT_PREFS, dashLayout, dashString, diffPrefs, normalizeDash, parsePrefs, resolveTheme } from "../lib/prefs";

assert.deepEqual(parsePrefs(null), DEFAULT_PREFS);
assert.deepEqual(parsePrefs("not json"), DEFAULT_PREFS);
assert.deepEqual(parsePrefs([1, 2]), DEFAULT_PREFS);
const p = parsePrefs(JSON.stringify({ theme: "light", fontSize: 99, tabSize: 3, minimap: "yes", cursor: "block", extra: 1 }));
assert.equal(p.theme, "light");
assert.equal(p.fontSize, 20, "clamped");
assert.equal(p.tabSize, 4, "invalid -> default");
assert.equal(p.minimap, false, "non-boolean -> default");
assert.equal(p.cursor, "block");
assert.ok(!("extra" in p), "unknown keys dropped");
assert.equal(parsePrefs({ fontSize: 12.5 }).fontSize, 13, "non-integer -> default");
assert.deepEqual(diffPrefs(DEFAULT_PREFS), {});
assert.deepEqual(diffPrefs({ ...DEFAULT_PREFS, theme: "light" }), { theme: "light" });
assert.deepEqual(parsePrefs(diffPrefs(p)), p, "diff round-trips");
// Site theme and accent: allow-listed, dark + phosphor by default (nobody's look changes on deploy).
assert.equal(DEFAULT_PREFS.siteTheme, "dark");
assert.equal(parsePrefs({ siteTheme: "light", siteAccent: "cyan" }).siteAccent, "cyan");
assert.equal(parsePrefs({ siteTheme: "neon" }).siteTheme, "dark");
assert.equal(parsePrefs({ siteTheme: "blueprint" }).siteTheme, "blueprint");
assert.deepEqual(resolveTheme("blueprint", true), { tone: "dark", skin: "blueprint" });
assert.deepEqual(resolveTheme("paper", false), { tone: "light", skin: "paper" });
assert.deepEqual(resolveTheme("system", true), { tone: "light", skin: null });
assert.deepEqual(resolveTheme("dark", true), { tone: "dark", skin: null });
assert.equal(parsePrefs({ siteAccent: "red" }).siteAccent, "phosphor");
// Dashboard layout: a string, so diffPrefs sees an unchanged layout as unchanged.
assert.equal(normalizeDash(undefined), DASH_SECTIONS.join(","));
assert.deepEqual(diffPrefs(parsePrefs({ dash: DASH_SECTIONS.join(",") })), {});
assert.equal(normalizeDash("invite,-studio,bogus,invite,-today"), "invite,-studio,-today,workspaces,activity,following,steps", "unknown and repeated ids dropped, missing ones appended");
assert.equal(normalizeDash(42), DASH_SECTIONS.join(","));
const lay = dashLayout("following,-steps");
assert.equal(lay.length, DASH_SECTIONS.length);
assert.deepEqual(lay[0], { id: "following", hidden: false });
assert.ok(lay.find((s) => s.id === "steps")!.hidden);
assert.equal(dashString(lay), normalizeDash("following,-steps"), "layout round-trips");
assert.deepEqual(diffPrefs(parsePrefs({ dash: "following,-steps" })), { dash: normalizeDash("following,-steps") });
console.log("prefs.check: ok");
