import assert from "node:assert/strict";
import { DEFAULT_PREFS, diffPrefs, parsePrefs } from "../lib/prefs";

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
console.log("prefs.check: ok");
