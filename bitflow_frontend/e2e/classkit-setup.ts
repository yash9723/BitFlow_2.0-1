/**
 * e2e/classkit-setup.ts — run by e2e/classkit.spec.ts against the e2e database: a teacher, a 16-year-old student whose
 * parent has agreed, and the student's two Core League entries with invented figures, the second one faster. Their "code"
 * is a line of text: this repository is public. Prints { teacher, student, name }. Usage: npx tsx e2e/classkit-setup.ts <stamp>
 */
import { HOUSE, RULES, seasonAt } from "@/lib/core/season";
import { prisma } from "@/lib/prisma";
import { CONSENT_VERSION } from "@/lib/privacy";

(async () => {
  const stamp = process.argv[2], name = `kitkid_${stamp}`, token = (who: string) => `e2e-kit-${who}-${stamp}-${Math.random().toString(36).slice(2)}`, teacher = token("t"), student = token("s");
  const user = (username: string, session: string, more: object) => prisma.user.create({ data: {
    username, password: "none", birthMonth: 1, birthYear: 1990, consentVersion: CONSENT_VERSION, consentAt: new Date(), ...more, sessions: { create: { token: session, expiresAt: new Date(Date.now() + 3_600_000) } },
  } });
  await user(`kitteach_${stamp}`, teacher, {});
  const kid = await user(name, student, { birthYear: new Date().getUTCFullYear() - 16, guardianStatus: "granted" });
  for (const [i, h] of [HOUSE[0], HOUSE[2]].entries()) await prisma.coreEntry.create({ data: {
    userId: kid.id, season: seasonAt().id, rules: RULES, code: `// ${i}`, codeHash: `${stamp}-${i}`, cycles: JSON.stringify(h.cycles), mhz: h.mhz, areaUm2: h.areaUm2, cells: 5000,
  } });
  console.log(JSON.stringify({ teacher, student, name }));
  await prisma.$disconnect();
})().catch((err) => { console.error(err); process.exit(1); });
