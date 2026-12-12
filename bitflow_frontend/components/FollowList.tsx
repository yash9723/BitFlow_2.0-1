/**
 * components/FollowList.tsx — the body of /u/[username]/followers and /following. Lists only people whose own
 * profile is shown (public, adult, not banned, not hidden by reports); everyone else, under-18s included, is
 * counted in "and N more" but never named. The profile itself must be public, as on /u/[username].
 */
import Link from "next/link";
import { notFound } from "next/navigation";
import UserFace from "@/components/UserFace";
import { photoUrl } from "@/lib/photo";
import UserLink from "@/components/UserLink";
import SiteHeader from "@/components/SiteHeader";
import { prisma } from "@/lib/prisma";
import { PRIVACY_SELECT, isMinor } from "@/lib/privacy";
import { ownerShown, REPORTS_TO_HIDE } from "@/lib/repo";
import { hiddenRefs, openReports } from "@/lib/repo-server";
import { plural } from "@/lib/social";

const PERSON = { select: { id: true, username: true, avatar: true, photoAt: true, publicProfile: true, bannedAt: true, ...PRIVACY_SELECT } } as const;
const LIMIT = 200; // ponytail: one page; add paging when someone passes 200

export default async function FollowList({ username, which }: { username: string; which: "followers" | "following" }) {
  const user = await prisma.user.findUnique({ where: { username: decodeURIComponent(username) }, select: { id: true, username: true, avatar: true, photoAt: true, publicProfile: true, bannedAt: true, ...PRIVACY_SELECT } });
  if (!user?.publicProfile || user.bannedAt || isMinor(user) || (await openReports("user", user.id)) >= REPORTS_TO_HIDE) notFound();
  const rows = which === "followers"
    ? (await prisma.follow.findMany({ where: { followeeId: user.id, follower: { bannedAt: null } }, orderBy: { createdAt: "desc" }, take: LIMIT, select: { follower: PERSON } })).map((r) => r.follower)
    : (await prisma.follow.findMany({ where: { followerId: user.id, followee: { bannedAt: null } }, orderBy: { createdAt: "desc" }, take: LIMIT, select: { followee: PERSON } })).map((r) => r.followee);
  const [followers, following] = await Promise.all([
    prisma.follow.count({ where: { followeeId: user.id, follower: { bannedAt: null } } }),
    prisma.follow.count({ where: { followerId: user.id, followee: { bannedAt: null } } }),
  ]);
  const total = which === "followers" ? followers : following;
  const hidden = await hiddenRefs("user");
  const shown = rows.filter((p) => ownerShown(p) && !hidden.has(p.id));
  const more = total - shown.length;

  return (
    <div className="min-h-screen bg-void text-bright">
      <SiteHeader />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 pt-12 pb-16 space-y-6">
        <header className="flex flex-wrap items-center gap-4 border-b border-rim pb-6">
          <UserFace photo={user.photoAt ? photoUrl(user.username, user.photoAt) : null} avatar={user.avatar} seed={user.username} size={56} />
          <div className="min-w-0 flex-1">
            <Link href={`/u/${user.username}`} className="font-term text-[11px] uppercase tracking-[0.18em] text-dim hover:text-ghost">← @{user.username}</Link>
            <h1 className="font-serif text-[30px] leading-tight">{which === "followers" ? `People following ${user.username}` : `People ${user.username} follows`}</h1>
          </div>
          <nav aria-label="Followers and following" className="inline-flex gap-0.5 rounded-lg border border-rim bg-pit/40 p-0.5">
            {([["followers", plural(followers, "follower")], ["following", `${following} following`]] as const).map(([w, label]) => (
              <Link key={w} href={`/u/${user.username}/${w}`} aria-current={which === w ? "page" : undefined}
                    className={`rounded-md px-2.5 py-1 text-[12px] tabular-nums ${which === w ? "bg-void text-bright ring-1 ring-rim" : "text-ghost hover:text-bright"}`}>{label}</Link>
            ))}
          </nav>
        </header>
        {shown.length > 0 ? (
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {shown.map((p) => (
              <li key={p.id}>
                <UserLink username={p.username} className="flex items-center gap-3 rounded-xl border border-rim bg-pit/40 px-4 py-3 text-[14px] hover:border-phosphor/40 transition-colors">
                  <UserFace photo={p.photoAt ? photoUrl(p.username, p.photoAt) : null} avatar={p.avatar} seed={p.username} size={36} />
                  <span className="truncate">{p.username}</span>
                </UserLink>
              </li>
            ))}
          </ul>
        ) : total === 0 && (
          <p className="rounded-xl border border-dashed border-rim px-6 py-10 text-center text-[14px] text-ghost">
            {which === "followers" ? "No followers yet." : "Not following anyone yet."} <Link href="/search" className="text-phosphor hover:underline">Find people</Link>
          </p>
        )}
        {more > 0 && <p className="text-[12.5px] text-dim">{shown.length ? `and ${more} more` : plural(more, "account")} not listed: only public profiles are named.</p>}
      </main>
    </div>
  );
}
