/**
 * e2e/guide/problems.setup.ts — run by e2e/guide.spec.ts for tasks of "Problems, Arena and contests" that say `setup: true`.
 * Usage: npx tsx e2e/guide/problems.setup.ts <taskId> <username>. Marks a problem solved for the learner, and makes the comments, scores
 * and contests a task needs, by made-up people. Everything it makes has a fixed name and replaces what was there, so it can run many times.
 */
import { prisma } from "@/lib/prisma";
import { CONSENT_VERSION } from "@/lib/privacy";

const MINUTE = 60_000, PEOPLE = ["bram_k", "tara_v", "chen_wei"], CONTEST = ["byte-swap", "mux-4to1", "seven-seg-decoder"];
const adult = { password: "none", birthYear: 1995, birthMonth: 1, consentVersion: CONSENT_VERSION, consentAt: new Date() };
async function people() { const ids: string[] = []; for (const username of PEOPLE) ids.push((await prisma.user.upsert({ where: { username }, create: { username, ...adult }, update: {}, select: { id: true } })).id); return ids; }
const problem = async (slug: string) => (await prisma.question.findUniqueOrThrow({ where: { slug }, select: { id: true } })).id;
/** A Submit's row. There's no code in it, because only its result is ever shown. That's also how an earlier run's rows are found. */
const submit = (userId: string, problemId: string, accepted: boolean, more: object = {}) => prisma.submission.create({ data: { userId, problemId, designCode: "", testbenchCode: "", submissionType: "SUBMIT", simStatus: accepted ? "SUCCESS" : "RUNTIME_ERROR", accepted, ...more } });
const solved = (userId: string, problemId: string) => prisma.userProgress.upsert({ where: { userId_problemId: { userId, problemId } }, create: { userId, problemId, solved: true, attempts: 1, firstSolvedAt: new Date() }, update: { solved: true } });

/** A contest from `start` lasting 90 minutes. `results`: who (a number in `ids`), which problem, when (minutes in), and whether it was right. */
async function contest(id: string, title: string, start: number, ids: string[], results: [who: number, which: number, minute: number, right: boolean][]) {
  const data = { title, startsAt: new Date(start), endsAt: new Date(start + 90 * MINUTE), problemSlugs: JSON.stringify(CONTEST) }, problems = await Promise.all(CONTEST.map(problem));
  const old = await prisma.contest.findUnique({ where: { id } });
  if (old) await prisma.submission.deleteMany({ where: { designCode: "", problemId: { in: problems }, createdAt: { gte: old.startsAt, lt: old.endsAt } } });
  await prisma.contest.upsert({ where: { id }, create: { id, ...data }, update: data });
  for (const [who, which, minute, right] of results) await submit(ids[who], problems[which], right, { createdAt: new Date(start + minute * MINUTE) });
}

const TASKS: Record<string, (me: string) => Promise<void>> = {
  async "editorial-and-discussion"(me) {
    const id = await problem("half-adder"), [bram] = await people();
    await solved(me, id);
    await prisma.comment.deleteMany({ where: { questionId: id, OR: [{ userId: bram }, { user: { username: { startsWith: "guide_" } } }, { user: { username: { startsWith: "ada_" } } }] } });
    await prisma.comment.create({ data: { questionId: id, userId: bram, body: "Writing out the truth table on paper first helped me a lot.", createdAt: new Date(Date.now() - 2 * 1440 * MINUTE) } });
  },
  async "smallest-design"(me) {
    const id = await problem("mux-8to1"), others = await people();
    await prisma.submission.deleteMany({ where: { problemId: id, designCode: "" } });
    await solved(me, id);
    for (const [who, gateCount, logicDepth, areaUm2] of [[others[0], 8, 4, 61.3], [me, 9, 4, 67.6], [others[1], 12, 5, 82.6], [others[2], 15, 6, 97.6]] as const) await submit(who, id, true, { gateCount, logicDepth, ffBits: 0, areaUm2 });
  },
  async "join-a-contest"() {
    await contest("guide-contest-running", "Winter warm-up", Date.now() - 20 * MINUTE, await people(), [[0, 0, 6, true], [1, 0, 9, false], [1, 0, 12, true], [0, 1, 17, true]]);
  },
  async "contest-standings"(me) {
    await contest("guide-contest-ended", "Autumn sprint", Date.now() - 3 * 1440 * MINUTE, [...(await people()), me],
      [[0, 0, 7, true], [0, 1, 21, true], [0, 2, 58, true], [3, 0, 9, true], [3, 1, 25, false], [3, 1, 31, true], [3, 2, 80, false], [1, 0, 12, true], [1, 1, 44, false], [1, 1, 52, false], [1, 1, 70, true], [2, 0, 30, true]]);
  },
};

(async () => {
  if (!(process.env.DATABASE_URL ?? "").startsWith("file:")) throw new Error("Only for a local test database.");
  const [task, username] = process.argv.slice(2), make = TASKS[task]; if (!make) throw new Error(`nothing to set up for ${task}`);
  await make((await prisma.user.findUniqueOrThrow({ where: { username }, select: { id: true } })).id); await prisma.$disconnect();
})().catch((err) => { console.error(err); process.exit(1); });
