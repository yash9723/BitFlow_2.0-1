/**
 * scripts/repo.check.ts — self-check for lib/repo.ts (npx tsx scripts/repo.check.ts).
 */
import assert from "node:assert/strict";
import { isRepo, ownerShown, parseTopics, publishProblem, readmeOf, repoEdit, slugProblem, slugify } from "../lib/repo";

// ── Slugs ──
for (const ok of ["alu", "4-bit-alu", "a", "x".repeat(40)]) assert.equal(slugProblem(ok), null, ok);
for (const bad of ["", "-alu", "alu-", "ALU", "a_b", "x".repeat(41), "a/b", 7, null]) assert.ok(slugProblem(bad), String(bad));
assert.match(slugProblem("opengraph-image")!, /reserved/);
assert.equal(slugify("My 4-bit ALU!"), "my-4-bit-alu");
assert.equal(slugify("!!!"), "design");
assert.equal(slugify("a".repeat(39) + " b"), "a".repeat(39), "no trailing dash after cutting");
assert.equal(slugProblem(slugify("Some  Title -- v2")), null);

// ── Edits ──
assert.deepEqual(repoEdit({ slug: "alu", description: "  An   ALU ", topics: "ALU, #fsm  fsm" }),
  { data: { slug: "alu", description: "An ALU", topics: JSON.stringify(["alu", "fsm"]) } });
assert.deepEqual(repoEdit({ slug: null }), { data: { slug: null } }, "null unpublishes");
assert.deepEqual(repoEdit({ description: "", topics: [] }), { data: { description: null, topics: null } });
assert.ok("error" in repoEdit({ slug: "Bad Slug" }));
assert.ok("error" in repoEdit({ description: "x".repeat(201) }));
assert.ok("error" in repoEdit({ topics: ["a", "b", "c", "d", "e", "f"] }));
assert.ok("error" in repoEdit({ topics: ["has space?"] }));
assert.ok("error" in repoEdit({ topics: 5 }));
assert.deepEqual(parseTopics('["alu","Bad!",3]'), ["alu"]);
assert.deepEqual(parseTopics("not json"), []);

// ── Who may publish, who is shown ──
const adult = { birthYear: 1995, birthMonth: 1, guardianStatus: "none", publicProfile: true, bannedAt: null };
const now = new Date().getFullYear();
const minor = { ...adult, birthYear: now - 15, guardianStatus: "granted" };
assert.equal(publishProblem(adult), null);
assert.match(publishProblem({ ...adult, publicProfile: false })!, /public profile/);
assert.match(publishProblem(minor)!, /under 18/);
assert.match(publishProblem({ ...adult, bannedAt: new Date() })!, /can't publish/);
assert.ok(ownerShown(adult));
assert.ok(!ownerShown(minor) && !ownerShown({ ...adult, bannedAt: new Date() }) && !ownerShown({ ...adult, publicProfile: false }));

assert.ok(isRepo({ public: true, slug: "alu", publishedAt: new Date() }));
assert.ok(!isRepo({ public: false, slug: "alu", publishedAt: new Date() }), "unlisted share isn't a repo");
assert.ok(!isRepo({ public: true, slug: null, publishedAt: null }));
assert.equal(readmeOf([{ name: "x.v", content: "" }, { name: "ReadMe.MD", content: "# hi" }]), "# hi");
assert.equal(readmeOf([]), null);

console.log("repo.check: ok");
