/** scripts/newcomers.check.ts — counting where newcomers stop (lib/newcomers.ts), on people made up for it. Run: npx tsx scripts/newcomers.check.ts */
import assert from "node:assert/strict";
import { countSteps, type Did } from "@/lib/newcomers";

const at = (d: number, h = 12) => new Date(Date.UTC(2026, 11, d, h)), joined = ["none", "ran", "wrong", "solved", "late"].map((id) => ({ id, createdAt: at(1, 23) }));
const did: Did[] = [
  { userId: "ran", at: at(1, 23), kind: "try" }, { userId: "ran", at: at(1, 23), kind: "try" },
  { userId: "wrong", at: at(1, 23), kind: "submit" }, { userId: "wrong", at: at(4), kind: "submit" },
  { userId: "solved", at: at(1, 23), kind: "submit" }, { userId: "solved", at: at(1, 23), kind: "solve" },
  { userId: "late", at: at(2, 0), kind: "try" },      // an hour later, but another day
  { userId: "somebody else", at: at(5), kind: "solve" },
];
const n = Object.fromEntries(countSteps(joined, did).map((s) => [s.id, s.people]));
assert.deepEqual(n, { joined: 5, tried: 4, submitted: 2, solved: 1, returned: 2 });
assert.deepEqual(countSteps([], did).map((s) => s.people), [0, 0, 0, 0, 0]);
assert.ok(!/none|wrong|late/.test(JSON.stringify(countSteps(joined, did))), "no ids come out");
console.log("newcomers: five steps counted, nobody named");
