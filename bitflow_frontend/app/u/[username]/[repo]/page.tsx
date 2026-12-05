/**
 * /u/[username]/[repo] — a published repo (lib/repo.ts): a shared design with a name, description, topics and
 * README, on its owner's public profile. Shown only while the owner's profile is (public, adult, not banned)
 * and it isn't hidden by reports (lib/repo-server.ts); the owner and admins see a hidden one with a notice.
 * Not indexed when the owner turned search listing off (User.indexable).
 */

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth-utils";
import SharedDesignView, { SHARE_SELECT } from "@/components/SharedDesignView";
import { isRepo, ownerShown, slugProblem } from "@/lib/repo";
import { visibility, type Viewer } from "@/lib/repo-server";

export const dynamic = "force-dynamic";

type Props = { params: { username: string; repo: string } };

const findRepo = cache(async (username: string, slug: string) => {
  if (slugProblem(slug)) return null;
  const s = await prisma.sharedDesign.findFirst({
    where: { slug, owner: { username: decodeURIComponent(username) } },
    orderBy: { publishedAt: "asc" },   // no unique index (see the schema): the first published wins
    select: SHARE_SELECT,
  });
  return s && isRepo(s) && ownerShown(s.owner) ? s : null;
});

async function load(params: Props["params"], viewer: Viewer) {
  const s = await findRepo(params.username, params.repo);
  if (!s) return null;
  const v = await visibility("design", s.id, s.owner, viewer);
  return v === "hidden" ? null : { s, v };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = await load(params, null);
  if (!r) return { title: "Repo not found", robots: { index: false } };
  const { s } = r;
  return {
    title: `${s.owner.username}/${s.slug}: ${s.title}`,
    description: s.description ?? `${s.title}, a ${s.designLang === "vhdl" ? "VHDL" : "Verilog"} design by ${s.owner.username} on BitFlow. Read it, run it, fork it.`,
    ...(s.owner.indexable ? {} : { robots: { index: false } }),
  };
}

export default async function RepoPage({ params }: Props) {
  const me = await getSessionUser();
  const r = await load(params, me);
  if (!r) notFound();
  return <SharedDesignView s={r.s} me={me} notice={r.v === "own" ? "Hidden from others: reported, or its owner is banned. An admin will review it." : undefined} />;
}
