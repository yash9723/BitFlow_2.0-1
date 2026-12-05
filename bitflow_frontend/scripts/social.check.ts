/**
 * scripts/social.check.ts — self-check for lib/social.ts (npx tsx scripts/social.check.ts).
 */
import assert from "node:assert/strict";
import { activityText, isStarKind, namedActor, notifyText, parseCursor, plural } from "../lib/social";

assert.ok(isStarKind("repo") && isStarKind("ip") && !isStarKind("user") && !isStarKind(null));
assert.equal(activityText("repo", "arjun/alu"), "published the repo arjun/alu");
assert.equal(activityText("solve", "Async FIFO"), "solved Async FIFO");
assert.equal(notifyText("star", "arjun", "tiny-alu"), "arjun starred tiny-alu");
assert.equal(notifyText("follow", null, null), "Someone followed you", "an under-18 isn't named");
assert.equal(notifyText("comment", "riya", null), "riya commented on your repo");

const now = new Date().getFullYear();
const adult = { id: "u1", birthYear: 1990, birthMonth: 1, guardianStatus: "none" };
assert.equal(namedActor(adult), "u1");
assert.equal(namedActor({ ...adult, birthYear: now - 14, guardianStatus: "granted" }), null);

assert.equal(parseCursor(null), null);
assert.equal(parseCursor("garbage"), null);
assert.equal(parseCursor("2026-12-05T10:00:00.000Z")?.toISOString(), "2026-12-05T10:00:00.000Z");
assert.equal(plural(1, "follower"), "1 follower");
assert.equal(plural(3, "star"), "3 stars");
console.log("social.check: ok");
