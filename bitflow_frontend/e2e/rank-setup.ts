/**
 * e2e/rank-setup.ts — run by e2e/rank.spec.ts against the e2e database: six made-up learners with XP this week, in one
 * Silicon league, after a week in Copper that the first of them won. Prints { username, token } (a session for them).
 * Usage: npx tsx e2e/rank-setup.ts <stamp>            set it up
 *        npx tsx e2e/rank-setup.ts <stamp> earn <xp>  the first learner earns XP
 */
import { prisma } from "@/lib/prisma";
import { CONSENT_VERSION } from "@/lib/privacy";
import { weekStart } from "@/lib/xp";

(async () => {
  const [stamp, cmd, amount] = process.argv.slice(2);
  const name = (i: number) => `rank_${stamp}_${i}`;
  if (cmd === "earn") {
    const u = await prisma.user.findUniqueOrThrow({ where: { username: name(0) }, select: { id: true } });
    await prisma.xpEvent.create({ data: { userId: u.id, amount: Number(amount), source: `e2e-rank:${amount}` } });
    await prisma.userXp.update({ where: { userId: u.id }, data: { totalXp: { increment: Number(amount) } } });
  } else {
    const week = weekStart(), last = new Date(week.getTime() - 7 * 86_400_000);
    const token = `e2e-rank-${stamp}-${Math.random().toString(36).slice(2)}`;
    for (let i = 0; i < 6; i++) {
      const xp = i === 0 ? 150 : 100 + 100 * i;
      await prisma.user.create({ data: {
        username: name(i), password: "none", publicProfile: true, birthYear: 1995, birthMonth: 1, consentVersion: CONSENT_VERSION, consentAt: new Date(),
        xp: { create: { totalXp: 2000 - xp } },
        xpEvents: { create: [{ amount: xp, source: "e2e-rank:week", createdAt: week }, { amount: 60 - i, source: "e2e-rank:last", createdAt: last }] },
        league: { create: { tier: 1, bestTier: 1 } },
        leagueMemberships: { create: [
          { week, tier: 1, cohortId: `e2e-rank-${stamp}` },
          { week: last, tier: 0, cohortId: `e2e-rank-last-${stamp}`, finalRank: i + 1, result: i === 0 ? "up" : "stay" },
        ] },
        ...(i === 0 ? { sessions: { create: { token, expiresAt: new Date(Date.now() + 3_600_000) } } } : {}),
      } });
    }
    console.log(JSON.stringify({ username: name(0), token }));
  }
  await prisma.$disconnect();
})().catch((err) => { console.error(err); process.exit(1); });
