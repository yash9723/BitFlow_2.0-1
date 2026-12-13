import { NextResponse } from "next/server";
import { destroySession, getSessionUser, verifyPassword } from "@/lib/auth-utils";
import { checkAchievements } from "@/lib/achievements-server";
import { rateLimit } from "@/lib/rate-limit";
import { prisma } from "@/lib/prisma";
import { profileStats } from "@/lib/profile";
import { reportError } from "@/lib/error-log";
import { isMinor } from "@/lib/privacy";
import { audit, deleteAccount } from "@/lib/privacy-server";
import { profileEdit } from "@/lib/identity";
import { lookEdit } from "@/lib/look";

export const dynamic = "force-dynamic";

// GET /api/profile — aggregated stats for the logged-in user's profile page (lib/profile.ts)
export async function GET(request: Request) {
  try {
    const userId = (await getSessionUser())?.id;
    // Your own profile (the dashboard loads it): store any achievement you've newly earned, at most every 5 minutes.
    if (userId && (await rateLimit(request, { limit: 1, windowMs: 5 * 60_000, prefix: "ach", key: userId })).success) {
      await checkAchievements(userId);
    }
    const data = userId ? await profileStats(userId) : null;
    return NextResponse.json(data ?? { user: null });
  } catch (err) {
    await reportError("Profile fetch error:", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

// PATCH /api/profile { avatar?, bio?, links?, pinned? } | { look } | { publicProfile?: boolean } | { indexable: boolean } | { nomineeName?, nomineeContact? } —
// opt in or out of the public page /u/<username> (never for under-18s) and of search engines listing it and your repos,
// or name the person who may exercise your data rights if you can't (DPDP s.14; empty strings remove the nominee).
export async function PATCH(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  // { avatar?, bio?, links?, pinned? }: what /u/<username> shows about you (lib/identity.ts)
  if (["avatar", "bio", "links", "pinned"].some((k) => k in (body ?? {}))) {
    const { success } = await rateLimit(request, { limit: 30, windowMs: 10 * 60_000, prefix: "profile-edit", key: `user:${user.id}` });
    if (!success) return NextResponse.json({ error: "Too many changes. Please wait a few minutes." }, { status: 429 });
    const edit = profileEdit(body, isMinor(user));
    if ("error" in edit) return NextResponse.json({ error: edit.error }, { status: 400 });
    if (edit.data.pinned) {   // only your own public work can be pinned
      const refs: string[] = JSON.parse(edit.data.pinned);
      const shares = refs.filter((r) => r.startsWith("s:")).map((r) => r.slice(2));
      const ips = refs.filter((r) => r.startsWith("ip:")).map((r) => r.slice(3));
      const [s, p] = await Promise.all([
        prisma.sharedDesign.count({ where: { id: { in: shares }, ownerId: user.id, public: true } }),
        prisma.ipPackage.count({ where: { name: { in: ips }, ownerId: user.id } }),
      ]);
      if (s !== shares.length || p !== ips.length) return NextResponse.json({ error: "You can only pin your own public designs and IP blocks." }, { status: 400 });
    }
    await prisma.user.update({ where: { id: user.id }, data: edit.data });
    return NextResponse.json({ ok: true, ...edit.data });
  }
  // { look: { banner?, accent?, status?, readme? } }: how /u/<username> looks (lib/look.ts); adults only
  if ("look" in (body ?? {})) {
    const { success } = await rateLimit(request, { limit: 30, windowMs: 10 * 60_000, prefix: "profile-edit", key: `user:${user.id}` });
    if (!success) return NextResponse.json({ error: "Too many changes. Please wait a few minutes." }, { status: 429 });
    const current = await prisma.user.findUnique({ where: { id: user.id }, select: { look: true } });
    const edit = lookEdit(body.look, current?.look ?? null, isMinor(user));
    if ("error" in edit) return NextResponse.json({ error: edit.error }, { status: 400 });
    await prisma.user.update({ where: { id: user.id }, data: { look: edit.look } });
    return NextResponse.json({ ok: true, look: edit.look });
  }
  if ("nomineeName" in (body ?? {}) || "nomineeContact" in (body ?? {})) {
    const clean = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 120) : "");
    const nomineeName = clean(body.nomineeName), nomineeContact = clean(body.nomineeContact);
    if (!!nomineeName !== !!nomineeContact) return NextResponse.json({ error: "Give both the nominee's name and how to contact them." }, { status: 400 });
    await prisma.user.update({ where: { id: user.id }, data: { nomineeName: nomineeName || null, nomineeContact: nomineeContact || null } });
    await audit(user.id, nomineeName ? "consent.nominee.set" : "consent.nominee.removed", user.id);
    return NextResponse.json({ nomineeName: nomineeName || null, nomineeContact: nomineeContact || null });
  }
  if (typeof body?.indexable === "boolean") {
    await prisma.user.update({ where: { id: user.id }, data: { indexable: body.indexable } });
    return NextResponse.json({ indexable: body.indexable });
  }
  if (typeof body?.publicProfile !== "boolean") {
    return NextResponse.json({ error: "publicProfile must be true or false." }, { status: 400 });
  }
  if (body.publicProfile && isMinor(user)) {
    return NextResponse.json({ error: "Public profiles aren't available for students under 18." }, { status: 403 });
  }
  await prisma.user.update({ where: { id: user.id }, data: { publicProfile: body.publicProfile } });
  return NextResponse.json({ publicProfile: body.publicProfile });
}

// DELETE /api/profile { password, confirm: "delete" } — delete your account and everything in it
// (progress, submissions, projects, share links, certificates, comments, the classes you teach).
// Admin accounts can't delete themselves here, so the site can't lose its admin by accident.
export async function DELETE(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { success } = await rateLimit(request, { limit: 5, windowMs: 10 * 60_000, prefix: "delete-account", key: `user:${user.id}` });
  if (!success) return NextResponse.json({ error: "Too many attempts. Please wait a few minutes." }, { status: 429 });
  if (user.role === "ADMIN") return NextResponse.json({ error: "Admin accounts can't be deleted from the profile page." }, { status: 403 });

  const { password, confirm } = await request.json().catch(() => ({}));
  if (confirm !== "delete") return NextResponse.json({ error: 'Type "delete" to confirm.' }, { status: 400 });
  const row = await prisma.user.findUnique({ where: { id: user.id }, select: { password: true } });
  if (!row || typeof password !== "string" || !verifyPassword(password, row.password).ok) {
    return NextResponse.json({ error: "That password is wrong." }, { status: 400 });
  }
  try {
    await deleteAccount(user.id, user.id, "deleted by the user (erasure / consent withdrawn)");
  } catch (err) {
    await reportError("Account deletion failed:", err);
    return NextResponse.json({ error: "The account couldn't be deleted. Please try again." }, { status: 500 });
  }
  await destroySession();
  return NextResponse.json({ ok: true });
}
