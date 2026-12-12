/**
 * lib/social-server.ts — the database side of lib/social.ts: starring, notifying, recording activity, the
 * following feed. Writes that are a side effect of something else (activity, notifications) never fail it.
 */
import { prisma } from "./prisma";
import { reportError } from "./error-log";
import { PRIVACY_SELECT, type PrivacyUser } from "./privacy";
import { isRepo, ownerShown, repoPath } from "./repo";
import { hiddenRefs } from "./repo-server";
import { FEED_PAGE, namedActor, type ActivityKind, type NotifyKind, type StarKind } from "./social";

// Raw updates: a star mustn't touch the row's updatedAt ("updated" dates, Explore's Newest). CASE, not
// MAX/GREATEST: the same SQL runs on sqlite (local) and Postgres (Neon).
const bump = (kind: StarKind, ref: string, by: number) => kind === "repo"
  ? prisma.$executeRaw`UPDATE "SharedDesign" SET "stars" = CASE WHEN "stars" + CAST(${by} AS INTEGER) < 0 THEN 0 ELSE "stars" + CAST(${by} AS INTEGER) END WHERE "id" = ${ref}`
  : prisma.$executeRaw`UPDATE "IpPackage" SET "stars" = CASE WHEN "stars" + CAST(${by} AS INTEGER) < 0 THEN 0 ELSE "stars" + CAST(${by} AS INTEGER) END WHERE "name" = ${ref}`;

/** Star or unstar. Returns whether it changed (starring twice is a no-op). */
export async function setStar(userId: string, kind: StarKind, ref: string, on: boolean): Promise<boolean> {
  const where = { userId_kind_ref: { userId, kind, ref } };
  const has = await prisma.star.findUnique({ where, select: { userId: true } });
  if (on === !!has) return false;
  try {
    await prisma.$transaction(on
      ? [prisma.star.create({ data: { userId, kind, ref } }), bump(kind, ref, 1)]
      : [prisma.star.delete({ where }), bump(kind, ref, -1)]);
  } catch (err) {
    if ((err as { code?: string }).code === "P2002" || (err as { code?: string }).code === "P2025") return false;   // a double click raced
    throw err;
  }
  return true;
}

/** A ban takes a user's stars off the counters (delta -1); lifting it puts them back (+1). */
export async function adjustStarsFor(userId: string, delta: 1 | -1) {
  await prisma.$transaction(await starBumps(userId, delta));
}

/** The counter updates for every star `userId` gave, to run in a caller's transaction. */
export async function starBumps(userId: string, delta: 1 | -1) {
  const stars = await prisma.star.findMany({ where: { userId }, select: { kind: true, ref: true } });
  return stars.map((s) => bump(s.kind as StarKind, s.ref, delta));
}

/** Tell `userId` about something `actor` did to their work. Not about yourself; an under-18 isn't named. */
export async function notify(userId: string, kind: NotifyKind, actor: PrivacyUser & { id: string }, title: string | null, href: string | null) {
  if (userId === actor.id) return;
  await prisma.notification.create({ data: { userId, kind, actorId: namedActor(actor), title, href } })
    .catch((err) => reportError("[social] notify failed:", err));
}

/** Record a public event for followers' feeds: only while the profile is shown (public, adult, not banned), so nothing
 * is kept for under-18s or private profiles. The same event within an hour is kept once. */
export async function recordActivity(actorId: string, kind: ActivityKind, ref: string, title: string, href: string) {
  try {
    const u = await prisma.user.findUnique({ where: { id: actorId }, select: { publicProfile: true, bannedAt: true, ...PRIVACY_SELECT } });
    if (!u || !ownerShown(u)) return;
    const recent = await prisma.activity.findFirst({ where: { actorId, kind, ref, createdAt: { gt: new Date(Date.now() - 3_600_000) } }, select: { id: true } });
    if (recent) return;
    await prisma.activity.create({ data: { actorId, kind, ref, title, href } });
  } catch (err) {
    await reportError("[social] activity failed:", err);
  }
}

export interface FeedItem { id: string; kind: string; title: string; href: string; createdAt: string; actor: { username: string; avatar: string | null } }

/**
 * Activity from the people `userId` follows, newest first, FEED_PAGE at a time before `before`. Only people
 * whose profile is shown (public, adult, not banned, not hidden by reports); a repo only while it's a
 * shown repo; a credential only while it's shown on the profile and not withdrawn.
 */
export async function followingFeed(userId: string, before: Date | null): Promise<{ items: FeedItem[]; next: string | null }> {
  const [follows, hiddenUsers] = await Promise.all([
    prisma.follow.findMany({ where: { followerId: userId }, select: { followee: { select: { id: true, username: true, avatar: true, publicProfile: true, bannedAt: true, ...PRIVACY_SELECT } } } }),
    hiddenRefs("user"),
  ]);
  const people = new Map(follows.map((f) => f.followee).filter((u) => ownerShown(u) && !hiddenUsers.has(u.id)).map((u) => [u.id, u]));
  if (!people.size) return { items: [], next: null };
  const rows = await prisma.activity.findMany({
    where: { actorId: { in: Array.from(people.keys()) }, ...(before ? { createdAt: { lt: before } } : {}) },
    orderBy: { createdAt: "desc" }, take: FEED_PAGE + 1,
  });
  const page = rows.slice(0, FEED_PAGE);
  const shareIds = page.filter((a) => a.kind.startsWith("repo")).map((a) => a.ref);
  const credIds = page.filter((a) => a.kind === "credential").map((a) => a.ref);
  const [shares, creds, hiddenDesigns] = await Promise.all([
    prisma.sharedDesign.findMany({ where: { id: { in: shareIds }, removedAt: null }, select: { id: true, public: true, slug: true, publishedAt: true } }),
    prisma.credential.findMany({ where: { id: { in: credIds }, shown: true, revokedAt: null }, select: { id: true } }),
    hiddenRefs("design"),
  ]);
  const shareById = new Map(shares.map((s) => [s.id, s]));
  const credOk = new Set(creds.map((c) => c.id));
  const items = page.flatMap((a): FeedItem[] => {
    const actor = people.get(a.actorId)!;
    let href = a.href;
    if (a.kind.startsWith("repo")) {
      const s = shareById.get(a.ref);
      if (!s || !isRepo(s) || hiddenDesigns.has(s.id)) return [];
      href = repoPath(actor.username, s.slug!);   // follows a rename
    }
    if (a.kind === "credential" && !credOk.has(a.ref)) return [];
    return [{ id: a.id, kind: a.kind, title: a.title, href, createdAt: a.createdAt.toISOString(), actor: { username: actor.username, avatar: actor.avatar } }];
  });
  return { items, next: rows.length > FEED_PAGE ? page[page.length - 1].createdAt.toISOString() : null };
}

/** Follower and following counts, without banned accounts. Under-18s are counted (never listed: app/u/[username]/followers). */
export async function followCounts(userId: string): Promise<{ followers: number; following: number }> {
  const [followers, following] = await Promise.all([
    prisma.follow.count({ where: { followeeId: userId, follower: { bannedAt: null } } }),
    prisma.follow.count({ where: { followerId: userId, followee: { bannedAt: null } } }),
  ]);
  return { followers, following };
}
