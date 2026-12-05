/**
 * lib/repo-comments.ts — comments on a repo (RepoComment), with the problem-comment rules (lib/discussion.ts):
 * plain text up to 2000 characters, adults only (canComment), 5 posts per 10 minutes, hidden after 3 reports
 * until an admin looks (Admin → Reports). The repo must be shown to the viewer (lib/repo-server.ts).
 */
import { prisma } from "./prisma";
import { PRIVACY_SELECT } from "./privacy";
import { isRepo, ownerShown, repoPath } from "./repo";
import { visibility, type Viewer } from "./repo-server";

/** The repo if this viewer can see it (and so read and post comments), else null. */
export async function commentableRepo(id: string, viewer: Viewer) {
  const s = await prisma.sharedDesign.findUnique({
    where: { id },
    select: { id: true, public: true, slug: true, publishedAt: true, owner: { select: { id: true, username: true, publicProfile: true, bannedAt: true, ...PRIVACY_SELECT } } },
  });
  if (!s || !isRepo(s) || !ownerShown(s.owner) || (await visibility("design", s.id, s.owner, viewer)) === "hidden") return null;
  return { ...s, title: `${s.owner.username}/${s.slug}`, href: repoPath(s.owner.username, s.slug!) };
}
