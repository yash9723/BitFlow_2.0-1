/**
 * Staff: one account.
 *
 * GET   /api/admin/users/[id] — who they are (role, ban, note, minor, XP, counts, last active), their content
 *       (repos, IP, certificates, recent comments), reports by and against them, and staff actions on them.
 *       Their activity timeline is GET /api/admin/activity?user=<id>.
 * PATCH /api/admin/users/[id] { action, ... } — permission per action in lib/admin-rules.ts USER_ACTIONS:
 *   promote | demote | role { role }       ADMIN only; a minor can't be staff; the last admin stays
 *   ban { reason, days: 1|7|30|null }      signs them out; null days = until unbanned (liftExpiredBans ends the rest)
 *   unban | delete                         delete removes the account and everything linked to it
 *   reset-profile                          clears avatar, bio, links and look
 *   remove-photo                           bytes deleted; the row blocks a new upload for PHOTO_BLOCK_DAYS (lib/photo.ts)
 *   message { text, href? }                an in-app notification "From BitFlow staff"
 *   note { note }                          the staff-only note ("" clears it)
 *   xp { amount, reason }                  ±1..10000 XP as an XpEvent "admin:<uuid>"
 * Every change is in the audit trail. Only an admin acts on another staff account; nobody acts on their own here.
 */
import crypto from "crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { staffGate } from "@/lib/auth-utils";
import { BAN_DAYS, USER_ACTIONS, banEnds, reasonProblem, userActionProblem, type UserAction } from "@/lib/admin-rules";
import { isMinor } from "@/lib/privacy";
import { audit, deleteAccount } from "@/lib/privacy-server";
import { reportError } from "@/lib/error-log";
import { starBumps } from "@/lib/social-server";
import { lastActiveBy } from "@/lib/admin-users";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const gate = await staffGate("users.read");
  if (gate.denied) return gate.denied;
  try {
    const user = await prisma.user.findUnique({
      where: { id: params.id },
      select: {
        id: true, username: true, role: true, createdAt: true, publicProfile: true, avatar: true, photoAt: true, look: true, bio: true,
        bannedAt: true, bannedUntil: true, banReason: true, bannedById: true, adminNote: true, birthYear: true, birthMonth: true,
        email: true, emailVerifiedAt: true,
        xp: { select: { totalXp: true, dailyStreak: true } },
        _count: { select: { submissions: true, certificates: true, followers: true, following: true, visits: true } },
      },
    });
    if (!user) return NextResponse.json({ error: "User not found." }, { status: 404 });

    const [repos, ips, certificates, comments, reportsBy, reportsAgainst, staff, last, solved, openSessions] = await Promise.all([
      prisma.sharedDesign.findMany({ where: { ownerId: user.id }, orderBy: { updatedAt: "desc" }, take: 50,
        select: { id: true, title: true, slug: true, public: true, stars: true, publishedAt: true, removedAt: true, removedReason: true, updatedAt: true } }),
      prisma.ipPackage.findMany({ where: { ownerId: user.id }, orderBy: { updatedAt: "desc" }, take: 50,
        select: { id: true, name: true, stars: true, removedAt: true, removedReason: true, updatedAt: true } }),
      prisma.certificate.findMany({ where: { userId: user.id }, orderBy: { issuedAt: "desc" },
        select: { id: true, track: true, issuedAt: true, revokedAt: true, revokedReason: true } }),
      prisma.comment.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 20,
        select: { id: true, body: true, hidden: true, reports: true, createdAt: true, question: { select: { slug: true, title: true } } } }),
      prisma.contentReport.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 50,
        select: { id: true, kind: true, ref: true, reason: true, createdAt: true, dismissedAt: true } }),
      prisma.contentReport.findMany({
        where: { OR: [{ kind: "user", ref: user.id }, { kind: "design", ref: { in: (await prisma.sharedDesign.findMany({ where: { ownerId: user.id }, select: { id: true } })).map((d) => d.id) } }] },
        orderBy: { createdAt: "desc" }, take: 50,
        select: { id: true, kind: true, ref: true, reason: true, createdAt: true, dismissedAt: true, user: { select: { id: true, username: true } } } }),
      prisma.auditLog.findMany({ where: { targetId: user.id }, orderBy: { createdAt: "desc" }, take: 100,
        select: { id: true, action: true, detail: true, createdAt: true, actorId: true } }),
      lastActiveBy([user.id]),
      prisma.userProgress.count({ where: { userId: user.id, solved: true } }),
      prisma.session.count({ where: { userId: user.id, expiresAt: { gt: new Date() } } }),
    ]);
    const actorIds = Array.from(new Set([...staff.map((a) => a.actorId), user.bannedById].filter((x): x is string => !!x)));
    const names = new Map((await prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, username: true } })).map((u) => [u.id, u.username]));
    const { birthYear, birthMonth, xp, _count, email, ...rest } = user;

    return NextResponse.json({
      user: {
        ...rest,
        minor: isMinor({ birthYear, birthMonth }),
        email: email ? email.replace(/^(.).*(@.*)$/, "$1***$2") : null,   // staff see that there is one, not the address
        totalXp: xp?.totalXp ?? 0, dailyStreak: xp?.dailyStreak ?? 0, solved, openSessions,
        counts: _count,
        lastActive: last.get(user.id) ?? null,
        bannedBy: user.bannedById ? names.get(user.bannedById) ?? null : null,
      },
      repos, ips, certificates, comments, reportsBy, reportsAgainst,
      audit: staff.map((a) => ({ ...a, actor: a.actorId ? names.get(a.actorId) ?? null : null })),
    });
  } catch (err) {
    await reportError("[admin/users GET] error:", err);
    return NextResponse.json({ error: "Couldn't load that account." }, { status: 500 });
  }
}

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const action = String(body?.action ?? "");
  const gate = await staffGate(action in USER_ACTIONS ? USER_ACTIONS[action as UserAction] : "system");
  if (gate.denied) return gate.denied;
  const actor = gate.user;

  const target = await prisma.user.findUnique({ where: { id: params.id }, select: { id: true, username: true, role: true, birthYear: true, birthMonth: true, bannedAt: true } });
  if (!target) return bad("User not found.", 404);
  const admins = await prisma.user.count({ where: { role: "ADMIN", bannedAt: null } });
  const newRole = typeof body?.role === "string" ? body.role : undefined;
  const problem = userActionProblem(action, actor, { id: target.id, role: target.role, minor: isMinor(target) }, admins, newRole);
  if (problem) return bad(problem);

  try {
    let detail: string | undefined;
    switch (action as UserAction) {
      case "delete":
        await deleteAccount(target.id, actor.id, "deleted by staff");
        return NextResponse.json({ ok: true, deleted: true });
      case "promote": case "demote": case "role": {
        const role = action === "promote" ? "ADMIN" : action === "demote" ? "STUDENT" : newRole!;
        await prisma.user.update({ where: { id: target.id }, data: { role } });
        detail = `${target.role} → ${role}`;
        break;
      }
      case "reset-profile":
        await prisma.user.update({ where: { id: target.id }, data: { avatar: null, bio: null, links: null, look: null } });
        break;
      case "remove-photo":
        await prisma.$transaction([
          prisma.userPhoto.updateMany({ where: { userId: target.id }, data: { data: Buffer.alloc(0), removedAt: new Date() } }),
          prisma.user.update({ where: { id: target.id }, data: { photoAt: null } }),
        ]);
        break;
      case "ban": {
        const why = reasonProblem(body?.reason);
        if (why) return bad(why);
        const days = body?.days === null || body?.days === undefined ? null : Number(body.days);
        if (!(BAN_DAYS as readonly (number | null)[]).includes(days)) return bad("Pick 1, 7 or 30 days, or until unbanned.");
        const reason = String(body!.reason).trim();
        await prisma.$transaction([
          prisma.user.update({ where: { id: target.id }, data: { bannedAt: new Date(), bannedUntil: banEnds(days), banReason: reason, bannedById: actor.id } }),
          prisma.session.deleteMany({ where: { userId: target.id } }),
          ...(target.bannedAt ? [] : await starBumps(target.id, -1)),   // a banned user's stars stop counting
        ]);
        detail = `${days === null ? "until unbanned" : `${days} days`}: ${reason}`;
        break;
      }
      case "unban":
        await prisma.$transaction([
          prisma.user.update({ where: { id: target.id }, data: { bannedAt: null, bannedUntil: null, banReason: null, bannedById: null } }),
          ...(target.bannedAt ? await starBumps(target.id, 1) : []),
        ]);
        break;
      case "message": {
        const text = typeof body?.text === "string" ? body.text.trim() : "";
        if (text.length < 3 || text.length > 500) return bad("Write a message of 3 to 500 characters.");
        const href = typeof body?.href === "string" && /^\/[^/]/.test(body.href) ? body.href.slice(0, 200) : null;   // site paths only
        await prisma.notification.create({ data: { userId: target.id, kind: "admin", actorId: actor.id, title: text, href } });
        detail = text.slice(0, 200);
        break;
      }
      case "note": {
        const note = typeof body?.note === "string" ? body.note.trim().slice(0, 2000) : "";
        await prisma.user.update({ where: { id: target.id }, data: { adminNote: note || null } });
        break;
      }
      case "xp": {
        const amount = Number(body?.amount);
        if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount) > 10_000) return bad("XP must be a whole number from -10000 to 10000, not 0.");
        const why = reasonProblem(body?.reason);
        if (why) return bad(why);
        await prisma.$transaction([
          prisma.xpEvent.create({ data: { userId: target.id, amount, source: `admin:${crypto.randomUUID()}` } }),
          prisma.userXp.upsert({ where: { userId: target.id }, create: { userId: target.id, totalXp: Math.max(0, amount) }, update: { totalXp: { increment: amount } } }),
        ]);
        // Never below zero.
        await prisma.userXp.updateMany({ where: { userId: target.id, totalXp: { lt: 0 } }, data: { totalXp: 0 } });
        detail = `${amount > 0 ? "+" : ""}${amount}: ${String(body!.reason).trim()}`;
        break;
      }
    }
    await audit(actor.id, `admin.user.${action}`, target.id, detail);
    return NextResponse.json({ ok: true });
  } catch (err) {
    await reportError("[admin/users PATCH] error:", err);
    return bad("That didn't work. Please try again.", 500);
  }
}
