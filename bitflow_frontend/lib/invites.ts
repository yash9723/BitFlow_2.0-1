/**
 * lib/invites.ts — invite links (/join?ref=<username>). The link leaves a cookie; signing up within 30 days records
 * who invited you (User.referredById). The inviter gets INVITE_XP once you solve your first problem, so empty
 * sign-ups earn nothing, and at most MAX_CREDITED times. Invitees are only ever counted, never listed. Invite XP counts
 * towards total XP but not the weekly leaderboard (app/api/leaderboard). Server-side.
 */
import crypto from "crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { isMinor, PRIVACY_SELECT } from "@/lib/privacy";
import { awardXp } from "@/lib/xp";
import { countEvent } from "@/lib/events";

export const REF_COOKIE = "bf_ref";
export const INVITE_XP = 100;
export const MAX_CREDITED = 25;
export { INVITE_BADGE_AT } from "@/lib/achievements";   // "Recruiter": three invitees who solved a problem
const USERNAME = /^[A-Za-z0-9_.-]{1,40}$/;

/** The inviter named by `ref`, if they may invite: an adult who isn't banned. */
export async function inviterFor(ref: string | null | undefined) {
  if (!ref || !USERNAME.test(ref)) return null;
  const u = await prisma.user.findUnique({ where: { username: ref }, select: { id: true, username: true, bannedAt: true, ...PRIVACY_SELECT } });
  return u && !u.bannedAt && !isMinor(u) ? u : null;
}

/** At sign-up: the inviter's id from the cookie (cleared either way), or null. */
export async function takeReferrer(): Promise<string | null> {
  const jar = cookies();
  const ref = jar.get(REF_COOKIE)?.value;
  if (!ref) return null;
  jar.delete(REF_COOKIE);
  const u = await inviterFor(ref);
  if (u) await countEvent("invite-accepted");
  return u?.id ?? null;
}

/** The XpEvent source for an invitee: a hash of their id, so the inviter's own data download can't name them. */
export const inviteSource = (inviteeId: string) => `invite:${crypto.createHash("sha256").update(`invite:${inviteeId}`).digest("hex").slice(0, 24)}`;

/** After a user's first solve: credit whoever invited them (once per invitee, up to MAX_CREDITED). Never throws. */
export async function creditInviter(userId: string): Promise<void> {
  try {
    const me = await prisma.user.findUnique({ where: { id: userId }, select: { referredById: true } });
    if (!me?.referredById) return;
    const credited = await prisma.xpEvent.count({ where: { userId: me.referredById, source: { startsWith: "invite:" } } });
    if (credited < MAX_CREDITED) await awardXp(me.referredById, INVITE_XP, inviteSource(userId));
  } catch (err) {
    console.error("[invites] credit failed:", err);
  }
}

/** How many signed up with your link, and how many of them solved a problem (and earned you XP). */
export async function inviteCounts(userId: string): Promise<{ joined: number; solved: number }> {
  const [joined, solved] = await Promise.all([
    prisma.user.count({ where: { referredById: userId } }),
    prisma.xpEvent.count({ where: { userId, source: { startsWith: "invite:" } } }),
  ]);
  return { joined, solved };
}
