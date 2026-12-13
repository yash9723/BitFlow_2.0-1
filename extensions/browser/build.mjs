// build.mjs — the browser extension in dist/ (load it unpacked from there, or zip dist/ for a store), with the shared
// API client (cli/api.mjs) copied in. --origin points it at another BitFlow site, --out builds somewhere else.
//   node build.mjs [--origin http://localhost:3100] [--out dir]
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };
const site = new URL(arg("--origin", "https://bitflowvlsi.com"));
const out = resolve(arg("--out", join(here, "dist")));

rmSync(out, { recursive: true, force: true });
cpSync(join(here, "src"), out, { recursive: true });
cpSync(join(here, "..", "..", "cli", "api.mjs"), join(out, "api.mjs"));
const manifest = JSON.parse(readFileSync(join(out, "manifest.json"), "utf8"));
manifest.host_permissions = [`${site.protocol}//${site.hostname}/*`];   // no port in a match pattern: it matches every port
writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
writeFileSync(join(out, "config.js"), `globalThis.BITFLOW_ORIGIN = ${JSON.stringify(site.origin)};\n`);
console.log(`built ${out} for ${site.origin}`);
