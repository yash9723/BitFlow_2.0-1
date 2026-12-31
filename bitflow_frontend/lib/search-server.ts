/**
 * lib/search-server.ts — community search: people, projects (repos and listed designs) and IP blocks. Used by
 * /search, /explore, GET /api/search, GET /api/ip and the hover cards (GET /api/u/[username]/card).
 *
 * Who appears is the profile rule (lib/search.ts listable): public, adult, not banned, not hidden by reports.
 * Under-18s, private profiles and banned accounts are never returned, whatever the query.
 *
 * Text matching is LOWER(col) LIKE in raw SQL: Prisma's `contains` is case-sensitive on Postgres (Neon) and not on
 * sqlite (local, e2e); this SQL means the same on both.
 * ponytail: LIKE scans the table and the candidates are capped at CANDIDATES then sorted in memory. Fine at today's
 * size; past a few thousand users, move to Postgres pg_trgm / full-text indexes and SQL-side ordering.
 */
import { publicRead } from "@/lib/public-cache";
import { prisma } from "./prisma";
import { PRIVACY_SELECT, publicName } from "./privacy";
import { isRepo, parseTopics, TOPIC_RE } from "./repo";
import { hiddenRefs } from "./repo-server";
import { TRENDING_DAYS } from "./social";
import { compareSemver } from "./ip";
import { SEARCH_PAGE, likePattern, listable, type PeopleSort } from "./search";
import { encodeBanner, parseLook } from "./look";
import { photoUrl } from "./photo";

const CANDIDATES = 500;

const PERSON = {
  id: true, username: true, avatar: true, bio: true, look: true, photoAt: true, publicProfile: true, bannedAt: true, usernamePending: true, createdAt: true, ...PRIVACY_SELECT,
} as const;

/** Everyone returned here is listable, so an uploaded photo is shown. */
const face = (u: { username: string; photoAt: Date | null }) => (u.photoAt ? photoUrl(u.username, u.photoAt) : null);

const page = <T,>(all: T[], offset: number, size = SEARCH_PAGE) => ({
  items: all.slice(offset, offset + size),
  next: offset + size < all.length ? offset + size : null,
  total: all.length,
});

export type PersonResult = {
  username: string; avatar: string | null; photo: string | null; status: string | null; bio: string | null; followers: number; xp: number; joined: string;
  repos: { slug: string; title: string; stars: number }[]; following: boolean;
};

/** People whose profile is shown, matching `q` in username or bio, optionally owning a public repo with `topic`. */
export async function searchPeople(o: { q: string; sort: PeopleSort; topic?: string | null; offset: number; viewerId?: string | null }) {
  const topic = o.topic && TOPIC_RE.test(o.topic) ? o.topic : null;
  const ids = o.q
    ? (await prisma.$queryRaw<{ id: string }[]>`SELECT "id" FROM "User" WHERE "publicProfile" = ${true} AND "bannedAt" IS NULL AND (LOWER("username") LIKE ${likePattern(o.q)} OR LOWER(COALESCE("bio", '')) LIKE ${likePattern(o.q)}) LIMIT ${CANDIDATES * 2}`).map((r) => r.id)
    : null;
  const [rows, hidden] = await Promise.all([
    prisma.user.findMany({
      where: {
        publicProfile: true, bannedAt: null, usernamePending: false,
        ...(ids ? { id: { in: ids } } : {}),
        ...(topic ? { sharedDesigns: { some: { public: true, slug: { not: null }, publishedAt: { not: null }, topics: { contains: `"${topic}"` } } } } : {}),
      },
      orderBy: { createdAt: "desc" }, take: CANDIDATES, select: PERSON,
    }),
    hiddenRefs("user"),
  ]);
  const people = rows.filter((u) => listable(u, hidden));
  const pids = people.map((p) => p.id);
  const [followRows, xpRows] = await Promise.all([
    pids.length ? prisma.follow.groupBy({ by: ["followeeId"], where: { followeeId: { in: pids }, follower: { bannedAt: null } }, _count: { _all: true } }) : [],
    pids.length ? prisma.userXp.findMany({ where: { userId: { in: pids } }, select: { userId: true, totalXp: true } }) : [],
  ]);
  const followers = new Map(followRows.map((r) => [r.followeeId, r._count._all]));
  const xp = new Map(xpRows.map((r) => [r.userId, r.totalXp]));
  const exact = (u: { username: string }) => (o.q && u.username.toLowerCase() === o.q ? 1 : 0);
  people.sort((a, b) => exact(b) - exact(a) || (
    o.sort === "new" ? b.createdAt.getTime() - a.createdAt.getTime()
    : o.sort === "xp" ? (xp.get(b.id) ?? 0) - (xp.get(a.id) ?? 0)
    : (followers.get(b.id) ?? 0) - (followers.get(a.id) ?? 0) || (xp.get(b.id) ?? 0) - (xp.get(a.id) ?? 0)));
  const { items, next, total } = page(people, o.offset);

  const shownIds = items.map((p) => p.id);
  const [repoRows, hiddenDesigns, mine] = await Promise.all([
    shownIds.length ? prisma.sharedDesign.findMany({
      where: { removedAt: null, ownerId: { in: shownIds }, public: true, slug: { not: null }, publishedAt: { not: null } },
      orderBy: [{ stars: "desc" }, { updatedAt: "desc" }], take: 300,
      select: { id: true, ownerId: true, slug: true, title: true, stars: true },
    }) : [],
    hiddenRefs("design"),
    o.viewerId && shownIds.length ? prisma.follow.findMany({ where: { followerId: o.viewerId, followeeId: { in: shownIds } }, select: { followeeId: true } }) : [],
  ]);
  const following = new Set(mine.map((f) => f.followeeId));
  const reposOf = new Map<string, PersonResult["repos"]>();
  for (const r of repoRows) {
    if (hiddenDesigns.has(r.id)) continue;
    const list = reposOf.get(r.ownerId) ?? [];
    if (list.length < 3) list.push({ slug: r.slug!, title: r.title, stars: r.stars });
    reposOf.set(r.ownerId, list);
  }
  const results: PersonResult[] = items.map((p) => ({
    username: p.username, avatar: p.avatar, photo: face(p), status: parseLook(p.look).status, bio: p.bio, followers: followers.get(p.id) ?? 0, xp: xp.get(p.id) ?? 0,
    joined: p.createdAt.toISOString().slice(0, 10), repos: reposOf.get(p.id) ?? [], following: following.has(p.id),
  }));
  return { items: results, next, total };
}

export type ProjectSort = "forks" | "stars" | "trending" | "new";
export const PROJECT_SORTS: ProjectSort[] = ["forks", "stars", "trending", "new"];

/** Repo id -> stars in the last TRENDING_DAYS, most first (banned users' stars left out). */
async function trending(): Promise<Map<string, number>> {
  const rows = await prisma.star.groupBy({
    by: ["ref"], where: { kind: "repo", createdAt: { gte: new Date(Date.now() - TRENDING_DAYS * 86_400_000) }, user: { bannedAt: null } },
    _count: { ref: true }, orderBy: { _count: { ref: "desc" } }, take: CANDIDATES,
  });
  return new Map(rows.map((r) => [r.ref, r._count.ref]));
}

/**
 * Listed designs and repos (SharedDesign.public) matching `q` in title, description or slug, of owners not banned
 * and not hidden by reports. Trending keeps repos only, ordered by recent stars.
 */
type ProjectQuery = { q: string; sort: ProjectSort; topic?: string | null; offset: number };
/** Browsing comes from the cache (lib/public-cache.ts); a typed search or a made-up topic always asks the database. */
export const searchProjects = (o: ProjectQuery) =>
  o.q || o.topic ? projects(o) : publicRead("people", ["projects", o.sort, String(o.offset)], () => projects(o));
async function projects(o: ProjectQuery) {
  const topic = o.topic && TOPIC_RE.test(o.topic) ? o.topic : null;
  const trend = o.sort === "trending" ? await trending() : null;
  const ids = o.q
    ? (await prisma.$queryRaw<{ id: string }[]>`SELECT "id" FROM "SharedDesign" WHERE "public" = ${true} AND (LOWER("title") LIKE ${likePattern(o.q)} OR LOWER(COALESCE("description", '')) LIKE ${likePattern(o.q)} OR LOWER(COALESCE("slug", '')) LIKE ${likePattern(o.q)}) LIMIT ${CANDIDATES * 2}`).map((r) => r.id)
    : null;
  const idFilter = ids && trend ? ids.filter((id) => trend.has(id)) : ids ?? (trend ? Array.from(trend.keys()) : null);
  const [rows, hiddenDesigns, hiddenUsers] = await Promise.all([
    prisma.sharedDesign.findMany({
      // topics is a JSON list: match the quoted topic so "alu" doesn't match "alu-8bit"
      where: { removedAt: null, public: true, owner: { bannedAt: null }, ...(topic ? { topics: { contains: `"${topic}"` } } : {}), ...(idFilter ? { id: { in: idFilter } } : {}) },
      orderBy: o.sort === "new" ? [{ updatedAt: "desc" }] : o.sort === "stars" ? [{ stars: "desc" }, { updatedAt: "desc" }] : [{ forks: "desc" }, { updatedAt: "desc" }],
      take: CANDIDATES,
      select: { id: true, title: true, kind: true, designLang: true, tbLang: true, forks: true, stars: true, updatedAt: true,
                public: true, slug: true, description: true, topics: true, publishedAt: true,
                owner: { select: { id: true, username: true, avatar: true, publicProfile: true, bannedAt: true, ...PRIVACY_SELECT } } },
    }),
    hiddenRefs("design"),
    hiddenRefs("user"),
  ]);
  const all = rows
    .filter((d) => !hiddenDesigns.has(d.id) && !hiddenUsers.has(d.owner.id))
    .filter((d) => !trend || isRepo(d))
    .sort((a, b) => (trend ? (trend.get(b.id) ?? 0) - (trend.get(a.id) ?? 0) : 0));
  return { ...page(all, o.offset), topic };
}

export type IpResult = { name: string; description: string; license: string; owner: string; updatedAt: Date; version: string; badges: unknown[] };

/** Published IP blocks (with a version that isn't yanked) matching `q` in name or description, newest first. */
type IpQuery = { q: string; offset: number; size?: number };
export const searchIp = (o: IpQuery) => (o.q ? blocksFor(o) : publicRead("people", ["ip", String(o.offset), String(o.size ?? "")], () => blocksFor(o)));
async function blocksFor(o: IpQuery) {
  const ids = o.q
    ? (await prisma.$queryRaw<{ id: string }[]>`SELECT "id" FROM "IpPackage" WHERE LOWER("name") LIKE ${likePattern(o.q)} OR LOWER("description") LIKE ${likePattern(o.q)} LIMIT ${CANDIDATES}`).map((r) => r.id)
    : null;
  const pkgs = await prisma.ipPackage.findMany({
    where: { removedAt: null, owner: { bannedAt: null }, ...(ids ? { id: { in: ids } } : {}) },
    orderBy: { updatedAt: "desc" }, take: CANDIDATES,
    select: { name: true, description: true, license: true, updatedAt: true, owner: { select: { id: true, username: true, ...PRIVACY_SELECT } },
              versions: { where: { yankedAt: null }, select: { version: true, badges: true } } },
  });
  const parse = (s: string | null) => { try { return s ? JSON.parse(s) as unknown[] : []; } catch { return []; } };
  const blocks: IpResult[] = pkgs.flatMap((p) => {
    const latest = [...p.versions].sort((a, b) => compareSemver(b.version, a.version))[0];
    return latest ? [{ name: p.name, description: p.description, license: p.license, owner: publicName(p.owner), updatedAt: p.updatedAt,
                       version: latest.version, badges: parse(latest.badges) }] : [];
  });
  return page(blocks, o.offset, o.size);
}

/** The hover card: a small public summary, or null when the profile isn't shown (same rule as search). */
export async function userCard(username: string) {
  const u = await prisma.user.findUnique({ where: { username }, select: PERSON });
  if (!u || !listable(u, await hiddenRefs("user"))) return null;
  const [followers, repos, xp] = await Promise.all([
    prisma.follow.count({ where: { followeeId: u.id, follower: { bannedAt: null } } }),
    prisma.sharedDesign.count({ where: { removedAt: null, ownerId: u.id, public: true, slug: { not: null }, publishedAt: { not: null } } }),
    prisma.userXp.findUnique({ where: { userId: u.id }, select: { totalXp: true } }),
  ]);
  const look = parseLook(u.look);
  return { username: u.username, avatar: u.avatar, photo: face(u), status: look.status, banner: look.banner ? encodeBanner(look.banner) : null, accent: look.accent, bio: u.bio, followers, repos, xp: xp?.totalXp ?? 0, joined: u.createdAt.toISOString().slice(0, 10) };
}

/** The most used topics among published repos, for the directory's filter chips. */
export async function popularTopics(limit = 12): Promise<string[]> {
  const rows = await prisma.sharedDesign.findMany({
    where: { removedAt: null, public: true, slug: { not: null }, publishedAt: { not: null }, topics: { not: null }, owner: { bannedAt: null } },
    orderBy: { stars: "desc" }, take: CANDIDATES, select: { topics: true },
  });
  const count = new Map<string, number>();
  for (const r of rows) for (const t of parseTopics(r.topics)) count.set(t, (count.get(t) ?? 0) + 1);
  return Array.from(count).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit).map(([t]) => t);
}
