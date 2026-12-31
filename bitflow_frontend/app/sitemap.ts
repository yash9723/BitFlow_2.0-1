/**
 * app/sitemap.ts — /sitemap.xml: the public pages search engines should index.
 * Pages behind sign-in are left out (they are noindex: lib/site.ts GATED).
 *
 * No lastmod or changefreq: we have no real per-page modification dates, and search engines
 * ignore (or distrust a site for) a lastmod that is just "now". Priority is a hint only.
 */

import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";
import { problemIndex } from "@/lib/problem-index";
import { publicRead } from "@/lib/public-cache";
import { SITE_URL } from "@/lib/site";
import { CASES as CASES_OF_FAB } from "@/lib/fab/cases";
import { TASKS } from "@/lib/firmware/tasks";
import { TASKS as SCRIPTS } from "@/lib/scripts/tasks";
import { CIRCUITS } from "@/lib/analog/circuits";
import { STUDIO_TOOLS } from "@/lib/studio/tools";
import { LESSONS } from "@/lib/lab/lessons";
import { ACADEMY_TOPIC_META } from "@/lib/academy-meta";
import { ARTICLES } from "@/lib/articles";
import { CHAPTERS } from "@/content/guide";
import { CASES } from "@/lib/bugs/cases";
import { CHALLENGES } from "@/lib/studio/circuit-challenges";
import { PRIVACY_SELECT } from "@/lib/privacy";
import { ownerShown, repoPath } from "@/lib/repo";
import { hiddenRefs } from "@/lib/repo-server";

const SITEMAP_PAGES: [path: string, priority: number][] = [
  ["/", 1], ["/announcements", 0.7], ["/about", 0.8], ["/socials", 0.5], ["/studio", 0.8], ["/lab", 0.9], ["/lab/bench", 0.8], ["/lab/credits", 0.3],
  ...LESSONS.map((l): [string, number] => [`/lab/${l.slug}`, 0.7]),
  ["/academy", 0.9], ["/academy/roadmap", 0.6],
  ...ACADEMY_TOPIC_META.map((t): [string, number] => [`/academy/${t.slug}`, 0.8]),
  ["/guide", 0.8], ["/guide/reference", 0.7], ...CHAPTERS.map((c): [string, number] => [`/guide/${c.slug}`, 0.7]),
  ["/articles", 0.8], ...ARTICLES.map((a): [string, number] => [`/articles/${a.slug}`, 0.7]),
  ["/leaderboard", 0.6], ["/problems", 0.8], ["/sandbox", 0.9], ["/compare", 0.8], ["/privacy", 0.3], ["/terms", 0.3], ["/contact", 0.4], ["/flash", 0.7], ["/explore", 0.6], ["/heist", 0.7], ["/famous-bugs", 0.9], ["/catch", 0.9], ["/fab", 0.9], ["/firmware", 0.9], ["/analog", 0.9], ...CIRCUITS.map((c): [string, number] => [`/analog/${c.id}`, 0.7]), ["/scripts", 0.9], ...SCRIPTS.map((t): [string, number] => [`/scripts/${t.id}`, 0.6]), ...TASKS.map((t): [string, number] => [`/firmware/${t.id}`, 0.6]), ...CASES_OF_FAB.map((c): [string, number] => [`/fab/case/${c.id}`, 0.6]), ...CASES.map((c): [string, number] => [`/famous-bugs/${c.slug}`, 0.9]), ["/core/teach", 0.8], ["/chip/how", 0.8],
  ...STUDIO_TOOLS.map((t): [string, number] => [t.href, 0.7]),
  ...CHALLENGES.map((c): [string, number] => [`/studio/challenges/${c.id}`, 0.5]),
];

// Read at request time so new problems appear without a deploy.
export const dynamic = "force-dynamic";

/** Problems a visitor can read: live, in the main path (Arena has its own pages), not a "find the bug" follow-up. */
async function problemPaths(): Promise<[string, number][]> {
  try {
    const rows = (await problemIndex()).filter((q) => !q.archived && !q.unlockAfter && q.learningLevel !== "Arena");
    return rows.map((r): [string, number] => [`/problems/${r.slug}`, 0.6]);
  } catch {
    return [];   // no database (a build, a test): the rest of the sitemap still works
  }
}

/**
 * Public profiles and their repos whose owners let search engines list them (User.indexable): adults, not
 * banned, not hidden by reports (lib/repo-server.ts). ponytail: capped at 5000 users; split the sitemap past that.
 */
async function communityPaths(): Promise<[string, number][]> {
  try {
    const [users, hiddenUsers, hiddenDesigns] = await Promise.all([
      prisma.user.findMany({
        where: { publicProfile: true, indexable: true, bannedAt: null }, take: 5000, orderBy: { createdAt: "asc" },
        select: { id: true, username: true, publicProfile: true, bannedAt: true, ...PRIVACY_SELECT,
                  sharedDesigns: { where: { public: true, removedAt: null, slug: { not: null }, publishedAt: { not: null } }, select: { id: true, slug: true } } },
      }),
      hiddenRefs("user"), hiddenRefs("design"),
    ]);
    return users.filter((u) => ownerShown(u) && !hiddenUsers.has(u.id)).flatMap((u): [string, number][] => [
      [`/u/${encodeURIComponent(u.username)}`, 0.4],
      ...u.sharedDesigns.filter((d) => !hiddenDesigns.has(d.id)).map((d): [string, number] => [repoPath(encodeURIComponent(u.username), d.slug!), 0.4]),
    ]);
  } catch {
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages = [...SITEMAP_PAGES, ...(await problemPaths()), ...(await publicRead("people", ["sitemap"], communityPaths))];
  return pages.map(([path, priority]) => ({ url: `${SITE_URL}${path}`, priority }));
}
