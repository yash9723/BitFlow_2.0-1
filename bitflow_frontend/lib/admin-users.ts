/** lib/admin-users.ts — small database helpers for the staff user views (app/api/admin/users). */
import { prisma } from "@/lib/prisma";

/** The latest sign-in, run or page visit for each of these users. */
export async function lastActiveBy(ids: string[]): Promise<Map<string, Date>> {
  if (!ids.length) return new Map();
  const [runs, visits, sessions] = await Promise.all([
    prisma.submission.groupBy({ by: ["userId"], where: { userId: { in: ids } }, _max: { createdAt: true } }),
    prisma.userVisit.groupBy({ by: ["userId"], where: { userId: { in: ids } }, _max: { at: true } }),
    prisma.session.groupBy({ by: ["userId"], where: { userId: { in: ids } }, _max: { createdAt: true } }),
  ]);
  const out = new Map<string, Date>();
  const bump = (id: string | null, d: Date | null) => { if (id && d && (!out.has(id) || out.get(id)! < d)) out.set(id, d); };
  runs.forEach((r) => bump(r.userId, r._max.createdAt));
  visits.forEach((r) => bump(r.userId, r._max.at));
  sessions.forEach((r) => bump(r.userId, r._max.createdAt));
  return out;
}
