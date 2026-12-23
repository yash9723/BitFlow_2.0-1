/**
 * scripts/list-changed-scores.ts — accepted submissions whose stored optimization scores (gates, logic depth,
 * flip-flop bits, Sky130 area) differ from what the graded module measures now (lib/grading.ts measureDesign), and
 * ranked after-layout entries that were laid out from less than the graded module (layoutTarget).
 *
 *   npx tsx scripts/list-changed-scores.ts [problem-slug]
 *
 * Changes nothing: on Postgres the rows are read in a READ ONLY transaction, so the database refuses any write.
 * Prints submission and user ids and numbers, never code; the most understated score comes first. Needs
 * DATABASE_URL, JWT_SECRET and BACKEND_URL, a simulator recent enough to measure a named module.
 */
import { prisma } from "../lib/prisma";
import { designAsVerilog, metricsOnBackend } from "../lib/backend";
import { designPolicyViolation, GRADED_BY, measureDesign, type OptimizationScores } from "../lib/grading";

const PARALLEL = 4;

// ponytail: every scored submission in memory at once; page by id if there are ever more than a few tens of thousands.
const scoredSubmissions = (slug?: string) => prisma.$transaction(async (tx) => {
  if (/^postgres/.test(process.env.DATABASE_URL ?? "")) await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");
  return tx.submission.findMany({
    where: { accepted: true, submissionType: "SUBMIT", OR: [{ gateCount: { not: null } }, { areaUm2: { not: null } }, { layoutClean: true }],
             question: { problemType: "design", ...(slug ? { slug } : {}) } },
    orderBy: { createdAt: "asc" },
    select: { id: true, userId: true, createdAt: true, language: true, designCode: true, gateCount: true, logicDepth: true, ffBits: true, areaUm2: true,
              layoutClean: true, layoutAreaUm2: true, speedMhz: true, question: { select: { slug: true, ...GRADED_BY } } },
  });
}, { timeout: 300_000, maxWait: 30_000 });

type Row = Awaited<ReturnType<typeof scoredSubmissions>>[number];

/** What a submission scores now, or why it has no score; for a ranked layout, also the area of the module that was laid out. */
async function measure(row: Row): Promise<{ now: OptimizationScores | string; laidOut?: number | null }> {
  const converted = await designAsVerilog(row.designCode, row.language);
  if ("error" in converted) return { now: "can't be converted from VHDL now" };
  const now = designPolicyViolation(converted.verilog, []) ?? await measureDesign(row.question, converted.verilog) ?? "can't be measured now";
  // Entries so far were laid out from the top Yosys picks, which /metrics measures when no module is named.
  return { now, laidOut: row.layoutClean ? (await metricsOnBackend(converted.verilog)).data?.areaUm2 : undefined };
}

async function main() {
  const probe = { top: "probe", parameters: {} };
  const { data } = await metricsOnBackend("module probe(input a, output y); assign y = ~a; endmodule", probe);
  if (data?.top !== probe.top) throw new Error("This simulator can't measure a named module (or didn't answer): deploy the current API first.");

  const rows = await scoredSubmissions(process.argv[2]);
  const listed: { understated: number; line: string }[] = [];
  let next = 0, unscored = 0;
  const worker = async () => {
    while (next < rows.length) {
      const row = rows[next++];
      const { now, laidOut } = await measure(row).catch((err) => ({ now: `failed: ${err instanceof Error ? err.message : err}`, laidOut: undefined }));
      const stored = { gates: row.gateCount, depth: row.logicDepth, ffBits: row.ffBits, areaUm2: row.areaUm2 };
      const who = `${row.question.slug}  submission ${row.id}  user ${row.userId ?? "-"}  ${row.createdAt.toISOString().slice(0, 10)}`;
      const entry = `after-layout entry ${row.layoutAreaUm2} um2${row.speedMhz === null ? "" : `, ${row.speedMhz} MHz`}`;
      if (typeof now === "string") {
        unscored++;
        listed.push({ understated: Infinity, line: `${who}  gates ${stored.gates}, area ${stored.areaUm2} -> no score: ${now}${row.layoutClean ? `; has an ${entry}` : ""}` });
        continue;
      }
      // A column that was never stored (null) isn't a change.
      const changed = (Object.keys(stored) as (keyof typeof stored)[]).filter((k) => stored[k] !== null && stored[k] !== now[k])
        .map((k) => `${k} ${stored[k]} -> ${now[k]}`);
      // 5%: other modules in the source move ABC by a gate or two.
      const partial = typeof laidOut === "number" && now.areaUm2 !== null && now.areaUm2 > 1.05 * laidOut;
      if (partial) changed.push(`${entry}: laid out from ${laidOut} um2 of cells, the graded module has ${now.areaUm2}`);
      if (!changed.length) continue;
      const ratio = (k: "gates" | "areaUm2") => (stored[k] === null ? 1 : ((now[k] ?? 0) + 1) / (stored[k]! + 1));
      listed.push({ understated: Math.max(ratio("gates"), ratio("areaUm2"), partial ? now.areaUm2! / Math.max(laidOut, 1) : 1), line: `${who}  ${changed.join(", ")}` });
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));

  listed.sort((a, b) => (a.understated === b.understated ? a.line.localeCompare(b.line) : b.understated > a.understated ? 1 : -1))
    .forEach(({ line }) => console.log(line));
  console.log(`\n${rows.length} scored submissions: ${rows.length - listed.length} unchanged, ${listed.length - unscored} would change, ${unscored} would have no score. Nothing was written.`);
}

main()
  .catch((err) => { console.error(err instanceof Error ? err.message : err); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
