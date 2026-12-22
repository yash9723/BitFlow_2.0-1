/**
 * e2e/core-setup.ts — run by e2e/core.spec.ts against the e2e database: a made-up learner whose "accepted" branch unit is
 * wrong on purpose (this repository is public, so it holds no solution). Prints { token }.
 * Usage: npx tsx e2e/core-setup.ts <stamp>
 */
import { prisma } from "@/lib/prisma";
import { CONSENT_VERSION } from "@/lib/privacy";

const WRONG = `module rv_branch (input wire [31:0] a, input wire [31:0] b, input wire [2:0] funct3, output wire take);
  assign take = a[2] ^ b[3];   // not how a branch is decided
endmodule`;

(async () => {
  const stamp = process.argv[2], token = `e2e-core-${stamp}-${Math.random().toString(36).slice(2)}`;
  const step = await prisma.question.findUniqueOrThrow({ where: { slug: "rv-branch" }, select: { id: true } });
  const user = await prisma.user.create({ data: {
    username: `core_${stamp}`, password: "none", birthYear: 1995, birthMonth: 1, consentVersion: CONSENT_VERSION, consentAt: new Date(),
    sessions: { create: { token, expiresAt: new Date(Date.now() + 3_600_000) } },
  } });
  await prisma.submission.create({ data: { userId: user.id, problemId: step.id, accepted: true, language: "verilog", designCode: WRONG, testbenchCode: "", simStatus: "passed" } });
  console.log(JSON.stringify({ token }));
  await prisma.$disconnect();
})().catch((err) => { console.error(err); process.exit(1); });
