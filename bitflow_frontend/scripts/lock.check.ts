/**
 * scripts/lock.check.ts — self-check for lib/lock.ts, locked mode (npx tsx scripts/lock.check.ts).
 */
import assert from "node:assert/strict";
import {
  LEASE_MS, STRIKES_TO_END, STRIKE_DEBOUNCE_MS, addStrike, claimIsSecondTab, isStrikeKind, isTabId, leaseHeld, leaseLive,
  newTabId, parseStrikes, type Strike,
} from "../lib/lock";

const t0 = new Date("2026-12-05T10:00:00.000Z");
const at = (ms: number) => new Date(t0.getTime() + ms);

// The lease: only the holder, only while its heartbeat is recent.
const row = { lockTab: "a".repeat(24), lockBeatAt: t0 };
assert.ok(leaseLive(row, "a".repeat(24), at(LEASE_MS)));
assert.ok(!leaseLive(row, "a".repeat(24), at(LEASE_MS + 1)), "a lapsed lease takes no Submits");
assert.ok(!leaseLive(row, "b".repeat(24), at(1)), "another tab's cookie takes no Submits");
assert.ok(!leaseLive(row, undefined, at(1)), "no cookie, no Submits");
assert.ok(!leaseLive({ lockTab: null, lockBeatAt: null }, "a".repeat(24), t0));

// A second tab claiming while the first is live is a strike; after the first goes quiet (or released) it isn't.
assert.ok(claimIsSecondTab(row, "b".repeat(24), at(5_000)));
assert.ok(!claimIsSecondTab(row, "a".repeat(24), at(5_000)), "the holder reclaiming isn't a second tab");
assert.ok(!claimIsSecondTab(row, "b".repeat(24), at(LEASE_MS + 1)), "a closed tab's lapsed lease isn't a second tab");
assert.ok(!claimIsSecondTab({ lockTab: null, lockBeatAt: null }, "b".repeat(24), t0), "a released lease isn't either");
assert.ok(leaseHeld(row, at(1)) && !leaseHeld(row, at(LEASE_MS + 1)));

// Strikes: one per break (events within the debounce are the same break), the third ends it.
let log: Strike[] = [];
const s1 = addStrike(log, "left", t0);
assert.ok(s1.counted && s1.strikes === 1 && !s1.ended);
log = s1.counted ? s1.log : log;
assert.deepEqual(addStrike(log, "fullscreen", at(STRIKE_DEBOUNCE_MS - 1)), { counted: false }, "blur + fullscreen exit of one Alt-Tab: one strike");
const s2 = addStrike(log, "fullscreen", at(STRIKE_DEBOUNCE_MS));
assert.ok(s2.counted && s2.strikes === 2 && !s2.ended);
log = s2.counted ? s2.log : log;
const s3 = addStrike(log, "second-tab", at(60_000));
assert.ok(s3.counted && s3.strikes === STRIKES_TO_END && s3.ended, "the third strike ends the attempt");
assert.deepEqual(s3.counted && s3.log.map((s) => s.kind), ["left", "fullscreen", "second-tab"]);

// Stored logs: bad entries dropped, bad JSON is no strikes.
assert.deepEqual(parseStrikes(JSON.stringify([{ at: t0.toISOString(), kind: "left" }, { at: 1, kind: "left" }, { at: "x", kind: "nope" }])), [{ at: t0.toISOString(), kind: "left" }]);
assert.deepEqual(parseStrikes("not json"), []);
assert.deepEqual(parseStrikes(null), []);
assert.ok(isStrikeKind("fullscreen") && !isStrikeKind("devtools"));

// Tab ids: fresh, and the route only accepts that shape.
const a = newTabId(), b = newTabId();
assert.ok(isTabId(a) && isTabId(b) && a !== b);
assert.ok(!isTabId("x") && !isTabId(42) && !isTabId(`${a}0`));

console.log("lock.check: ok");
