/**
 * e2e/guide/cpu.setup.ts — run by e2e/guide.spec.ts for the tasks of "Your own CPU" that need a part to swap in. Usage:
 * npx tsx e2e/guide/cpu.setup.ts <task> <username>  gives the learner an accepted branch unit, unless they have one.
 * It's wrong on purpose, so no solution is in this repository, and so /core has a mistake to point at.
 */
import { prisma } from "@/lib/prisma";

const WRONG = `module rv_branch (input wire [31:0] a, input wire [31:0] b, input wire [2:0] funct3, output wire take);
  assign take = ^(a + b + funct3);   // not how a branch is decided
endmodule`;

(async () => {
  if (!(process.env.DATABASE_URL ?? "").startsWith("file:")) throw new Error("Only for a local test database.");
  const username = process.argv[3], [user, step] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { username }, select: { id: true } }), prisma.question.findUniqueOrThrow({ where: { slug: "rv-branch" }, select: { id: true } }),
  ]), mine = { userId: user.id, problemId: step.id, accepted: true };
  if (!(await prisma.submission.count({ where: mine }))) await prisma.submission.create({ data: { ...mine, language: "verilog", designCode: WRONG, testbenchCode: "", simStatus: "passed" } });
  await prisma.$disconnect();
})().catch((err) => { console.error(err); process.exit(1); });
