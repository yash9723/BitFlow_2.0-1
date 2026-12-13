// wave/build.mjs — bundles wave/entry.ts into src/main/resources/web/wave.js with the VS Code extension's esbuild
// (npm ci in extensions/vscode first). The bundle is committed so Gradle builds without Node; --check fails if it's stale.
import { createRequire } from "node:module";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const esbuild = createRequire(join(here, "..", "..", "vscode", "package.json"))("esbuild");
const out = join(here, "..", "src", "main", "resources", "web", "wave.js");
const { outputFiles } = await esbuild.build({ entryPoints: [join(here, "entry.ts")], bundle: true, format: "iife", target: "es2020", minify: true, write: false, legalComments: "none" });
const js = outputFiles[0].text;
if (process.argv.includes("--check")) {
  if (readFileSync(out, "utf8") !== js) { console.error("web/wave.js is stale: run node extensions/jetbrains/wave/build.mjs"); process.exit(1); }
  console.log("web/wave.js is up to date");
} else {
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, js);
  console.log(`wrote ${out} (${js.length} bytes)`);
}
