/**
 * /explore — repos and shared designs their owners chose to list (SharedDesign.public, set on /s/[id]).
 * Most forked first, most starred (?sort=stars), trending (?sort=trending: stars in the last TRENDING_DAYS, banned
 * users' stars left out) or newest (?sort=new); ?topic= filters by a repo topic, ?q= searches titles, descriptions
 * and slugs, ?from= pages (lib/search-server.ts searchProjects, also behind /search?tab=projects). A banned owner's
 * work and anything hidden by reports is left out (lib/repo-server.ts). Under-18s appear as "Student xxxx" (lib/privacy.ts).
 */

import Link from "next/link";
import { getSessionUser } from "@/lib/auth-utils";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import ProjectCard from "@/components/ProjectCard";
import { PROJECT_SORTS, searchProjects, type ProjectSort } from "@/lib/search-server";
import { SEARCH_PAGE, asOffset, cleanQuery } from "@/lib/search";

export const dynamic = "force-dynamic";
export const metadata = { title: "Explore shared designs", description: "Verilog, VHDL and circuit designs shared by BitFlow learners: open, run and fork them." };

type Sort = ProjectSort;

export default async function ExplorePage({ searchParams }: { searchParams: { sort?: string; topic?: string; q?: string; from?: string } }) {
  const sort: Sort = PROJECT_SORTS.includes(searchParams.sort as Sort) ? searchParams.sort as Sort : "forks";
  const q = cleanQuery(searchParams.q);
  const offset = asOffset(searchParams.from);
  const [found, me] = await Promise.all([
    searchProjects({ q, sort, topic: searchParams.topic, offset }),
    getSessionUser(),
  ]);
  const topic = found.topic;
  const designs = found.items;
  const link = (p: { sort?: Sort; topic?: string | null; from?: number }) => {
    const u = new URLSearchParams();
    const s = p.sort ?? sort, t = "topic" in p ? p.topic : topic;
    if (s !== "forks") u.set("sort", s);
    if (t) u.set("topic", t);
    if (q) u.set("q", q);
    if (p.from) u.set("from", String(p.from));
    return `/explore${u.toString() ? `?${u}` : ""}`;
  };
  const tab = (on: boolean) => `px-2.5 py-1 rounded-md text-[12px] transition-colors ${on ? "bg-void text-bright ring-1 ring-rim" : "text-ghost hover:text-bright"}`;

  return (
    <div className="min-h-screen bg-void text-bright">
      <SiteHeader />
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-16 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-term text-[11px] uppercase tracking-[0.2em] text-dim">Community</p>
            <h1 className="mt-2 font-serif text-[36px] sm:text-[44px] leading-[1.08]">Explore shared designs</h1>
            <p className="text-[14px] text-ghost mt-2 max-w-[60ch]">Open one to read it, run it, or fork it into your own projects. Share yours from the Sandbox, then publish it as a repo.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <form action="/explore" className="flex items-center gap-1">
              {sort !== "forks" && <input type="hidden" name="sort" value={sort} />}
              {topic && <input type="hidden" name="topic" value={topic} />}
              <input name="q" defaultValue={q} placeholder="Search designs" aria-label="Search designs"
                     className="w-52 rounded-md border border-rim bg-pit px-3 py-1.5 text-[13px] text-bright placeholder:text-dim focus:border-phosphor/60 outline-none" />
            </form>
            <nav className="inline-flex flex-wrap gap-0.5 rounded-lg border border-rim bg-pit/40 p-0.5" aria-label="Sort">
              <Link href={link({ sort: "forks" })} className={tab(sort === "forks")}>Most forked</Link>
              <Link href={link({ sort: "stars" })} className={tab(sort === "stars")}>Most starred</Link>
              <Link href={link({ sort: "trending" })} className={tab(sort === "trending")}>Trending</Link>
              <Link href={link({ sort: "new" })} className={tab(sort === "new")}>Newest</Link>
            </nav>
          </div>
        </div>
        {(topic || q) && (
          <p className="text-[12px] text-dim">
            {topic && <>Topic <span className="text-phosphor font-mono">{topic}</span> </>}
            {q && <>matching <span className="text-phosphor font-mono">&quot;{q}&quot;</span> </>}
            · <Link href="/explore" className="text-phosphor hover:underline">clear</Link>
          </p>
        )}
        {designs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-rim px-6 py-10 text-center text-[14px] text-pale">{topic || q ? "Nothing matches." : <>Nothing listed yet. Share a design from the Sandbox, then tick &quot;Listed on Explore&quot; on its page.</>}</div>
        ) : (
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {designs.map((d) => <ProjectCard key={d.id} d={d} viewerId={me?.id} topicHref={(t) => link({ topic: t })} />)}
          </ul>
        )}
        {(offset > 0 || found.next) && (
          <nav className="flex justify-between text-[12px] font-mono" aria-label="Pages">
            {offset > 0 ? <Link href={link({ from: Math.max(0, offset - SEARCH_PAGE) })} className="text-phosphor hover:underline">← Newer</Link> : <span />}
            {found.next && <Link href={link({ from: found.next })} className="text-phosphor hover:underline">More →</Link>}
          </nav>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
