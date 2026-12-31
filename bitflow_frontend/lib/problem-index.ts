/** lib/problem-index.ts — the problem list and the texts a guest may read, from the cache (lib/public-cache.ts). */
import { prisma } from "@/lib/prisma";
import { publicRead } from "@/lib/public-cache";

/** Every problem's list facts in path order, archived ones included. The same for everyone, so visitors read it from the cache. */
export const problemIndex = () => publicRead("questions", ["index"], () => prisma.question.findMany({
  orderBy: { orderIndex: "asc" },
  select: {
    id: true, slug: true, title: true, difficulty: true, category: true, tags: true, learningLevel: true, orderIndex: true,
    moduleId: true, xpReward: true, problemType: true, archived: true, unlockAfter: true,
  },
}));

/** What a guest may read of every problem that is live and not a "find the bug" one. One entry for all: a crawler going through them wakes the database once. */
const guestTexts = () => publicRead("questions", ["guest-texts"], async () => Object.fromEntries((await prisma.question.findMany({
  where: { archived: false, unlockAfter: null }, select: { slug: true, statement: true, constraints: true, examples: true },
})).map(({ slug, ...text }) => [slug, text])));
export async function guestProblem(slug: string) {
  const [index, texts] = await Promise.all([problemIndex(), guestTexts()]);
  const q = index.find((p) => p.slug === slug);
  return q ? { ...q, text: Object.hasOwn(texts, slug) ? texts[slug] : null } : null;
}
