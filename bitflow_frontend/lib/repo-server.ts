/**
 * lib/repo-server.ts — who may see a shared design, a repo or a profile (lib/repo.ts), with the database:
 * bans and reports. One rule for every surface: /s, /embed, the repo page, OG images, fork, Explore, sitemap.
 * A banned owner's work is hidden; so is a design staff took down (removedAt, /admin/content) and anything with
 * REPORTS_TO_HIDE open reports, until staff review it. The owner and staff still see it (pages say why).
 */
import { prisma } from "./prisma";
import { REPORTS_TO_HIDE, type ReportKind } from "./repo";
import { isStaff } from "./admin-rules";

export type Viewer = { id: string; role?: string } | null | undefined;

export const openReports = (kind: ReportKind, ref: string) =>
  prisma.contentReport.count({ where: { kind, ref, dismissedAt: null } });

/** Every ref of this kind hidden by reports: one query, for lists. */
export async function hiddenRefs(kind: ReportKind): Promise<Set<string>> {
  const g = await prisma.contentReport.groupBy({ by: ["ref"], where: { kind, dismissedAt: null }, _count: { _all: true } });
  return new Set(g.filter((r) => r._count._all >= REPORTS_TO_HIDE).map((r) => r.ref));
}

/**
 * "shown" | "own" (hidden from others, the viewer owns it or is an admin) | "hidden". Pass the share id (for
 * design reports) and its owner; a profile passes kind "user" and the user as both.
 */
export async function visibility(kind: ReportKind, ref: string, owner: { id: string; bannedAt: Date | null }, viewer: Viewer):
  Promise<"shown" | "own" | "hidden"> {
  const privileged = isStaff(viewer?.role) || viewer?.id === owner.id;
  if (owner.bannedAt) return isStaff(viewer?.role) ? "own" : "hidden";
  if (kind === "design" && (await prisma.sharedDesign.findUnique({ where: { id: ref }, select: { removedAt: true } }))?.removedAt) {
    return privileged ? "own" : "hidden";
  }
  const reported = (await openReports(kind, ref)) >= REPORTS_TO_HIDE
    || (kind === "design" && (await openReports("user", owner.id)) >= REPORTS_TO_HIDE);
  if (!reported) return "shown";
  return privileged ? "own" : "hidden";
}

/** What the owner (or staff) reads on a design hidden from others: the takedown reason when staff removed it. */
export async function hiddenNotice(id: string): Promise<string> {
  const d = await prisma.sharedDesign.findUnique({ where: { id }, select: { removedReason: true, removedAt: true } });
  return d?.removedAt
    ? `Removed by moderators${d.removedReason ? `: ${d.removedReason}` : ""}. Only you and staff can see it. Use the contact form to ask about it.`
    : "Hidden from others: reported, or its owner is banned. Staff will review it.";
}
