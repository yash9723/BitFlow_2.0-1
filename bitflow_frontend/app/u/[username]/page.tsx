/**
 * app/u/[username]/page.tsx — public profile. Only for learners who switched
 * "Public profile" on; anyone else gets the same 404 as a nonexistent user, so
 * private accounts can't be discovered here. Also hidden by 3 open reports until an admin
 * reviews it (lib/repo-server.ts), and kept out of search when the owner turned that off (User.indexable).
 */

import { isStaff } from "@/lib/admin-rules";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import ProfileView from "@/components/ProfileView";
import { getSessionUser } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { profileStats } from "@/lib/profile";
import { PRIVACY_SELECT, isMinor } from "@/lib/privacy";
import { openReports } from "@/lib/repo-server";
import { REPORTS_TO_HIDE } from "@/lib/repo";

export const dynamic = "force-dynamic";

type Props = { params: { username: string } };

// cache(): the metadata and the page both look the user up; one query per request
const findUser = cache((username: string) => prisma.user.findUnique({
  where: { username: decodeURIComponent(username) },
  select: { id: true, publicProfile: true, bannedAt: true, indexable: true, ...PRIVACY_SELECT },
}));

const reported = cache(async (id: string) => (await openReports("user", id)) >= REPORTS_TO_HIDE);

/**
 * Opted in, an adult, and not banned. The flag alone isn't trusted: it may predate an age or a ban.
 * Reported profiles are hidden too, except from their owner and admins (`viewer`).
 */
async function publicUserId(username: string, viewer?: { id: string; role: string } | null): Promise<string | null> {
  const user = await findUser(username);
  if (!user?.publicProfile || user.bannedAt || isMinor(user)) return null;
  return !(await reported(user.id)) || isStaff(viewer?.role) || viewer?.id === user.id ? user.id : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = await publicUserId(params.username);
  if (!id) return { title: "Profile not found", robots: { index: false } };
  const name = decodeURIComponent(params.username);
  return {
    title: `${name}'s profile`,
    description: `${name}'s Verilog and digital design progress on BitFlow: problems solved, badges and certificates.`,
    ...((await findUser(params.username))?.indexable ? {} : { robots: { index: false } }),
  };
}

export default async function PublicProfilePage({ params }: Props) {
  // Your own private profile: say why it's hidden instead of a bare 404 (others still get the 404)
  const owner = await findUser(params.username);
  const me = await getSessionUser();
  if (owner && !owner.publicProfile && me?.id === owner.id) {
    return (
      <main className="min-h-screen bg-void flex items-center justify-center p-6">
        <div className="max-w-md text-center space-y-3 font-mono">
          <h1 className="text-bright text-lg">Your profile is private</h1>
          <p className="text-ghost text-sm">
            Only you can see this message. To share this link, turn on &quot;Public profile&quot; in your{" "}
            <Link href="/settings/privacy" className="text-info hover:underline">privacy settings</Link>.
          </p>
        </div>
      </main>
    );
  }
  const id = await publicUserId(params.username, me);
  const data = id ? await profileStats(id) : null;
  if (!data) notFound();
  const visitor = !!me && me.id !== id;
  const following = visitor ? !!(await prisma.follow.findUnique({ where: { followerId_followeeId: { followerId: me!.id, followeeId: id! } }, select: { followerId: true } })) : undefined;
  // The internal id stays on the server (reports name the username).
  return <ProfileView data={{ ...data, user: { ...data.user, id: "" } }} own={false} following={following}
                      reportable={visitor} hiddenNotice={await reported(id!)} />;
}
