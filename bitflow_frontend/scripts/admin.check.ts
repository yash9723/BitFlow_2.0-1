/** scripts/admin.check.ts — self-check for lib/admin-rules.ts (npx tsx scripts/admin.check.ts). */
import assert from "node:assert/strict";
import { mergeTimeline, parseKinds, type ActivityItem } from "../lib/admin-activity-merge";
import { PERMS, banActive, banEnds, banMessage, can, isStaff, problemEdit, reasonProblem, userActionProblem } from "../lib/admin-rules";

const errorOf = (body: unknown) => { const r = problemEdit(body); return "error" in r ? r.error : null; };
const editOf = (body: unknown) => { const r = problemEdit(body); assert.ok(!("error" in r), JSON.stringify(r)); return r as Exclude<typeof r, { error: string }>; };

// Text edits don't need the simulator; anything that decides passing does.
assert.equal(editOf({ title: "New" }).gradingChanged, false);
assert.equal(editOf({ statement: "x", tags: [" a ", "", "b"], xpReward: 10, archived: true }).gradingChanged, false);
assert.equal(editOf({ tags: [" a ", "", "b"] }).data.tags, '["a","b"]');
for (const body of [{ starterCode: "module m; endmodule" }, { publicTestbench: "" }, { hiddenTestbench: "tb" }, { hiddenTestbench: null }, { hiddenTestcases: [{ testbench: "tb" }] }]) {
  assert.equal(editOf(body).gradingChanged, true, JSON.stringify(body));
}
assert.equal(editOf({ hiddenTestbench: "" }).data.hiddenTestbench, null, "an empty hidden testbench means none");
assert.equal(editOf({ hiddenTestcases: '[{"testbench":"tb"}]' }).data.hiddenTestcases, '[{"testbench":"tb"}]', "the editor sends JSON text");

// Refused.
assert.ok(errorOf(null));
assert.ok(errorOf({}), "nothing to change");
assert.ok(errorOf({ unknownField: 1 }), "unknown fields don't count as a change");
assert.ok(errorOf({ title: "  " }));
assert.ok(errorOf({ title: "x".repeat(201) }));
assert.ok(errorOf({ statement: 5 }));
assert.ok(errorOf({ tags: "a,b" }));
assert.ok(errorOf({ xpReward: -1 }));
assert.ok(errorOf({ xpReward: 1.5 }));
assert.ok(errorOf({ xpReward: 5001 }));
assert.ok(errorOf({ archived: "yes" }));
assert.ok(errorOf({ starterCode: " " }));
assert.ok(errorOf({ hiddenTestcases: "not json" }));
assert.ok(errorOf({ hiddenTestcases: [{ id: "t1" }] }), "a test case needs a testbench");
assert.ok(errorOf({ hiddenTestcases: { testbench: "tb" } }), "must be a list");

// Accounts: never yourself, never the last admin.
const me = { id: "me", role: "ADMIN" };
const mod = { id: "mod", role: "MODERATOR" };
const student = { id: "s", role: "STUDENT", minor: false };
const admin = { id: "a", role: "ADMIN", minor: false };
const moderator = { id: "m", role: "MODERATOR", minor: false };
for (const action of ["promote", "demote", "ban", "unban", "delete", "reset-profile", "remove-photo", "xp"]) {
  assert.ok(userActionProblem(action, me, { ...admin, id: me.id }, 5), `${action} on yourself`);
}
assert.equal(userActionProblem("promote", me, student, 1), null);
assert.equal(userActionProblem("reset-profile", me, { ...student, minor: true }, 1), null, "any account's avatar can be reset");
assert.ok(userActionProblem("promote", me, { ...student, minor: true }, 1), "a minor can't be an admin");
assert.ok(userActionProblem("role", me, { ...student, minor: true }, 1, "MODERATOR"), "or a moderator");
assert.ok(userActionProblem("promote", me, admin, 2));
assert.ok(userActionProblem("demote", me, student, 2));
assert.equal(userActionProblem("demote", me, admin, 2), null);
assert.equal(userActionProblem("role", me, student, 1, "MODERATOR"), null);
assert.equal(userActionProblem("role", me, moderator, 1, "STUDENT"), null);
assert.ok(userActionProblem("role", me, student, 1, "OWNER"), "unknown role");
assert.ok(userActionProblem("role", me, admin, 1, "MODERATOR"), "moving the last admin down");
for (const action of ["demote", "ban", "delete"]) assert.ok(userActionProblem(action, me, admin, 1), `${action} on the last admin`);
assert.equal(userActionProblem("ban", me, student, 1), null);
assert.equal(userActionProblem("unban", me, student, 1), null);
assert.equal(userActionProblem("delete", me, student, 1), null);
assert.ok(userActionProblem("explode", me, student, 1));

// Moderators: reports, comments, takedowns, activity, messages and notes; never bans, roles, deletes, XP or the system.
for (const p of ["reports", "comments", "content.hide", "activity.read", "users.read", "users.message", "users.note"] as const) assert.ok(can("MODERATOR", p), p);
for (const p of ["users.ban", "users.role", "users.delete", "users.profile", "xp", "certificates", "content.edit", "notice", "export", "system"] as const) assert.ok(!can("MODERATOR", p), p);
for (const p of PERMS) { assert.ok(can("ADMIN", p)); assert.ok(!can("STUDENT", p)); assert.ok(!can(null, p)); }
assert.ok(isStaff("ADMIN") && isStaff("MODERATOR") && !isStaff("STUDENT") && !isStaff(undefined));
assert.equal(userActionProblem("message", mod, student, 1), null);
assert.equal(userActionProblem("note", mod, student, 1), null);
for (const action of ["ban", "promote", "role", "delete", "xp", "reset-profile"]) assert.ok(userActionProblem(action, mod, student, 1, "MODERATOR"), `a moderator can't ${action}`);
assert.ok(userActionProblem("ban", me, moderator, 2) === null, "an admin can suspend a moderator");
assert.equal(userActionProblem("message", mod, moderator, 1), null, "staff can message each other");

// Suspensions end; permanent bans don't; reasons are required.
const now = new Date("2026-12-13T10:00:00Z");
assert.equal(banEnds(null, now), null);
assert.equal(banEnds(7, now)!.toISOString(), "2026-12-20T10:00:00.000Z");
assert.ok(banActive({ bannedAt: now, bannedUntil: null }, now));
assert.ok(banActive({ bannedAt: now, bannedUntil: banEnds(1, now) }, now));
assert.ok(!banActive({ bannedAt: now, bannedUntil: now }, new Date(now.getTime() + 1)), "over");
assert.ok(!banActive({ bannedAt: null, bannedUntil: null }, now));
assert.equal(banMessage({ bannedUntil: banEnds(7, now), banReason: "Spam in comments" }), "This account is suspended until 2026-12-20: Spam in comments.");
assert.equal(banMessage({ bannedUntil: null, banReason: null }), "This account is suspended.");
assert.ok(reasonProblem("") && reasonProblem("  a ") && reasonProblem("x".repeat(301)) && reasonProblem(5));
assert.equal(reasonProblem("Spam"), null);

// The activity timeline: newest first across sources, capped, with a cursor only when more may exist.
const item = (kind: ActivityItem["kind"], at: string, id: string): ActivityItem => ({ kind, at, key: `${kind}:${id}`, userId: "u", username: "u", title: id });
const merged = mergeTimeline([
  [item("run", "2026-12-13T10:05:00.000Z", "r2"), item("run", "2026-12-13T10:01:00.000Z", "r1")],
  [item("visit", "2026-12-13T10:04:00.000Z", "v1")],
  [item("signin", "2026-12-13T10:00:00.000Z", "s1")],
], 3);
assert.deepEqual(merged.items.map((i) => i.title), ["r2", "v1", "r1"]);
assert.equal(merged.next, "2026-12-13T10:01:00.000Z", "older items page on from the last time shown");
assert.equal(mergeTimeline([[item("run", "2026-12-13T10:00:00.000Z", "a")]], 5).next, null, "nothing more");
assert.deepEqual(parseKinds("run,visit,bogus,"), ["run", "visit"]);
assert.deepEqual(parseKinds(null), []);

console.log("admin: all checks passed");
