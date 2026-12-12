/**
 * GET /api/admin/users?q=&page=&sort=new|xp&role=STUDENT|MODERATOR|ADMIN&status=banned|minor&active=7|30 — one page
 * (25) of users for staff: role, ban, XP, problems solved, submissions, joined and last active. Never passwords.
 */

import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { staffGate } from "@/lib/auth-utils";
import { ROLES } from "@/lib/admin-rules";
import { isMinor } from "@/lib/privacy";
import { reportError } from "@/lib/error-log";
import { lastActiveBy } from "@/lib/admin-users";

export const dynamic = "force-dynamic";

const PAGE = 25;

export async function GET(request: Request) {
  try {
    const gate = await staffGate("users.read");
    if (gate.denied) return gate.denied;

    const params = new URL(request.url).searchParams;
    const q      = (params.get("q") ?? "").trim().slice(0, 40);
    const page   = Math.max(0, Number(params.get("page")) || 0);
    const sort   = params.get("sort") === "xp" ? "xp" : "new";
    const role   = params.get("role");
    const status = params.get("status");
    const days   = Number(params.get("active")) || 0;

    const now = new Date();
    const y = now.getUTCFullYear(), m = now.getUTCMonth() + 1;
    const since = new Date(Date.now() - days * 86_400_000);
    const and: Prisma.UserWhereInput[] = [];
    // ponytail: `contains` is case-sensitive on Postgres; usernames are mostly lower-case.
    if (q) and.push({ username: { contains: q } });
    if (role && (ROLES as readonly string[]).includes(role)) and.push({ role });
    if (status === "banned") and.push({ bannedAt: { not: null } });
    // Under 18 by birth year and month (lib/privacy.ts isMinor uses the same two fields).
    if (status === "minor") and.push({ birthMonth: { not: null }, OR: [{ birthYear: { gt: y - 18 } }, { birthYear: y - 18, birthMonth: { gte: m } }] });
    if (days > 0) and.push({ OR: [
      { submissions: { some: { createdAt: { gte: since } } } },
      { sessions: { some: { createdAt: { gte: since } } } },
      { visits: { some: { at: { gte: since } } } },
    ] });
    const where: Prisma.UserWhereInput = and.length ? { AND: and } : {};

    const [totalUsers, matching, totalSubmissions, users] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where }),
      prisma.submission.count(),
      prisma.user.findMany({
        where,
        orderBy: sort === "xp" ? [{ xp: { totalXp: "desc" } }, { createdAt: "desc" }] : { createdAt: "desc" },
        skip: page * PAGE,
        take: PAGE,
        select: {
          id: true, username: true, role: true, createdAt: true, publicProfile: true, bannedAt: true, bannedUntil: true, avatar: true,
          birthYear: true, birthMonth: true,
          xp: { select: { totalXp: true } },
          _count: { select: { submissions: true, certificates: true } },
        },
      }),
    ]);

    // Solved count and last activity for just this page of users.
    const ids = users.map((u) => u.id);
    const [solved, lastBy] = await Promise.all([
      prisma.userProgress.groupBy({ by: ["userId"], where: { userId: { in: ids }, solved: true }, _count: { _all: true } }),
      lastActiveBy(ids),
    ]);
    const solvedBy = new Map(solved.map((s) => [s.userId, s._count._all]));

    return NextResponse.json({
      totalUsers, totalSubmissions, matching, page, pageSize: PAGE,
      users: users.map(({ xp, _count, birthYear, birthMonth, ...u }) => ({
        ...u,
        minor:        isMinor({ birthYear, birthMonth }),
        totalXp:      xp?.totalXp ?? 0,
        solved:       solvedBy.get(u.id) ?? 0,
        submissions:  _count.submissions,
        certificates: _count.certificates,
        lastActive:   lastBy.get(u.id) ?? null,
      })),
    });
  } catch (err) {
    await reportError("[GET /api/admin/users] error:", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
