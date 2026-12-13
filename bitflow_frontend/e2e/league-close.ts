/**
 * e2e/league-close.ts — run by e2e/engagement.spec.ts against the e2e database: puts two test accounts in one cohort
 * of LAST week at tier 2, gives the first more XP, then closes past weeks twice (the second must change nothing).
 * Prints { a, b, notesA } as JSON. Usage: npx tsx e2e/league-close.ts <winner> <other>
 */
import { prisma } from "@/lib/prisma";
import { weekStart } from "@/lib/xp";
import { closePastWeeks } from "@/lib/leagues-server";

(async () => {
  const [wa, wb] = process.argv.slice(2);
  const [a, b] = await Promise.all([wa, wb].map((username) => prisma.user.findUniqueOrThrow({ where: { username }, select: { id: true } })));
  const week = new Date(weekStart().getTime() - 7 * 86_400_000);
  const cohortId = `e2e-${wa}`;
  for (const [u, xp] of [[a, 120], [b, 15]] as const) {
    await prisma.userLeague.upsert({ where: { userId: u.id }, create: { userId: u.id, tier: 2, bestTier: 2 }, update: { tier: 2 } });
    await prisma.leagueMembership.create({ data: { userId: u.id, week, tier: 2, cohortId } });
    await prisma.xpEvent.create({ data: { userId: u.id, amount: xp, source: `e2e-league:${cohortId}`, createdAt: new Date(week.getTime() + 3_600_000) } });
  }
  await closePastWeeks();
  await closePastWeeks();
  const [la, lb, notesA] = await Promise.all([
    prisma.userLeague.findUnique({ where: { userId: a.id } }),
    prisma.userLeague.findUnique({ where: { userId: b.id } }),
    prisma.notification.count({ where: { userId: a.id, kind: "league" } }),
  ]);
  console.log(JSON.stringify({ a: la?.tier, aBest: la?.bestTier, b: lb?.tier, notesA }));
  await prisma.$disconnect();
})().catch((err) => { console.error(err); process.exit(1); });
