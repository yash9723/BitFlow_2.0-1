/**
 * e2e/wave-setup.ts — run by e2e/wave.spec.ts against the e2e database: a signed-in learner, today's Wave of the Day with its answer and
 * its whole output, and a line that fits everything a player can see but goes wrong later. Usage: npx tsx e2e/wave-setup.ts <stamp>
 */
import { prisma } from "@/lib/prisma";
import { CONSENT_VERSION } from "@/lib/privacy";
import { CYCLES } from "@/lib/wave/game";
import { GIVEN, PUZZLES, judge, puzzle, today } from "@/lib/wave/puzzles";

(async () => {
  const stamp = process.argv[2], token = `e2e-wave-${stamp}-${Math.random().toString(36).slice(2)}`, n = today(), p = puzzle(n), [kind, answer, par] = PUZZLES[(n - 1) % PUZZLES.length];
  const done = judge(n, answer); if (!done.ok) throw new Error(done.error);
  // The answer, flipped for one combination of inputs that first turns up after what's shown.
  const at = (t: number) => [...p.inputs.map((i) => `${i.name} == ${i.wave[t]}`), ...(kind === "reg" ? [`y == ${done.y[t]}`] : [])].join(" & ");
  const wrong = Array.from({ length: CYCLES - GIVEN }, (_, i) => `(${answer}) ^ (${at(i + GIVEN)})`).find((l) => { const v = judge(n, l); return v.ok && v.right >= GIVEN && v.right < CYCLES - 1; });
  if (!wrong) throw new Error("no line that fits the start and goes wrong later");
  await prisma.user.create({ data: { username: `wave_${stamp}`, password: "none", birthYear: 1995, birthMonth: 1, consentVersion: CONSENT_VERSION, consentAt: new Date(), sessions: { create: { token, expiresAt: new Date(Date.now() + 3_600_000) } } } });
  console.log(JSON.stringify({ token, n, answer, par, y: done.y, wrong }));
  await prisma.$disconnect();
})().catch((err) => { console.error(err); process.exit(1); });
