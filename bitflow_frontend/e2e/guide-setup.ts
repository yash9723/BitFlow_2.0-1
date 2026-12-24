/**
 * e2e/guide-setup.ts — run by e2e/guide.spec.ts against the e2e database. Usage: npx tsx e2e/guide-setup.ts <name> ...
 * makes a new signed-in learner for each name, replacing one that's there already, and prints their session tokens in order.
 */
import { prisma } from "@/lib/prisma";
import { CONSENT_VERSION } from "@/lib/privacy";

(async () => {
  if (!(process.env.DATABASE_URL ?? "").startsWith("file:")) throw new Error("Only for a local test database.");
  const tokens: string[] = [];
  for (const username of process.argv.slice(2)) {
    const token = `e2e-${username}-${Math.random().toString(36).slice(2)}`; tokens.push(token);
    await prisma.user.deleteMany({ where: { username } });
    await prisma.user.create({ data: { username, password: "none", birthYear: 1995, birthMonth: 1, consentVersion: CONSENT_VERSION, consentAt: new Date(), sessions: { create: { token, expiresAt: new Date(Date.now() + 3_600_000) } } } });
  }
  console.log(JSON.stringify(tokens)); await prisma.$disconnect();
})().catch((err) => { console.error(err); process.exit(1); });
