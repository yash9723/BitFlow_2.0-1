/**
 * e2e/league-setup.ts — run by e2e/core.spec.ts against the e2e database: six made-up Core League entries with invented
 * figures, one of them the visitor's. Their "code" is a line of text: this repository is public, so it holds no CPU.
 * Prints { token, code }. Usage: npx tsx e2e/league-setup.ts <stamp>
 */
import { createHash } from "node:crypto";
import { HOUSE, RULES, seasonAt } from "@/lib/core/season";
import { prisma } from "@/lib/prisma";
import { CONSENT_VERSION } from "@/lib/privacy";

(async () => {
  const stamp = process.argv[2], token = `e2e-league-${stamp}-${Math.random().toString(36).slice(2)}`, code = `// entered before, ${stamp}`;
  for (let i = 0; i < 6; i++) {
    const house = HOUSE[i % 3], you = i === 4;
    const user = await prisma.user.create({ data: {
      username: `league${i}_${stamp}`, password: "none", birthYear: 1995, birthMonth: 1, consentVersion: CONSENT_VERSION, consentAt: new Date(),
      ...(you ? { sessions: { create: { token, expiresAt: new Date(Date.now() + 3_600_000) } } } : {}),
    } });
    await prisma.coreEntry.create({ data: {
      userId: user.id, season: seasonAt().id, rules: RULES, code: you ? code : `// ${i}`, codeHash: createHash("sha256").update(you ? code : `${stamp} ${i}`).digest("hex"),
      cycles: JSON.stringify(house.cycles), mhz: house.mhz + i, areaUm2: house.areaUm2 - 100 * i, cells: 5000,
    } });
  }
  console.log(JSON.stringify({ token, code }));
  await prisma.$disconnect();
})().catch((err) => { console.error(err); process.exit(1); });
