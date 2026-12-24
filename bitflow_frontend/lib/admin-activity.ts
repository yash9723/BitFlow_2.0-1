/**
 * lib/admin-activity.ts — what people did, newest first, for staff (/admin/activity and the user page). Built from
 * rows the site already keeps (sign-ins, runs, XP, posts, follows, stars, comments, reports, page visits, staff
 * actions on them); nothing here records anything. mergeTimeline is pure so scripts/admin.check.ts can run it.
 */
import { prisma } from "@/lib/prisma";
import { ACTIVITY_KINDS, mergeTimeline, type ActivityItem, type ActivityKind } from "@/lib/admin-activity-merge";

export { ACTIVITY_KINDS, mergeTimeline, type ActivityItem, type ActivityKind };

export interface TimelineQuery {
  userId?: string;
  kinds?: ActivityKind[];
  before?: Date;
  limit?: number;
}

const want = (q: TimelineQuery, ...k: ActivityKind[]) => !q.kinds?.length || k.some((x) => q.kinds!.includes(x));

export async function timeline(q: TimelineQuery): Promise<{ items: ActivityItem[]; next: string | null }> {
  const take = Math.min(Math.max(q.limit ?? 50, 1), 200);
  const at = q.before ? { lt: q.before } : undefined;
  const u = { select: { id: true, username: true } } as const;
  const iso = (d: Date) => d.toISOString();
  const runKinds = (["run", "submit"] as const).filter((k) => want(q, k));

  const sources: Promise<ActivityItem[]>[] = [];

  if (want(q, "signin")) sources.push(prisma.session.findMany({
    where: { ...(q.userId ? { userId: q.userId } : {}), createdAt: at }, orderBy: { createdAt: "desc" }, take,
    select: { id: true, createdAt: true, user: u },
  }).then((r) => r.map((s) => ({ key: `signin:${s.id}`, at: iso(s.createdAt), kind: "signin" as const, userId: s.user.id, username: s.user.username, title: "Signed in" }))));

  if (runKinds.length) sources.push(prisma.submission.findMany({
    where: {
      ...(q.userId ? { userId: q.userId } : { userId: { not: null } }), createdAt: at,
      ...(runKinds.length === 1 ? { submissionType: runKinds[0] === "run" ? "RUN" : "SUBMIT" } : {}),
    },
    orderBy: { createdAt: "desc" }, take,
    select: { id: true, createdAt: true, submissionType: true, accepted: true, numTestsPassed: true, numTestsTotal: true, simStatus: true, user: u, question: { select: { title: true } } },
  }).then((r) => r.map((s): ActivityItem => {
    const submit = s.submissionType === "SUBMIT";
    return {
      key: `run:${s.id}`, at: iso(s.createdAt), kind: submit ? "submit" : "run", userId: s.user?.id ?? null, username: s.user?.username ?? null,
      title: `${submit ? "Submitted" : "Ran"} ${s.question.title}`, href: `/replay/${s.id}`,
      detail: submit ? `${s.accepted ? "Accepted" : "Not accepted"} · ${s.numTestsPassed}/${s.numTestsTotal} tests` : s.simStatus,
    };
  })));

  if (want(q, "xp")) sources.push(prisma.xpEvent.findMany({
    where: { ...(q.userId ? { userId: q.userId } : {}), createdAt: at }, orderBy: { createdAt: "desc" }, take,
    select: { id: true, createdAt: true, amount: true, source: true, user: u },
  }).then((r) => r.map((e) => ({ key: `xp:${e.id}`, at: iso(e.createdAt), kind: "xp" as const, userId: e.user.id, username: e.user.username,
    title: `${e.amount >= 0 ? "+" : ""}${e.amount} XP`, detail: e.source.startsWith("admin:") ? "adjusted by staff" : e.source.replace(/[:_]/g, " ") }))));

  if (want(q, "post")) sources.push(prisma.activity.findMany({
    where: { ...(q.userId ? { actorId: q.userId } : {}), createdAt: at }, orderBy: { createdAt: "desc" }, take,
    select: { id: true, createdAt: true, kind: true, title: true, href: true, actor: u },
  }).then((r) => r.map((a) => ({ key: `post:${a.id}`, at: iso(a.createdAt), kind: "post" as const, userId: a.actor.id, username: a.actor.username,
    title: a.title, href: a.href, detail: a.kind.replace("-", " ") }))));

  if (want(q, "follow")) sources.push(prisma.follow.findMany({
    where: { ...(q.userId ? { followerId: q.userId } : {}), createdAt: at }, orderBy: { createdAt: "desc" }, take,
    select: { followeeId: true, createdAt: true, follower: u, followee: { select: { username: true } } },
  }).then((r) => r.map((f) => ({ key: `follow:${f.follower.id}:${f.followeeId}`, at: iso(f.createdAt), kind: "follow" as const, userId: f.follower.id, username: f.follower.username,
    title: `Followed @${f.followee.username}`, href: `/u/${encodeURIComponent(f.followee.username)}` }))));

  if (want(q, "star")) sources.push(prisma.star.findMany({
    where: { ...(q.userId ? { userId: q.userId } : {}), createdAt: at }, orderBy: { createdAt: "desc" }, take,
    select: { kind: true, ref: true, createdAt: true, user: u },
  }).then((r) => r.map((s) => ({ key: `star:${s.user.id}:${s.kind}:${s.ref}`, at: iso(s.createdAt), kind: "star" as const, userId: s.user.id, username: s.user.username,
    title: `Starred ${s.kind === "ip" ? `IP ${s.ref}` : "a repo"}`, href: s.kind === "ip" ? `/ip/${encodeURIComponent(s.ref)}` : `/s/${encodeURIComponent(s.ref)}` }))));

  if (want(q, "comment")) {
    sources.push(prisma.comment.findMany({
      where: { ...(q.userId ? { userId: q.userId } : {}), createdAt: at }, orderBy: { createdAt: "desc" }, take,
      select: { id: true, createdAt: true, body: true, hidden: true, user: u, question: { select: { slug: true, title: true } } },
    }).then((r) => r.map((c) => ({ key: `comment:${c.id}`, at: iso(c.createdAt), kind: "comment" as const, userId: c.user.id, username: c.user.username,
      title: `Commented on ${c.question.title}${c.hidden ? " (hidden)" : ""}`, href: `/problems/${c.question.slug}`, detail: c.body.slice(0, 160) }))));
    sources.push(prisma.repoComment.findMany({
      where: { ...(q.userId ? { userId: q.userId } : {}), createdAt: at }, orderBy: { createdAt: "desc" }, take,
      select: { id: true, createdAt: true, body: true, hidden: true, shareId: true, user: u, share: { select: { title: true } } },
    }).then((r) => r.map((c) => ({ key: `rcomment:${c.id}`, at: iso(c.createdAt), kind: "comment" as const, userId: c.user.id, username: c.user.username,
      title: `Commented on ${c.share.title}${c.hidden ? " (hidden)" : ""}`, href: `/s/${c.shareId}`, detail: c.body.slice(0, 160) }))));
  }

  if (want(q, "report")) sources.push(prisma.contentReport.findMany({
    where: { ...(q.userId ? { userId: q.userId } : {}), createdAt: at }, orderBy: { createdAt: "desc" }, take,
    select: { id: true, createdAt: true, kind: true, ref: true, reason: true, user: u },
  }).then((r) => r.map((c) => ({ key: `report:${c.id}`, at: iso(c.createdAt), kind: "report" as const, userId: c.user.id, username: c.user.username,
    title: `Reported a ${c.kind === "user" ? "profile" : c.kind === "tile" ? "chip tile" : "repo"}`, href: c.kind === "user" ? `/admin/users/${c.ref}` : c.kind === "tile" ? `/chip?tile=${c.ref}` : `/s/${c.ref}`, detail: c.reason ?? undefined }))));

  if (want(q, "visit")) sources.push(prisma.userVisit.findMany({
    where: { ...(q.userId ? { userId: q.userId } : {}), at }, orderBy: { at: "desc" }, take,
    select: { id: true, at: true, path: true, user: u },
  }).then((r) => r.map((v) => ({ key: `visit:${v.id}`, at: iso(v.at), kind: "visit" as const, userId: v.user.id, username: v.user.username, title: `Visited ${v.path}`, href: v.path }))));

  if (want(q, "staff")) sources.push(prisma.auditLog.findMany({
    where: { action: { startsWith: "admin." }, ...(q.userId ? { targetId: q.userId } : {}), createdAt: at }, orderBy: { createdAt: "desc" }, take,
    select: { id: true, createdAt: true, action: true, detail: true, targetId: true, actorId: true },
  }).then(async (r) => {
    const ids = Array.from(new Set(r.flatMap((a) => [a.actorId, a.targetId]).filter((x): x is string => !!x)));
    const names = new Map((await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, username: true } })).map((x) => [x.id, x.username]));
    return r.map((a) => ({ key: `staff:${a.id}`, at: iso(a.createdAt), kind: "staff" as const, userId: a.targetId, username: a.targetId ? names.get(a.targetId) ?? null : null,
      title: `${a.action.replace(/^admin\./, "").replace(/\./g, " ")} by ${a.actorId ? `@${names.get(a.actorId) ?? "staff"}` : "the system"}`, detail: a.detail ?? undefined }));
  }));

  return mergeTimeline(await Promise.all(sources), take);
}
