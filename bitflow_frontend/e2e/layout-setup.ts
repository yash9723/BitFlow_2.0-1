/**
 * e2e/layout-setup.ts — run by e2e/layout.spec.ts against the e2e database. Usage: npx tsx e2e/layout-setup.ts <stamp>
 * makes two signed-in learners, the second with today's layouts used up, and prints { token, full };
 * npx tsx e2e/layout-setup.ts <stamp> count  prints how many layouts this month's counter holds, and the first learner's today.
 * npx tsx e2e/layout-setup.ts <stamp> minor  makes the first learner 14.
 * npx tsx e2e/layout-setup.ts <stamp> hide <tile>  has three people report a tile, and makes the second learner staff.
 */
import { prisma } from "@/lib/prisma";
import { DAILY_LAYOUTS } from "@/lib/layout-start";
import { CONSENT_VERSION } from "@/lib/privacy";

(async () => {
  const [stamp, cmd] = process.argv.slice(2), dayKey = (id: string) => `layout-day:user:${id}`;
  if (cmd === "count") {
    const month = await prisma.pageView.aggregate({ _sum: { count: true }, where: { path: "/events#layout", day: { startsWith: new Date().toISOString().slice(0, 7) } } });
    const me = await prisma.user.findUniqueOrThrow({ where: { username: `layout_${stamp}` }, select: { id: true } });
    console.log(JSON.stringify({ month: month._sum.count ?? 0, mine: (await prisma.rateLimit.findUnique({ where: { key: dayKey(me.id) } }))?.count ?? 0 }));
  } else if (cmd === "hide") {
    for (let i = 0; i < 3; i++) await prisma.user.create({ data: { username: `layout_${stamp}_r${i}`, password: "none", birthYear: 1995, birthMonth: 1, consentVersion: CONSENT_VERSION, consentAt: new Date(), contentReports: { create: { kind: "tile", ref: process.argv[4] } } } });
    await prisma.user.update({ where: { username: `layout_${stamp}_b` }, data: { role: "ADMIN" } });
    console.log("{}");
  } else if (cmd === "minor") {
    await prisma.user.update({ where: { username: `layout_${stamp}` }, data: { birthYear: new Date().getFullYear() - 14 } });
    console.log("{}");
  } else {
    const person = async (username: string) => {
      const token = `e2e-${username}-${Math.random().toString(36).slice(2)}`;
      const u = await prisma.user.create({ data: { username, password: "none", birthYear: 1995, birthMonth: 1, consentVersion: CONSENT_VERSION, consentAt: new Date(), sessions: { create: { token, expiresAt: new Date(Date.now() + 3_600_000) } } } });
      return { token, id: u.id };
    };
    const a = await person(`layout_${stamp}`), b = await person(`layout_${stamp}_b`);
    await prisma.rateLimit.create({ data: { key: dayKey(b.id), count: DAILY_LAYOUTS, resetAt: new Date(Date.now() + 3_600_000) } });
    console.log(JSON.stringify({ token: a.token, full: b.token }));
  }
  await prisma.$disconnect();
})().catch((err) => { console.error(err); process.exit(1); });
