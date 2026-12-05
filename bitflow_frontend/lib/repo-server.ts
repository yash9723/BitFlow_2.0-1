/**
 * lib/repo-server.ts — who may see a shared design, a repo or a profile (lib/repo.ts), with the database:
 * bans and reports. One rule for every surface: /s, /embed, the repo page, OG images, fork, Explore, sitemap.
 * A banned owner's work is hidden; so is anything with REPORTS_TO_HIDE open reports, until an admin reviews it.
 * The owner and admins still see it (pages say so).
 */
import { prisma } from "./prisma";
import { REPORTS_TO_HIDE, type ReportKind } from "./repo";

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
  const privileged = viewer?.role === "ADMIN" || viewer?.id === owner.id;
  if (owner.bannedAt) return viewer?.role === "ADMIN" ? "own" : "hidden";
  const reported = (await openReports(kind, ref)) >= REPORTS_TO_HIDE
    || (kind === "design" && (await openReports("user", owner.id)) >= REPORTS_TO_HIDE);
  if (!reported) return "shown";
  return privileged ? "own" : "hidden";
}
