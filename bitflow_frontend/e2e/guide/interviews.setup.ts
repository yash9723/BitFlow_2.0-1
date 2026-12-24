/**
 * e2e/guide/interviews.setup.ts — what "Interviews and credentials" (content/guide/interviews.ts) needs beforehand, made for one learner in the
 * e2e database: a finished mock interview, a track with every problem solved, or a signed credential. Run by e2e/guide.spec.ts.
 * No answers in it: the submissions hold a line of text. The credential is signed with a key made here and thrown away, so its page never says "Valid".
 * Usage: npx tsx e2e/guide/interviews.setup.ts <taskId> <username>
 */
import { generateKeyPairSync } from "node:crypto";
import { credentialClaims, loadKey, newCredentialId, signCredential } from "@/lib/credentials";
import { MOCK_MINUTES } from "@/lib/interview";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site";
import { skillById } from "@/lib/skills";
import { trackById } from "@/lib/tracks";

const MIN = 60_000, DAY = 86_400_000, NO_ANSWER = "// left out";

(async () => {
  if (!(process.env.DATABASE_URL ?? "").startsWith("file:")) throw new Error("Only for a local test database.");
  const [task, username] = process.argv.slice(2);
  const { id: userId } = await prisma.user.findUniqueOrThrow({ where: { username }, select: { id: true } });

  if (task === "mock-report") {
    // Two solved, one missed, and one trip out of fullscreen.
    const startedAt = new Date(Date.now() - DAY), at = (min: number) => new Date(startedAt.getTime() + min * MIN);
    const tries: [slug: string, min: number, accepted: boolean, gates?: number][] = [["gray-code-converter", 6, true, 3], ["edge-detector", 14, false], ["edge-detector", 19, true, 2], ["traffic-light-controller", 41, false]];
    const slugs = [...new Set(tries.map((t) => t[0]))], idOf = new Map((await prisma.question.findMany({ where: { slug: { in: slugs } }, select: { id: true, slug: true } })).map((q) => [q.slug, q.id]));
    await prisma.mockInterview.deleteMany({ where: { userId } }); await prisma.submission.deleteMany({ where: { userId } });
    await prisma.mockInterview.create({ data: { userId, problems: JSON.stringify(slugs), startedAt, endsAt: at(MOCK_MINUTES), finishedAt: at(43), locked: true, strikes: 1, strikeLog: JSON.stringify([{ at: at(22).toISOString(), kind: "fullscreen" }]) } });
    await prisma.submission.createMany({ data: tries.map(([slug, min, accepted, gateCount], i) => ({ userId, problemId: idOf.get(slug)!, designCode: NO_ANSWER, testbenchCode: "", submissionType: "SUBMIT", attemptNumber: i + 1, simStatus: accepted ? "SUCCESS" : "RUNTIME_ERROR", accepted, gateCount, createdAt: at(min) })) });
  } else if (task === "certificate" || task === "credential") {
    // The whole of Verilog Beginner for the certificate; three solves, enough for Foundation, for the credential.
    const where = { ...trackById("beginner")!.where, archived: false }, all = await prisma.question.findMany({ where, orderBy: { orderIndex: "asc" }, select: { id: true, slug: true, title: true, xpReward: true } });
    const solved = task === "certificate" ? all : all.slice(4, 7), when = (i: number) => new Date(Date.now() - (solved.length - i) * DAY);
    await prisma.userProgress.deleteMany({ where: { userId } }); await prisma.certificate.deleteMany({ where: { userId } }); await prisma.credential.deleteMany({ where: { userId } });
    await prisma.userProgress.createMany({ data: solved.map((q, i) => ({ userId, problemId: q.id, solved: true, attempts: 1, firstSolvedAt: when(i), xpEarned: q.xpReward })) });
    const totalXp = solved.reduce((n, q) => n + q.xpReward, 0); await prisma.userXp.upsert({ where: { userId }, create: { userId, totalXp }, update: { totalXp } });
    if (task === "credential") {
      const skill = skillById("combinational")!, id = newCredentialId(), issuedAt = new Date();
      const key = loadKey(generateKeyPairSync("ec", { namedCurve: "prime256v1" }).privateKey.export({ type: "pkcs8", format: "pem" }).toString())!;
      const jwt = signCredential(credentialClaims(SITE_URL, id, "skill", {
        name: `${skill.name}: Foundation`, description: skill.blurb,
        criteria: `Reached Foundation in ${skill.name} through graded problems. Graded by BitFlow's simulator against hidden tests; only accepted Submits count.`,
      }, solved.map((q, i) => ({ label: q.title, href: `${SITE_URL}/problems/${q.slug}`, date: when(i).toISOString().slice(0, 10), detail: "Easy, no hints" })), issuedAt), key);
      await prisma.credential.create({ data: { id, userId, kind: "skill", ref: `${skill.id}:Foundation`, jwt, issuedAt } });
    }
  }
  await prisma.$disconnect();
})().catch((err) => { console.error(err); process.exit(1); });
