/**
 * e2e/sumo-setup.ts — run by e2e/sumo.spec.ts against the e2e database: five learners with a robot in Feather (BitFlow's own
 * gates under other names; the last learner is 15), and a signed-in visitor with none. Fights every pair, as an entry would.
 * Prints { token, ids }. Usage: npx tsx e2e/sumo-setup.ts <stamp>
 */
import { prisma } from "@/lib/prisma";
import { CONSENT_VERSION } from "@/lib/privacy";
import { HOUSE } from "@/lib/sumo/house";
import { RULES } from "@/lib/sumo/ring";
import { match, robotFrom, unpackNet } from "@/lib/sumo/robot";
import { playMissing } from "@/lib/sumo/server";

(async () => {
  const stamp = process.argv[2], token = `e2e-sumo-${stamp}-${Math.random().toString(36).slice(2)}`, light = HOUSE.filter((h) => h.weight <= 100), ids: string[] = [];
  const person = (name: string, birthYear: number, signedIn = false) => prisma.user.create({ data: {
    username: `${name}_${stamp}`, password: "none", birthYear, birthMonth: 1, consentVersion: CONSENT_VERSION, consentAt: new Date(), ...(birthYear > 2005 ? { guardianStatus: "granted" } : {}),
    ...(signedIn ? { sessions: { create: { token, expiresAt: new Date(Date.now() + 3_600_000) } } } : {}),
  } });
  const robot = (net: string) => { const r = robotFrom(unpackNet(net)); if (!r.ok) throw new Error(r.error); return r.robot; };
  for (let i = 0; i < 5; i++) {
    const h = light[i % light.length], r = robot(h.net), u = await person(`sumo${i}`, i === 4 ? new Date().getFullYear() - 15 : 1995);
    const house = Object.fromEntries(HOUSE.filter((x) => x.kind === "feather").map((x) => [x.id, match(r, robot(x.net))]));
    ids.push((await prisma.sumoBot.create({ data: { userId: u.id, rules: RULES, kind: "feather", code: `// secret ${stamp}`, codeHash: `${stamp}${i}`, net: h.net, gates: h.gates, ffs: h.ffs, weight: h.weight, house: JSON.stringify(house) } })).id);
  }
  await person("sumome", 1995, true);
  const fought = await playMissing("feather");
  if (await playMissing("feather")) throw new Error("a pair was fought twice");
  console.log(JSON.stringify({ token, ids, fought }));
  await prisma.$disconnect();
})().catch((err) => { console.error(err); process.exit(1); });
