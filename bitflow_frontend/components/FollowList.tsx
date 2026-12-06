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
  const user = await prisma.user.findUnique({ where: { username: decodeURIComponent(username) }, select: { id: true, username: true, publicProfile: true, bannedAt: true, ...PRIVACY_SELECT } });
  if (!user?.publicProfile || user.bannedAt || isMinor(user) || (await openReports("user", user.id)) >= REPORTS_TO_HIDE) notFound();
  const rows = which === "followers"
    ? (await prisma.follow.findMany({ where: { followeeId: user.id, follower: { bannedAt: null } }, orderBy: { createdAt: "desc" }, take: LIMIT, select: { follower: PERSON } })).map((r) => r.follower)
    : (await prisma.follow.findMany({ where: { followerId: user.id, followee: { bannedAt: null } }, orderBy: { createdAt: "desc" }, take: LIMIT, select: { followee: PERSON } })).map((r) => r.followee);
  const total = which === "followers"
    ? await prisma.follow.count({ where: { followeeId: user.id, follower: { bannedAt: null } } })
    : await prisma.follow.count({ where: { followerId: user.id, followee: { bannedAt: null } } });
  const hidden = await hiddenRefs("user");
  const shown = rows.filter((p) => ownerShown(p) && !hidden.has(p.id));
  const more = total - shown.length;

  return (
    <div className="min-h-screen bg-void text-bright">
      <SiteHeader />
      <main className="max-w-2xl mx-auto px-4 sm:px-6 py-8 space-y-4">
        <Link href={`/u/${user.username}`} className="text-[11px] text-dim hover:text-ghost">← {user.username}</Link>
        <h1 className="font-serif text-3xl">{which === "followers" ? `People following ${user.username}` : `People ${user.username} follows`}</h1>
        <p className="text-[12px] text-dim">{which === "followers" ? plural(total, "follower") : `${total} following`}</p>
        {shown.length > 0 && (
          <ul className="rounded-lg border border-rim bg-pit divide-y divide-rim/50">
            {shown.map((p) => (
              <li key={p.id}>
                <UserLink username={p.username} className="flex items-center gap-3 px-4 py-2.5 text-[13px] hover:bg-shaft">
                  <UserFace photo={p.photoAt ? photoUrl(p.username, p.photoAt) : null} avatar={p.avatar} seed={p.username} size={24} />
                  <span>{p.username}</span>
                </UserLink>
              </li>
            ))}
          </ul>
        )}
        {more > 0 && <p className="text-[12px] text-dim">{shown.length ? `and ${more} more` : plural(more, "account")} not listed: only public profiles are named.</p>}
      </main>
    </div>
  );
}
