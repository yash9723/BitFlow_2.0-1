/**
 * /s/[id] — a shared design by its link (components/SharedDesignView.tsx). A published repo whose owner is
 * shown redirects to its repo page /u/<owner>/<slug> (temporarily: unpublishing or renaming brings this link
 * back). Hidden for everyone but the owner and admins when the owner is banned or it was reported
 * (lib/repo-server.ts).
 */

import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";
import SharedDesignView, { SHARE_SELECT, shareHref } from "@/components/SharedDesignView";
import { visibility } from "@/lib/repo-server";

export const dynamic = "force-dynamic";

const getShared = (id: string) => prisma.sharedDesign.findUnique({ where: { id }, select: SHARE_SELECT });

export async function generateMetadata({ params }: { params: { id: string } }) {
  const s = await getShared(params.id);
  const shown = s && (await visibility("design", s.id, s.owner, null)) === "shown";
  // the root layout adds " · BitFlow"; share links stay out of search (robots.txt too): repos are listed instead
  return { title: shown ? s.title : "Design not found", robots: { index: false } };
}

export default async function SharedDesignPage({ params }: { params: { id: string } }) {
  const [s, me] = await Promise.all([getShared(params.id), getSessionUser()]);
  if (!s) notFound();
  const v = await visibility("design", s.id, s.owner, me);
  if (v === "hidden") notFound();
  const href = shareHref(s);
  if (v === "shown" && href !== `/s/${s.id}`) redirect(href);
  return <SharedDesignView s={s} me={me} notice={v === "own" ? "Hidden from others: reported, or its owner is banned. An admin will review it." : undefined} />;
}
