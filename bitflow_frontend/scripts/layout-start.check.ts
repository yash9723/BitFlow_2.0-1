/** scripts/layout-start.check.ts — who may start a chip layout (lib/layout-start.ts): the site's month, a learner's day, and that every route goes through it. */
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { askAgain } from "../lib/layout-poll";
import { DAILY_LAYOUTS, MONTHLY_LAYOUTS, overLimit } from "../lib/layout-start";

const at = new Date("2026-12-31T23:59:00Z");
assert.equal(overLimit(0, 0, at), null); assert.equal(overLimit(MONTHLY_LAYOUTS - 1, DAILY_LAYOUTS - 1, at), null);
assert.match(overLimit(MONTHLY_LAYOUTS, 0, at)!, /150 chip layouts are used up\. There are new ones on 1 January\./);
assert.match(overLimit(MONTHLY_LAYOUTS, 0, new Date("2026-02-28T12:00:00Z"))!, /1 March/);
assert.match(overLimit(3, DAILY_LAYOUTS, at)!, /10 layouts in a day/);

// A start anywhere else wouldn't be counted.
const files = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(n) ? [p] : []; });
const root = join(__dirname, ".."), starts = ["app", "lib", "components"].flatMap((d) => files(join(root, d))).filter((p) => /layoutFetch\(\s*["'`]\/jobs["'`]/.test(readFileSync(p, "utf8")));
assert.deepEqual(starts.map((p) => p.replace(/\\/g, "/").split("/").pop()), ["layout-start.ts"], "one place starts layouts");
// Asking again: at once and without a timer after a held answer (a hidden tab's timers barely run), later after a quick one.
let asked = 0; const ask = () => { asked++; };
assert.equal(askAgain(performance.now() - 5000, ask), undefined); assert.equal(asked, 1);
const later = askAgain(performance.now(), ask); assert.ok(later); assert.equal(asked, 1); clearTimeout(later);
console.log(`layout-start: ${MONTHLY_LAYOUTS} a month, ${DAILY_LAYOUTS} a day each, and one place that starts them`);
