/** e2e/guide/block.ts — puts the block in ip/pulse-sync in the e2e database's library, for the set-ups that need one (*.setup.ts). */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@/lib/prisma";

export async function libraryBlock(ownerId: string) {
  if (await prisma.ipPackage.findUnique({ where: { name: "pulse-sync" }, select: { id: true } })) return;
  // The block in ../ip, as POST /api/ip stores it. The badges are the ones its real checks gave.
  const dir = join(__dirname, "../../../ip/pulse-sync"), read = (f: string) => readFileSync(join(dir, f), "utf8"), port = (dir: string, name: string) => ({ dir, name, signed: false, range: null, width: 1 });
  const manifest = JSON.stringify({ sources: ["rtl/pulse_sync.v"], tests: [{ name: "eight pulses across clocks", testbench: "tb/pulse_sync_tb.v", language: "verilog" }], checks: { lint: true, cdc: true, synth: true, sta: null, equivalence: null } });
  await prisma.checkRun.upsert({ where: { id: "guideCheck01" }, create: { id: "guideCheck01", userId: ownerId, manifest, inputsSha: "guide", status: "pass", finishedAt: new Date() }, update: {} });
  await prisma.ipPackage.create({ data: { name: "pulse-sync", ownerId, license: "MIT", description: "Carries one-cycle pulses safely from one clock domain to another.", versions: { create: {
    version: "1.0.0", manifest, files: JSON.stringify({ "rtl/pulse_sync.v": read("rtl/pulse_sync.v"), "tb/pulse_sync_tb.v": read("tb/pulse_sync_tb.v") }), sha256: "guide", readme: read("README.md"), checkRunId: "guideCheck01",
    top: JSON.stringify({ name: "pulse_sync", params: [], ports: [...["clk_a", "rst_a_n", "pulse_a", "clk_b", "rst_b_n"].map((n) => port("input", n)), port("output", "pulse_b")], clock: "clk_a", reset: { name: "rst_a_n", activeLow: true } }),
    badges: JSON.stringify([["tests", "Tests", "1/1 passing"], ["lint", "Lint", "clean"], ["cdc", "CDC", "2 clocks, safe"], ["gates", "Gates", "3"]].map(([id, label, value]) => ({ id, label, value, ok: true }))),
  } } } }).catch(async (err) => { if (!(await prisma.ipPackage.findUnique({ where: { name: "pulse-sync" }, select: { id: true } }))) throw err; });      // another worker was first
}
