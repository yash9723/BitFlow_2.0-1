// scripts/copy-vendor.mjs — copies what the browser loads from node_modules into public/, so that it comes from our own origin instead of a CDN, which can stall or be blocked: Monaco (the
// Sandbox's editor) and Pyodide (Python for /scripts, unchanged, MPL-2.0). Runs before `next dev` and `next build` (package.json). Skips what's there already in the installed version.

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
/** Copies `files` of a package into public/<to>, and starts afresh when the version has changed. */
function vendor(pkg, to, files) {
  const from = join(root, "node_modules", pkg), dest = join(root, "public", to), stamp = join(dest, ".version"), version = JSON.parse(readFileSync(join(from, "package.json"), "utf8")).version;
  if (existsSync(stamp) && readFileSync(stamp, "utf8") === version) return;
  rmSync(dest, { recursive: true, force: true }); mkdirSync(dest, { recursive: true });
  for (const [a, b] of files) cpSync(join(from, a), join(dest, b), { recursive: true });
  writeFileSync(stamp, version); console.log(`[vendor] copied ${pkg} ${version} -> public/${to}`);
}

vendor("monaco-editor", "monaco", [["min/vs", "vs"]]);
vendor("pyodide", "pyodide/0.27.7", ["pyodide.mjs", "pyodide.asm.js", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json"].map((f) => [f, f]));
