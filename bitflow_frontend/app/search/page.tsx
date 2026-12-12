/**
 * /search — find people, projects and IP blocks (lib/search-server.ts). ?tab=people|projects|ip, ?q=, ?sort=,
 * ?topic=, ?from= (paging). With no query the People tab is the community directory: most followed, newest or top XP,
 * filtered by a topic of their public repos. Only people whose profile is public are listed: never under-18s,
 * banned accounts or profiles hidden by reports (lib/search.ts listable).
 */
import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import UserFace from "@/components/UserFace";
import UserLink from "@/components/UserLink";
import FollowButton from "@/components/FollowButton";
import ProjectCard from "@/components/ProjectCard";
import IpBadges from "@/components/IpBadges";
import { getSessionUser } from "@/lib/auth-utils";
import { repoPath } from "@/lib/repo";
import type { Badge } from "@/lib/ip";
import { SEARCH_PAGE, asOffset, asPeopleSort, asTab, cleanQuery, type PeopleSort, type SearchTab } from "@/lib/search";
import { PROJECT_SORTS, popularTopics, searchIp, searchPeople, searchProjects, type ProjectSort } from "@/lib/search-server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Search people and projects",
  description: "Find BitFlow learners, their hardware design repos and verified IP blocks.",
  robots: { index: false, follow: true },   // bios of people who opted out of search engines (User.indexable) show here
};

const TABS: [SearchTab, string][] = [["people", "People"], ["projects", "Projects"], ["ip", "IP blocks"]];
const PEOPLE_SORT_LABEL: Record<PeopleSort, string> = { followers: "Most followed", new: "Newest", xp: "Top XP" };
const PROJECT_SORT_LABEL: Record<ProjectSort, string> = { stars: "Most starred", forks: "Most forked", trending: "Trending", new: "Newest" };

type Params = { tab?: string; q?: string; sort?: string; topic?: string; from?: string };

export default async function SearchPage({ searchParams }: { searchParams: Params }) {
  const tab = asTab(searchParams.tab);
  const q = cleanQuery(searchParams.q);
  const offset = asOffset(searchParams.from);
  const topic = searchParams.topic ?? null;
  const me = await getSessionUser();

  const href = (p: Partial<Params>) => {
    const u = new URLSearchParams();
    const next = { tab, q, ...p };
    if (next.tab && next.tab !== "people") u.set("tab", next.tab);
    if (next.q) u.set("q", next.q);
    if (p.tab === undefined) {                          // sort and topic belong to the current tab
      const s = "sort" in p ? p.sort : searchParams.sort, t = "topic" in p ? p.topic : topic;
      if (s) u.set("sort", s);
      if (t) u.set("topic", t);
    }
    if (p.from) u.set("from", p.from);
    return `/search${u.toString() ? `?${u}` : ""}`;
  };
  const chip = (on: boolean) => `px-2.5 py-1 rounded-md text-[12px] transition-colors ${on ? "bg-void text-bright ring-1 ring-rim" : "text-ghost hover:text-bright"}`;

  let body: React.ReactNode;
  let next: number | null = null;
  let total = 0;
  if (tab === "people") {
    const sort = asPeopleSort(searchParams.sort);
    const [r, topics] = await Promise.all([searchPeople({ q, sort, topic, offset, viewerId: me?.id }), popularTopics()]);
    next = r.next; total = r.total;
    body = (
      <>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <nav className="inline-flex flex-wrap gap-0.5 rounded-lg border border-rim bg-pit/40 p-0.5" aria-label="Sort people">
            {(Object.keys(PEOPLE_SORT_LABEL) as PeopleSort[]).map((s) => <Link key={s} href={href({ sort: s })} className={chip(sort === s)}>{PEOPLE_SORT_LABEL[s]}</Link>)}
          </nav>
          {topics.length > 0 && (
            <div className="flex flex-wrap items-center gap-1" aria-label="Builds with">
              <span className="text-[10px] uppercase tracking-[0.14em] text-dim mr-1">Builds with</span>
              {topics.map((t) => (
                <Link key={t} href={href({ topic: t === topic ? undefined : t })} aria-pressed={t === topic}
                      className={`px-1.5 py-0.5 rounded-full border text-[10px] font-mono ${t === topic ? "border-phosphor bg-phosphor/15 text-phosphor" : "border-phosphor/30 text-phosphor/80 hover:bg-phosphor/10"}`}>{t}</Link>
              ))}
            </div>
          )}
        </div>
        {r.items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-rim px-6 py-10 text-center space-y-2">
            <p className="text-[14px] text-pale">{q || topic ? "Nobody matches. Only public profiles can be found." : "No public profiles yet."}</p>
            <p className="text-[13px] text-ghost">Try <Link href="/explore" className="text-phosphor hover:underline">exploring shared designs</Link> and follow the people who made them.</p>
          </div>
        ) : (
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {r.items.map((u) => (
              <li key={u.username} className="flex flex-col rounded-xl border border-rim bg-pit/40 p-4 hover:border-phosphor/40 transition-colors">
                <div className="flex items-center gap-3">
                  <UserFace photo={u.photo} avatar={u.avatar} seed={u.username} size={52} />
                  <div className="min-w-0">
                    <UserLink username={u.username} className="block text-[15px] font-semibold truncate hover:text-phosphor" />
                    <dl className="mt-1 flex gap-4 font-mono text-[11.5px]">
                      <div><dt className="sr-only">Followers</dt><dd><span className="text-bright tabular-nums">{u.followers}</span> <span className="text-dim">{u.followers === 1 ? "follower" : "followers"}</span></dd></div>
                      <div><dt className="sr-only">XP</dt><dd><span className="text-bright tabular-nums">{u.xp.toLocaleString("en-US")}</span> <span className="text-dim">XP</span></dd></div>
                    </dl>
                  </div>
                </div>
                {u.status && <p className="mt-2 text-[11.5px] text-phosphor/90 truncate">{u.status}</p>}
                {u.bio && <p className="mt-2 text-[12px] text-pale line-clamp-2 break-words">{u.bio}</p>}
                {u.repos.length > 0 && (
                  <ul className="mt-3 space-y-1 border-t border-rim/70 pt-2 text-[12px] font-mono">
                    {u.repos.map((rp) => (
                      <li key={rp.slug} className="flex justify-between gap-2">
                        <Link href={repoPath(u.username, rp.slug)} className="truncate text-ghost hover:text-phosphor">{rp.slug}</Link>
                        {rp.stars > 0 && <span className="text-dim shrink-0">★ {rp.stars}</span>}
                      </li>
                    ))}
                  </ul>
                )}
                {me && me.username !== u.username && <div className="mt-auto pt-3"><FollowButton username={u.username} following={u.following} /></div>}
              </li>
            ))}
          </ul>
        )}
      </>
    );
  } else if (tab === "projects") {
    const sort: ProjectSort = PROJECT_SORTS.includes(searchParams.sort as ProjectSort) ? searchParams.sort as ProjectSort : "stars";
    const r = await searchProjects({ q, sort, topic, offset });
    next = r.next; total = r.total;
    body = (
      <>
        <nav className="inline-flex flex-wrap gap-0.5 rounded-lg border border-rim bg-pit/40 p-0.5" aria-label="Sort projects">
          {(Object.keys(PROJECT_SORT_LABEL) as ProjectSort[]).map((s) => <Link key={s} href={href({ sort: s })} className={chip(sort === s)}>{PROJECT_SORT_LABEL[s]}</Link>)}
        </nav>
        {r.topic && <p className="text-[12px] text-dim">Topic <span className="text-phosphor font-mono">{r.topic}</span> · <Link href={href({ topic: undefined })} className="text-phosphor hover:underline">clear</Link></p>}
        {r.items.length === 0 ? <p className="text-[13px] text-dim">Nothing matches.</p> : (
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {r.items.map((d) => <ProjectCard key={d.id} d={d} viewerId={me?.id} topicHref={(t) => href({ topic: t })} />)}
          </ul>
        )}
      </>
    );
  } else {
    const r = await searchIp({ q, offset });
    next = r.next; total = r.total;
    body = r.items.length === 0 ? <p className="text-[13px] text-dim">Nothing matches.</p> : (
      <ul className="grid gap-3 sm:grid-cols-2">
        {r.items.map((b) => (
          <li key={b.name} className="rounded-xl border border-rim bg-pit/40 p-4 space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <Link href={`/ip/${b.name}`} className="font-mono text-[15px] text-info hover:underline">{b.name}</Link>
              <span className="font-mono text-[11px] text-dim">{b.version} · {b.license}</span>
            </div>
            <p className="text-[12px] text-ghost">{b.description}</p>
            <IpBadges badges={b.badges as Badge[]} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="min-h-screen bg-void text-bright">
      <SiteHeader />
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-16 space-y-6">
        <div>
          <p className="font-term text-[11px] uppercase tracking-[0.2em] text-dim">Community</p>
          <h1 className="mt-2 font-serif text-[36px] sm:text-[44px] leading-[1.08]">{q ? <>Results for <span className="text-phosphor">{q}</span></> : tab === "people" ? "People building hardware" : "Search"}</h1>
        </div>
        <form action="/search" role="search" className="flex gap-2 max-w-2xl">
          {tab !== "people" && <input type="hidden" name="tab" value={tab} />}
          <input name="q" defaultValue={q} placeholder="Search people and projects" aria-label="Search"
                 className="flex-1 min-w-0 rounded-lg border border-rim bg-pit px-3 py-2 text-[14px] text-bright placeholder:text-dim focus:border-phosphor/60 outline-none" />
          <button className="px-4 rounded-lg border border-phosphor/60 text-phosphor text-[12px] font-mono hover:bg-phosphor/10">Search</button>
        </form>
        <nav className="flex gap-1 border-b border-rim" aria-label="Search in">
          {TABS.map(([t, label]) => (
            <Link key={t} href={href({ tab: t })} aria-current={tab === t ? "page" : undefined}
                  className={`px-3 py-2 -mb-px border-b-2 text-[13px] ${tab === t ? "border-phosphor text-bright" : "border-transparent text-dim hover:text-pale"}`}>{label}</Link>
          ))}
          <span className="ml-auto self-center text-[11px] font-mono text-dim">{total === 0 ? "" : total >= 500 ? "500+" : total} {total === 1 ? "result" : total ? "results" : ""}</span>
        </nav>
        {body}
        {(offset > 0 || next) && (
          <nav className="flex justify-between text-[12px] font-mono" aria-label="Pages">
            {offset > 0 ? <Link href={href({ from: String(Math.max(0, offset - SEARCH_PAGE)) })} className="text-phosphor hover:underline">← Previous</Link> : <span />}
            {next && <Link href={href({ from: String(next) })} className="text-phosphor hover:underline">More →</Link>}
          </nav>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
