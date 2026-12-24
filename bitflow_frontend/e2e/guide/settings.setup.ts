/**
 * e2e/guide/settings.setup.ts — run by e2e/guide.spec.ts against the e2e database, before a "Settings and privacy" task that says setup: true.
 * Usage: npx tsx e2e/guide/settings.setup.ts <taskId> <username>. The learner's password and code are the made-up ones in content/guide/settings.ts.
 */
import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { CONSENT_VERSION } from "@/lib/privacy";

const PASSWORD = "guide-test-Pass-9417", CODE = "GUDE-TEST-CODE-ABCD", FORGETFUL = "guide_forgot";
/** As lib/auth-utils.ts hashPassword, which needs a web request around it. */
const hash = (s: string) => { const salt = crypto.randomBytes(16).toString("hex"); return `scrypt$${salt}$${crypto.scryptSync(s, salt, 64).toString("hex")}`; };

(async () => {
  if (!(process.env.DATABASE_URL ?? "").startsWith("file:")) throw new Error("Only for a local test database.");
  const [taskId, username] = process.argv.slice(2);
  if (["change-password", "recovery-code"].includes(taskId)) await prisma.user.update({ where: { username }, data: { password: hash(PASSWORD) } });
  else if (taskId === "under-18") await prisma.user.update({ where: { username }, data: { birthYear: new Date().getUTCFullYear() - 16, birthMonth: 1, guardianStatus: "pending" } });
  else if (taskId === "forgot-password") {
    const data = { password: hash(PASSWORD), recoveryCodeHash: hash(CODE.replace(/-/g, "")), birthYear: 1995, birthMonth: 1, consentVersion: CONSENT_VERSION, consentAt: new Date() };
    await prisma.user.upsert({ where: { username: FORGETFUL }, create: { username: FORGETFUL, ...data }, update: data });
    await prisma.rateLimit.deleteMany({ where: { key: `reset-acct:account:${FORGETFUL}` } });      // five tries in 15 minutes, and tests run more often
  } else throw new Error(`Nothing to set up for ${taskId}.`);
  await prisma.$disconnect();
})().catch((err) => { console.error(err); process.exit(1); });
