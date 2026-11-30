/**
 * scripts/timeline.check.ts — self-check for lib/timeline.ts (npx tsx scripts/timeline.check.ts).
 */
import assert from "node:assert/strict";
import { appendBatch, cleanEvents, eventsOf, MAX_EVENTS_PER_PROBLEM, parseTimeline, pushEvent, replayFrames, summarize, type Timeline, type TimelineEvent } from "../lib/timeline";

// Typing folds into one edit; a gap, a jump, a deletion or another file starts a new one.
const buf: TimelineEvent[] = [];
pushEvent(buf, { t: 1000, k: "o", f: "d", x: "module m;\nendmodule\n" });
pushEvent(buf, { t: 1100, k: "e", f: "d", o: 10, l: 0, x: "a" });
pushEvent(buf, { t: 1200, k: "e", f: "d", o: 11, l: 0, x: "s" });
pushEvent(buf, { t: 1300, k: "e", f: "d", o: 12, l: 0, x: "s" });
assert.equal(buf.length, 2);
assert.deepEqual(buf[1], { t: 1300, k: "e", f: "d", o: 10, l: 0, x: "ass" });
pushEvent(buf, { t: 9000, k: "e", f: "d", o: 13, l: 0, x: "i" });           // after a pause
pushEvent(buf, { t: 9100, k: "e", f: "d", o: 13, l: 1, x: "" });            // a backspace
pushEvent(buf, { t: 9200, k: "e", f: "t", o: 0, l: 0, x: "x" });            // the other file
assert.equal(buf.length, 5);

// Replay: snapshot, then edits in order.
const frames = replayFrames(buf, "d");
assert.equal(frames[0].text, "module m;\nendmodule\n");
assert.equal(frames[1].text, "module m;\nassendmodule\n");
assert.equal(frames[2].text, "module m;\nassiendmodule\n");
assert.equal(frames[3].text, "module m;\nassendmodule\n");
assert.equal(frames.length, 4);
// Edits before any snapshot can't be replayed and are skipped; offsets past the end are clamped.
assert.deepEqual(replayFrames([{ t: 1, k: "e", f: "d", o: 0, l: 0, x: "x" }], "d"), []);
assert.equal(replayFrames([{ t: 1, k: "o", f: "d", x: "ab" }, { t: 2, k: "e", f: "d", o: 99, l: 5, x: "c" }], "d")[1].text, "abc");

// Cleaning: keeps well-formed events, drops the rest, rejects non-lists.
assert.equal(cleanEvents("nope"), null);
assert.equal(cleanEvents({ events: [] }), null);
const cleaned = cleanEvents([
  { t: 1, k: "o", f: "d", x: "a" }, { t: 2, k: "e", f: "d", o: 0, l: 0, x: "b" }, { t: 3, k: "p", f: "t", n: 40 },
  { t: 4, k: "b" }, { t: 5, k: "v", extra: "ignored" },
  { t: -1, k: "b" }, { k: "b" }, { t: 6, k: "e", f: "x", o: 0, l: 0, x: "" }, { t: 7, k: "e", f: "d", o: 0, l: 0, x: 5 },
  { t: 8, k: "zap" }, null, "str", { t: 9, k: "o", f: "d", x: "y".repeat(70_000) },
]);
assert.deepEqual(cleaned, [
  { t: 1, k: "o", f: "d", x: "a" }, { t: 2, k: "e", f: "d", o: 0, l: 0, x: "b" }, { t: 3, k: "p", f: "t", n: 40 },
  { t: 4, k: "b" }, { t: 5, k: "v" },
]);

// Storage caps: events per problem, and the whole timeline's size.
const tl: Timeline = {};
assert.ok(appendBatch(tl, "p1", { at: 10, events: cleaned! }));
assert.ok(!appendBatch(tl, "p1", { at: 11, events: Array.from({ length: MAX_EVENTS_PER_PROBLEM }, (_, i) => ({ t: i, k: "b" as const })) }));
assert.equal(tl.p1.length, 1);
const big = Array.from({ length: 40 }, (_, i) => ({ t: i, k: "o" as const, f: "d" as const, x: "z".repeat(60_000) }));
assert.ok(!appendBatch(tl, "p2", { at: 12, events: big }));
assert.equal(tl.p2, undefined);
// Batches that arrive out of order still read back in time order.
appendBatch(tl, "p3", { at: 20, events: [{ t: 50, k: "b" }] });
appendBatch(tl, "p3", { at: 21, events: [{ t: 40, k: "v" }] });
assert.deepEqual(eventsOf(tl, "p3").map((e) => e.t), [40, 50]);
assert.deepEqual(eventsOf(tl, "none"), []);
assert.deepEqual(parseTimeline(JSON.stringify(tl)), tl);
assert.deepEqual(parseTimeline("not json"), {});
assert.deepEqual(parseTimeline("[1]"), {});
assert.deepEqual(parseTimeline(null), {});

// Signals: numbers always, sentences only past the thresholds.
const quiet = summarize([{ t: 0, k: "o", f: "d", x: "" }, { t: 1, k: "e", f: "d", o: 0, l: 0, x: "abc" }], 10);
assert.equal(quiet.edits, 1);
assert.deepEqual(quiet.signals, []);
const pasted = summarize([
  { t: 0, k: "o", f: "d", x: "" }, { t: 5, k: "p", f: "d", n: 300 }, { t: 5, k: "e", f: "d", o: 0, l: 0, x: "q".repeat(300) },
  { t: 6, k: "e", f: "d", o: 300, l: 0, x: "w".repeat(20) },
  { t: 10_000, k: "b" }, { t: 200_000, k: "v" }, { t: 300_000, k: "b" },
], 360_000);
assert.equal(pasted.largestPaste, 300);
assert.equal(pasted.away, 2);
assert.equal(pasted.awayMs, 190_000 + 60_000);   // the second absence is closed by `until`
assert.equal(pasted.longestAwayMs, 190_000);
assert.deepEqual(pasted.signals, [
  "Pasted 300 characters at once.", "About 94% of the inserted text was pasted.", "Away from the page 2 times, 4 min in all.",
]);
assert.deepEqual(summarize([], 0, true).signals, ["Submitted, but no editor timeline was received."]);
assert.deepEqual(summarize([], 0, false).signals, []);

console.log("timeline: all checks passed");
