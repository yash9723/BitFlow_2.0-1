/**
 * lib/ip.ts — the verified IP library: reusable hardware blocks whose every version was checked on BitFlow's
 * servers before it could be published (app/api/ip). A version publishes only when its check run (lib/checks.ts)
 * passes, and its badges are read from that run's report here, never from what the publisher says.
 * Pure; self-check: scripts/ip.check.ts.
 */
import type { CheckReport } from "@/lib/checks";
import { parseModule, type ModuleInfo } from "@/lib/studio/tbgen";

export const IP_NAME = /^[a-z][a-z0-9-]{1,38}[a-z0-9]$/;
export const SEMVER = /^(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,3})$/;

/** Open licences a block can be published under (SPDX ids): permissive, weak and strong copyleft, hardware and software. */
export const LICENSES = [
  "MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "ISC", "0BSD", "Unlicense", "CC0-1.0",
  "CERN-OHL-P-2.0", "CERN-OHL-W-2.0", "CERN-OHL-S-2.0", "SHL-0.51", "MPL-2.0", "LGPL-3.0-or-later", "GPL-3.0-or-later",
] as const;

export function semverParts(v: string): [number, number, number] | null {
  const m = SEMVER.exec(v);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}
/** Negative when a < b, 0 when equal, positive when a > b. Both must be valid. */
export function compareSemver(a: string, b: string): number {
  const x = semverParts(a)!, y = semverParts(b)!;
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}

/** Why a name / version / licence / description can't be published, or null. */
export function publishProblem(p: { name: unknown; version: unknown; license: unknown; description: unknown }, latest: string | null): string | null {
  if (typeof p.name !== "string" || !IP_NAME.test(p.name)) return "name: 3 to 40 lowercase letters, digits and dashes, starting with a letter.";
  if (typeof p.version !== "string" || !semverParts(p.version)) return "version: x.y.z, e.g. 1.0.0.";
  if (latest && compareSemver(p.version, latest) <= 0) return `version: must be higher than ${latest}, the latest published.`;
  if (typeof p.license !== "string" || !(LICENSES as readonly string[]).includes(p.license)) return `license: one of ${LICENSES.join(", ")}.`;
  if (typeof p.description !== "string" || p.description.trim().length < 10 || p.description.length > 300) return "description: 10 to 300 characters.";
  return null;
}

export interface Badge { id: string; label: string; value: string; ok: boolean }

/** What a passed check run proves, as badges. Steps that didn't run give no badge (nothing is claimed for them). */
export function badgesFrom(report: CheckReport): Badge[] {
  const out: Badge[] = [];
  const step = (id: string) => report.steps.find((s) => s.id === id && s.status !== "skip");
  const tests = step("tests");
  if (tests?.tests) {
    const passed = tests.tests.filter((t) => t.passed).length;
    out.push({ id: "tests", label: "Tests", value: `${passed}/${tests.tests.length} passing`, ok: passed === tests.tests.length });
  }
  const lint = step("lint");
  if (lint) {
    const errors = lint.findings.filter((f) => f.severity === "error").length, warnings = lint.findings.filter((f) => f.severity === "warning").length;
    out.push({ id: "lint", label: "Lint", value: errors ? `${errors} error${errors === 1 ? "" : "s"}` : warnings ? `${warnings} warning${warnings === 1 ? "" : "s"}` : "clean", ok: errors === 0 });
  }
  const cdc = step("cdc");
  if (cdc) {
    const errors = cdc.findings.filter((f) => f.severity === "error").length;
    const domains = Number(cdc.metrics?.domains ?? 0);
    out.push({ id: "cdc", label: "CDC", value: errors ? `${errors} unsafe` : domains < 2 ? "one clock" : `${domains} clocks, safe`, ok: errors === 0 });
  }
  const eq = step("equivalence");
  if (eq?.status === "pass") out.push({ id: "equivalence", label: "Equivalence", value: eq.metrics?.proven === "yes" ? "proven" : `${eq.metrics?.cycles} cycles`, ok: true });
  const synth = step("synth");
  if (synth?.metrics?.gates != null) out.push({ id: "gates", label: "Gates", value: String(synth.metrics.gates), ok: true });
  const sta = step("sta");
  if (sta?.metrics?.areaUm2 != null) out.push({ id: "area", label: "Sky130 area", value: `${sta.metrics.areaUm2} µm²`, ok: true });
  if (sta?.metrics?.fmaxMhz != null) out.push({ id: "fmax", label: "Fmax", value: `${sta.metrics.fmaxMhz} MHz`, ok: sta.status === "pass" });
  return out;
}

/**
 * The top module of a set of sources: one that no other module instantiates (the last such, as a file usually ends
 * with its top), parsed for its ports and parameters. null when there's no module.
 */
export function topModule(sources: { name: string; text: string }[]): ModuleInfo | null {
  const all = sources.map((s) => s.text).join("\n");
  const names = [...all.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "").matchAll(/\bmodule\s+([A-Za-z_]\w*)/g)].map((m) => m[1]);
  if (!names.length) return null;
  const used = (n: string) => names.some((other) => other !== n && new RegExp(`\\b${n}\\s*(#\\s*\\(|[A-Za-z_]\\w*\\s*\\()`).test(bodyOf(all, other)));
  const top = [...names].reverse().find((n) => !used(n)) ?? names[names.length - 1];
  const info = parseModule(all, top);
  return typeof info === "string" ? null : info;
}
function bodyOf(text: string, name: string): string {
  const start = text.search(new RegExp(`\\bmodule\\s+${name}\\b`));
  if (start < 0) return "";
  const end = text.indexOf("endmodule", start);
  return text.slice(start, end < 0 ? undefined : end);
}

/**
 * Project file names for an imported block's sources: projects keep flat names (lib/project-files.ts), so
 * "rtl/fifo.v" of "sync-fifo" becomes "sync_fifo__fifo.v". Clashes get a number.
 */
export function importNames(ipName: string, sources: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  const taken = new Set<string>();
  const prefix = ipName.replace(/-/g, "_");
  for (const s of sources) {
    const base = s.split("/").pop()!.replace(/[^A-Za-z0-9_.-]/g, "_");
    let name = `${prefix}__${base}`.slice(0, 64), n = 2;
    while (taken.has(name.toLowerCase())) name = `${prefix}__${n++}_${base}`.slice(0, 64);
    taken.add(name.toLowerCase());
    out[s] = name;
  }
  return out;
}
