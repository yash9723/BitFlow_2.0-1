/**
 * scripts/extension-downloads.check.ts — the extensions people download (lib/downloads.ts, public/downloads) are the ones in ../extensions.
 * After changing one: raise its version, let GitHub's "Editor extensions" jobs build it (gh run download <run> -n bitflow-vscode, and
 * -browser, -jetbrains; the Neovim plugin is just its README.md and lua/ in a folder called bitflow.nvim), put the file in
 * public/downloads under the name in lib/downloads.ts, and run this once with UPDATE=1.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { EXTENSIONS } from "../lib/downloads";

const repo = join(__dirname, "../.."), list = join(__dirname, "fixtures/extension-sources.json"), downloads = join(__dirname, "../public/downloads"), read = (f: string) => readFileSync(join(repo, f), "utf8");
/** What each package is made of, and where its version is written. */
const OF = {
  vscode: { from: ["extensions/vscode/src", "extensions/vscode/media", "extensions/vscode/package.json", "extensions/vscode/README.md", "cli/api.mjs"], version: () => JSON.parse(read("extensions/vscode/package.json")).version },
  jetbrains: { from: ["extensions/jetbrains/src/main", "extensions/jetbrains/build.gradle.kts"], version: () => /^version = "(.+)"/m.exec(read("extensions/jetbrains/build.gradle.kts"))![1] },
  nvim: { from: ["extensions/nvim/lua", "extensions/nvim/README.md"], version: () => /-(\d+\.\d+\.\d+)\.zip$/.exec(EXTENSIONS.find((x) => x.id === "nvim")!.file)![1] },
  browser: { from: ["extensions/browser/src", "extensions/browser/build.mjs", "cli/api.mjs"], version: () => JSON.parse(read("extensions/browser/src/manifest.json")).version },
};
const hash = (paths: string[]) => { const h = createHash("sha256"); for (const f of execFileSync("git", ["ls-files", ...paths], { cwd: repo, encoding: "utf8" }).trim().split("\n").sort()) h.update(f).update(/\.png$/.test(f) ? readFileSync(join(repo, f)) : read(f).replace(/\r/g, "")); return h.digest("hex").slice(0, 16); };
const now = Object.fromEntries(EXTENSIONS.map((x) => [x.file, hash(OF[x.id].from)]));
if (process.env.UPDATE) writeFileSync(list, JSON.stringify(now, null, 2) + "\n");
const packed = JSON.parse(readFileSync(list, "utf8"));
for (const x of EXTENSIONS) {
  assert.ok(x.file.includes(`-${OF[x.id].version()}.`), `${x.file} isn't version ${OF[x.id].version()}`);
  assert.equal(readFileSync(join(downloads, x.file)).subarray(0, 2).toString(), "PK", `${x.file} isn't a package`);
  assert.equal(now[x.file], packed[x.file], `extensions/${x.id} changed since ${x.file} was packed: see the top of this file`);
}
const kept = new Set<string>(EXTENSIONS.map((x) => x.file)); for (const f of readdirSync(downloads)) assert.ok(kept.has(f) || !/^bitflow-(vscode|jetbrains|nvim|browser)-/.test(f), `public/downloads/${f} isn't in lib/downloads.ts`);
console.log("extension-downloads: ok");
