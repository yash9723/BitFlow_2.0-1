/**
 * /explore — repos and shared designs their owners chose to list (SharedDesign.public, set on /s/[id]).
 * Most forked first, most starred (?sort=stars), trending (?sort=trending: stars in the last TRENDING_DAYS, banned
 * users' stars left out) or newest (?sort=new); ?topic= filters by a repo topic and ?q=
 * searches titles and descriptions. A banned owner's work and anything hidden by reports is left out
 * (lib/repo-server.ts). Under-18s appear as "Student xxxx" (lib/privacy.ts).
 */

import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";
import SiteHeader from "@/components/SiteHeader";
import { PRIVACY_SELECT, publicName } from "@/lib/privacy";
import { avatarFor, encodeAvatar } from "@/lib/avatar";
import Avatar from "@/components/Avatar";
import { shareHref } from "@/components/SharedDesignView";
import { TOPIC_RE, isRepo, ownerShown, parseTopics } from "@/lib/repo";
import { hiddenRefs } from "@/lib/repo-server";
import { TRENDING_DAYS } from "@/lib/social";

export const dynamic = "force-dynamic";
export const metadata = { title: "Explore shared designs", description: "Verilog, VHDL and circuit designs shared by BitFlow learners: open, run and fork them." };

const PAGE = 60;
const LANG: Record<string, string> = { verilog: "Verilog", vhdl: "VHDL" };
type Sort = "forks" | "stars" | "trending" | "new";
const SORTS: Sort[] = ["forks", "stars", "trending", "new"];

/** Repo id -> stars in the last TRENDING_DAYS, most first. */
async function trending(): Promise<Map<string, number>> {
  const rows = await prisma.star.groupBy({
    by: ["ref"], where: { kind: "repo", createdAt: { gte: new Date(Date.now() - TRENDING_DAYS * 86_400_000) }, user: { bannedAt: null } },
    _count: { ref: true }, orderBy: { _count: { ref: "desc" } }, take: 500,
  });
  return new Map(rows.map((r) => [r.ref, r._count.ref]));
}

export default async function ExplorePage({ searchParams }: { searchParams: { sort?: string; topic?: string; q?: string } }) {
  const sort: Sort = SORTS.includes(searchParams.sort as Sort) ? searchParams.sort as Sort : "forks";
  const trend = sort === "trending" ? await trending() : null;
  const topic = searchParams.topic && TOPIC_RE.test(searchParams.topic) ? searchParams.topic : null;
  const q = (searchParams.q ?? "").trim().toLowerCase().slice(0, 60);
  const [rows, me, hiddenDesigns, hiddenUsers] = await Promise.all([
    prisma.sharedDesign.findMany({
      // topics is a JSON list: match the quoted topic so "alu" doesn't match "alu-8bit"
      where: { public: true, owner: { bannedAt: null }, ...(topic ? { topics: { contains: `"${topic}"` } } : {}), ...(trend ? { id: { in: Array.from(trend.keys()) } } : {}) },
      orderBy: sort === "new" ? [{ updatedAt: "desc" }] : sort === "stars" ? [{ stars: "desc" }, { updatedAt: "desc" }] : [{ forks: "desc" }, { updatedAt: "desc" }],
      // ponytail: search filters the newest 500 in memory (Postgres `contains` is case-sensitive, sqlite's isn't); use full-text search past that
      take: q ? 500 : PAGE * 2,
      select: { id: true, title: true, kind: true, designLang: true, tbLang: true, forks: true, stars: true, updatedAt: true,
                public: true, slug: true, description: true, topics: true, publishedAt: true,
                owner: { select: { id: true, username: true, avatar: true, publicProfile: true, bannedAt: true, ...PRIVACY_SELECT } } },
    }),
    getSessionUser(),
    hiddenRefs("design"),
    hiddenRefs("user"),
  ]);
  const designs = rows
    .filter((d) => !hiddenDesigns.has(d.id) && !hiddenUsers.has(d.owner.id))
    .filter((d) => !q || d.title.toLowerCase().includes(q) || (d.description ?? "").toLowerCase().includes(q) || (d.slug ?? "").includes(q))
    .filter((d) => !trend || isRepo(d))
    .sort((a, b) => (trend ? (trend.get(b.id) ?? 0) - (trend.get(a.id) ?? 0) : 0))
    .slice(0, PAGE);
  const link = (p: { sort?: Sort; topic?: string | null }) => {
    const u = new URLSearchParams();
    const s = p.sort ?? sort, t = "topic" in p ? p.topic : topic;
    if (s !== "forks") u.set("sort", s);
    if (t) u.set("topic", t);
    if (q) u.set("q", q);
    return `/explore${u.toString() ? `?${u}` : ""}`;
  };
  const tab = (on: boolean) => `px-3 py-1 rounded-md text-[11px] font-mono ${on ? "bg-phosphor/15 text-phosphor" : "text-dim hover:text-pale"}`;

  return (
    <div className="min-h-screen bg-void text-bright">
      <SiteHeader />
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-[10px] uppercase tracking-[0.18em] text-phosphor">Community</div>
            <h1 className="font-serif text-3xl">Explore shared designs</h1>
            <p className="text-[12px] text-dim mt-1">Open one to read it, run it, or fork it into your own projects. Share yours from the Sandbox, then publish it as a repo.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <form action="/explore" className="flex items-center gap-1">
              {sort !== "forks" && <input type="hidden" name="sort" value={sort} />}
              {topic && <input type="hidden" name="topic" value={topic} />}
              <input name="q" defaultValue={q} placeholder="Search designs" aria-label="Search designs"
                     className="w-44 rounded-md border border-rim bg-pit px-2 py-1 text-[11px] font-mono text-bright" />
            </form>
            <nav className="flex gap-1" aria-label="Sort">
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
          <p className="text-[13px] text-dim">{topic || q ? "Nothing matches." : <>Nothing listed yet. Share a design from the Sandbox, then tick &quot;Listed on Explore&quot; on its page.</>}</p>
        ) : (
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {designs.map((d) => {
              const repo = isRepo(d) && ownerShown(d.owner);
              const topics = repo ? parseTopics(d.topics) : [];
              return (
                <li key={d.id} className="relative h-full rounded-lg border border-rim bg-shaft p-4 hover:border-phosphor/50 transition-colors">
                  <div className="text-[10px] uppercase tracking-[0.14em] text-phosphor">
                    {repo ? "Repo · " : ""}{d.kind === "circuit" ? "Circuit" : (LANG[d.designLang] ?? d.designLang) + (d.tbLang === "python" ? " · cocotb" : "")}
                  </div>
                  <Link href={shareHref(d)} className="mt-1 block font-semibold break-words after:absolute after:inset-0">{repo ? `${d.owner.username}/${d.slug}` : d.title}</Link>
                  {repo && d.description && <p className="mt-1 text-[11.5px] text-ghost line-clamp-2">{d.description}</p>}
                  {topics.length > 0 && (
                    <div className="relative z-10 mt-2 flex flex-wrap gap-1">
                      {topics.map((t) => <Link key={t} href={link({ topic: t })} className="px-1.5 py-0.5 rounded-full border border-phosphor/30 text-[9.5px] font-mono text-phosphor hover:bg-phosphor/10">{t}</Link>)}
                    </div>
                  )}
                  <div className="mt-2 text-[11px] text-dim font-mono flex items-center gap-1.5">
                    <Avatar value={encodeAvatar(avatarFor(d.owner, me?.id))} seed={d.owner.username} size={16} />
                    {publicName(d.owner, me?.id)} · {d.updatedAt.toISOString().slice(0, 10)}
                    {repo && d.stars > 0 ? ` · ★ ${d.stars}` : ""}{d.forks > 0 ? ` · ${d.forks} ${d.forks === 1 ? "fork" : "forks"}` : ""}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
