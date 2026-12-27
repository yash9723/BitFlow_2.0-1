/**
 * scripts/ignored.check.ts — no source file that git leaves out. .gitignore skips every folder called build, dist or the like, so a route in app/api/<x>/build works on this computer,
 * passes every test here, and doesn't exist on the site. Only a developer's computer can have such a file, so on GitHub this always passes.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const folders = ["app", "components", "content", "e2e", "hooks", "lib", "prisma", "public", "scripts", "../api", "../cli", "../tests"], root = join(__dirname, "..");
// public/monaco and public/pyodide are copied from node_modules before a build (scripts/copy-vendor.mjs).
const left = execFileSync("git", ["ls-files", "--others", "--ignored", "--exclude-standard", "--", ...folders], { cwd: root, encoding: "utf8", maxBuffer: 1e9 }).split("\n").filter((f) => /\.(tsx?|mjs|py|c|h|S|ld|css|json)$/.test(f) && !/(^|\/)(node_modules|__pycache__|test-results|playwright-report|\.pytest_cache|\.ruff_cache|monaco|pyodide)\//.test(f));
assert.deepEqual(left, [], "source files that git ignores, so nobody else has them: rename their folder");
console.log("ignored: every source file is in the repository's sight");
