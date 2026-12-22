/** scripts/cli-download.check.ts: the command-line tool people download from the site is the one in cli/. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { CLI } from "../lib/site";

const name = CLI.split("/").pop()!, pkg = JSON.parse(readFileSync("../cli/package.json", "utf8"));
assert.equal(name, `bitflow-cli-${pkg.version}.tgz`, "lib/site.ts CLI must name the version in cli/package.json");
const unix = (s: string) => s.replace(/\r/g, "");
for (const f of ["package.json", ...pkg.files]) {
  const packed = execFileSync("tar", ["-xzOf", name, `package/${f}`], { cwd: "public/downloads", encoding: "utf8" });
  assert.ok(!packed.includes("\r"), `${f} was packed with Windows line endings: strip them before npm pack`);
  assert.equal(packed, unix(readFileSync(`../cli/${f}`, "utf8")), `cli/${f} changed: raise the version in cli/package.json, run npm pack in cli/, and put the file in public/downloads`);
}
console.log("cli-download: ok");
