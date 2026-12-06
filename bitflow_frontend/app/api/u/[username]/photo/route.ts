/**
 * GET /api/u/[username]/photo?v= — a profile photo (lib/photo.ts). Served to everyone only while the profile is listed
 * (public, adult, not banned, not hidden by reports: lib/search.ts listable); the owner and admins can always see it,
 * uncached. 404 otherwise, and when there is no photo.
 */
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";
import { PRIVACY_SELECT } from "@/lib/privacy";
import { hiddenRefs } from "@/lib/repo-server";
import { listable } from "@/lib/search";

export const dynamic = "force-dynamic";

const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

export async function GET(_request: Request, { params }: { params: { username: string } }) {
  const u = await prisma.user.findUnique({
    where: { username: decodeURIComponent(params.username).slice(0, 40) },
    select: { id: true, publicProfile: true, bannedAt: true, usernamePending: true, photoAt: true, ...PRIVACY_SELECT,
              photo: { select: { data: true, mime: true, removedAt: true } } },
  });
  if (!u?.photoAt || !u.photo || u.photo.removedAt) return notFound();
  const shown = listable(u, await hiddenRefs("user"));
  if (!shown) {
    const me = await getSessionUser();
    if (me?.id !== u.id && me?.role !== "ADMIN") return notFound();
  }
  return new Response(new Uint8Array(u.photo.data), {
    headers: {
      "Content-Type": u.photo.mime,
      "Cache-Control": shown ? "public, max-age=3600" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
