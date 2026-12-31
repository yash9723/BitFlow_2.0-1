/** scripts/icarus-version.check.ts — the version in the simulator's addresses matches its files (lib/sim/icarus-version.ts). Run: npx tsx scripts/icarus-version.check.ts */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { ICARUS_VERSION } from "@/lib/sim/icarus-version";

const hash = createHash("sha256");
for (const name of ["ivl.js", "ivl.wasm", "ivlpp.js", "ivlpp.wasm", "vvp.js", "vvp.wasm"]) {
  const bytes = readFileSync(`public/iverilog/${name}`, "latin1");   // one character per byte
  hash.update(name.endsWith(".js") ? bytes.replace(/\r\n/g, "\n") : bytes, "latin1");   // Windows may keep the scripts with its own line endings
}
const now = hash.digest("hex").slice(0, 8);
assert.equal(ICARUS_VERSION, now, `public/iverilog/ has changed: set ICARUS_VERSION to "${now}" in lib/sim/icarus-version.ts`);
console.log("icarus-version.check: ok");
