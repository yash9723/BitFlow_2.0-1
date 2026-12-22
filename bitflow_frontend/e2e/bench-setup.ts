/** e2e/bench-setup.ts — run by e2e/bench.spec.ts against the e2e database: two people with a token each, the second one without the bench scope. Prints { name, token, plain }. Usage: npx tsx e2e/bench-setup.ts <stamp> */
import { hashToken, newToken, tokenPrefix } from "@/lib/api-tokens";
import { prisma } from "@/lib/prisma";
import { CONSENT_VERSION } from "@/lib/privacy";

(async () => {
  const person = async (username: string, scopes: string) => {
    const token = newToken();
    await prisma.user.create({ data: { username, password: "none", birthMonth: 1, birthYear: 1990, consentVersion: CONSENT_VERSION, consentAt: new Date(), apiTokens: { create: { name: "e2e", hash: hashToken(token), prefix: tokenPrefix(token), scopes } } } });
    return token;
  };
  const name = `bench_${process.argv[2]}`;
  console.log(JSON.stringify({ name, token: await person(name, "bench"), plain: await person(`${name}_b`, "checks") }));
  await prisma.$disconnect();
})().catch((err) => { console.error(err); process.exit(1); });
