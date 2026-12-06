import assert from "node:assert/strict";
import { asOffset, asPeopleSort, asTab, cleanQuery, likePattern, listable } from "../lib/search";

const y = new Date().getUTCFullYear();
const adult = { id: "a", publicProfile: true, bannedAt: null, birthYear: y - 30, birthMonth: 1, guardianStatus: "none", guardianAllowAi: false, consentVersion: null };
const none = new Set<string>();

assert.equal(listable(adult, none), true, "a public adult is listed");
assert.equal(listable({ ...adult, birthYear: y - 15 }, none), false, "an under-18 is never listed");
assert.equal(listable({ ...adult, publicProfile: false }, none), false, "a private profile is never listed");
assert.equal(listable({ ...adult, bannedAt: new Date() }, none), false, "a banned account is never listed");
assert.equal(listable(adult, new Set(["a"])), false, "a profile hidden by reports is never listed");
assert.equal(listable({ ...adult, usernamePending: true }, none), false, "an account still picking a username is never listed");
assert.equal(listable({ ...adult, birthYear: null, birthMonth: null }, none), true, "no birth date yet: asked at the next visit, listed meanwhile like the profile");

assert.equal(cleanQuery("  RISC-V Core "), "risc-v core");
assert.equal(cleanQuery(42), "");
assert.equal(cleanQuery("x".repeat(100)).length, 60);
assert.equal(likePattern("50%_off\\"), "%50off%", "LIKE wildcards are plain text");
assert.equal(asOffset("30"), 30);
assert.equal(asOffset("-5"), 0);
assert.equal(asOffset("abc"), 0);
assert.equal(asOffset("1e9"), 0);
assert.equal(asTab("projects"), "projects");
assert.equal(asTab("admin"), "people");
assert.equal(asPeopleSort("xp"), "xp");
assert.equal(asPeopleSort("drop table"), "followers");
console.log("search.check: ok");
