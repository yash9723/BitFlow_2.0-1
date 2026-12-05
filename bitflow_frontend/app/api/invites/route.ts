/**
 * GET /api/invites — your invite link and how it's doing (lib/invites.ts): how many joined with it and how many of
 * them solved a problem (each earned you INVITE_XP). Adults only; never who.
 */
import { NextResponse } from "next/server";
import { getSessionUser, signInRequired } from "@/lib/auth-utils";
import { isMinor } from "@/lib/privacy";
import { INVITE_XP, MAX_CREDITED, inviteCounts } from "@/lib/invites";

export const dynamic = "force-dynamic";

export async function GET() {
  const me = await getSessionUser();
  if (!me) return signInRequired();
  if (isMinor(me) || me.usernamePending) return NextResponse.json({ allowed: false });
  return NextResponse.json({ allowed: true, path: `/join?ref=${encodeURIComponent(me.username)}`, xp: INVITE_XP, max: MAX_CREDITED, ...(await inviteCounts(me.id)) });
}
