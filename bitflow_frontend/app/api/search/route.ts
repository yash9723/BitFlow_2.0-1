/**
 * GET /api/search?tab=people|projects|ip|quick&q=&sort=&topic=&from= — community search as JSON (lib/search-server.ts).
 * `quick` is the Ctrl+K palette's: the top 5 people and 5 projects for `q`. Public; rate-limited per client.
 * Only people whose profile is shown are returned (never under-18s, private or banned accounts).
 */
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth-utils";
import { rateLimit } from "@/lib/rate-limit";
import { asOffset, asPeopleSort, cleanQuery } from "@/lib/search";
import { PROJECT_SORTS, searchIp, searchPeople, searchProjects, type ProjectSort } from "@/lib/search-server";
import { isRepo, ownerShown } from "@/lib/repo";
import { shareHref } from "@/components/SharedDesignView";

export const dynamic = "force-dynamic";

const project = (d: Awaited<ReturnType<typeof searchProjects>>["items"][number]) => {
  const repo = isRepo(d) && ownerShown(d.owner);
  return { title: repo ? `${d.owner.username}/${d.slug}` : d.title, href: shareHref(d), description: repo ? d.description : null, stars: d.stars, forks: d.forks };
};

export async function GET(request: Request) {
  const { success } = await rateLimit(request, { limit: 90, anonymousLimit: 900, windowMs: 60_000, prefix: "search" });
  if (!success) return NextResponse.json({ error: "Too many searches. Wait a minute." }, { status: 429 });
  const p = new URL(request.url).searchParams;
  const q = cleanQuery(p.get("q"));
  const tab = p.get("tab");
  const offset = asOffset(p.get("from"));

  if (tab === "quick") {
    if (q.length < 2) return NextResponse.json({ people: [], projects: [] });
    const [people, projects] = await Promise.all([
      searchPeople({ q, sort: "followers", offset: 0 }),
      searchProjects({ q, sort: "stars", offset: 0 }),
    ]);
    return NextResponse.json({
      people: people.items.slice(0, 5).map((u) => ({ username: u.username, bio: u.bio })),
      projects: projects.items.slice(0, 5).map(project),
    });
  }
  if (tab === "projects") {
    const sort = PROJECT_SORTS.includes(p.get("sort") as ProjectSort) ? p.get("sort") as ProjectSort : "stars";
    const r = await searchProjects({ q, sort, topic: p.get("topic"), offset });
    return NextResponse.json({ items: r.items.map(project), next: r.next, total: r.total });
  }
  if (tab === "ip") return NextResponse.json(await searchIp({ q, offset }));
  const me = await getSessionUser();
  return NextResponse.json(await searchPeople({ q, sort: asPeopleSort(p.get("sort")), topic: p.get("topic"), offset, viewerId: me?.id }));
}
