/**
 * POST /api/profile/photo — upload your profile photo: the request body is the image itself (image/webp or image/jpeg,
 * at most 64 KB; components/PhotoCropper.tsx makes a 256×256 one). Adults only. Checked from its bytes (lib/photo.ts):
 * no EXIF, no animation, at most 512×512. Refused for PHOTO_BLOCK_DAYS after an admin removed your last one.
 * DELETE /api/profile/photo — remove it; your pixel avatar shows again.
 */
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { isMinor } from "@/lib/privacy";
import { audit } from "@/lib/privacy-server";
import { MAX_PHOTO_BYTES, PHOTO_BLOCK_DAYS, checkPhoto, photoUrl } from "@/lib/photo";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (isMinor(user)) return NextResponse.json({ error: "Profile photos are for accounts 18 and over. Your pixel avatar stays." }, { status: 403 });
  const { success } = await rateLimit(request, { limit: 5, windowMs: 60 * 60_000, prefix: "photo", key: `user:${user.id}` });
  if (!success) return NextResponse.json({ error: "That's a lot of uploads. Try again in an hour." }, { status: 429 });
  if (Number(request.headers.get("content-length") ?? 0) > MAX_PHOTO_BYTES) return NextResponse.json({ error: "That photo is too large." }, { status: 413 });

  const prev = await prisma.userPhoto.findUnique({ where: { userId: user.id }, select: { removedAt: true } });
  if (prev?.removedAt && Date.now() - prev.removedAt.getTime() < PHOTO_BLOCK_DAYS * 86_400_000) {
    return NextResponse.json({ error: `An admin removed your last photo. You can upload a new one ${PHOTO_BLOCK_DAYS} days after that.` }, { status: 403 });
  }
  const bytes = new Uint8Array(await request.arrayBuffer());
  const checked = checkPhoto(bytes);
  if ("error" in checked) return NextResponse.json({ error: checked.error }, { status: 400 });

  const now = new Date();
  await prisma.$transaction([
    prisma.userPhoto.upsert({
      where: { userId: user.id },
      create: { userId: user.id, data: Buffer.from(bytes), mime: checked.mime, createdAt: now },
      update: { data: Buffer.from(bytes), mime: checked.mime, createdAt: now, removedAt: null },
    }),
    prisma.user.update({ where: { id: user.id }, data: { photoAt: now } }),
  ]);
  await audit(user.id, "photo.set", user.id);
  return NextResponse.json({ photo: photoUrl(user.username, now) });
}

export async function DELETE() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const prev = await prisma.userPhoto.findUnique({ where: { userId: user.id }, select: { removedAt: true } });
  // An admin's removal stays on record (it blocks re-uploads for a while); your own removal deletes the row.
  if (prev?.removedAt) await prisma.user.update({ where: { id: user.id }, data: { photoAt: null } });
  else await prisma.$transaction([
    prisma.userPhoto.deleteMany({ where: { userId: user.id } }),
    prisma.user.update({ where: { id: user.id }, data: { photoAt: null } }),
  ]);
  await audit(user.id, "photo.removed", user.id);
  return NextResponse.json({ photo: null });
}
