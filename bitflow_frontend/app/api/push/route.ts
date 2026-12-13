/**
 * /api/push — notifications on this device (Web Push; lib/push-server.ts sends them, public/sw.js shows them).
 *   GET                                     { publicKey } to subscribe with, or { off: true } until VAPID keys are set
 *   POST { endpoint, keys: {p256dh, auth} } keep this device's push address (refused for an under-18 without consent)
 *   DELETE { endpoint }                     forget it
 */
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";
import { guardianPending, PRIVACY_SELECT } from "@/lib/privacy";
import { vapidKeys } from "@/lib/push-server";

export const dynamic = "force-dynamic";

const str = (v: unknown, max: number) => (typeof v === "string" && v.length > 0 && v.length <= max ? v : null);

export async function GET() {
  const keys = vapidKeys();
  return NextResponse.json(keys ? { publicKey: keys.publicKey } : { off: true });
}

export async function POST(request: Request) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!vapidKeys()) return NextResponse.json({ error: "Notifications aren't switched on for BitFlow yet." }, { status: 503 });
  const user = await prisma.user.findUnique({ where: { id: session.id }, select: PRIVACY_SELECT });
  if (guardianPending(user)) return NextResponse.json({ error: "Notifications need a parent's consent first." }, { status: 403 });

  const body = await request.json().catch(() => null) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  const endpoint = str(body?.endpoint, 1000), p256dh = str(body?.keys?.p256dh, 200), auth = str(body?.keys?.auth, 100);
  let ok = false;
  try { ok = !!endpoint && new URL(endpoint).protocol === "https:"; } catch { ok = false; }
  if (!ok || !p256dh || !auth) return NextResponse.json({ error: "That isn't a push subscription." }, { status: 400 });

  // At most 10 devices each: the oldest go first.
  const old = await prisma.pushSubscription.findMany({ where: { userId: session.id, endpoint: { not: endpoint! } }, orderBy: { createdAt: "desc" }, skip: 9, select: { id: true } });
  if (old.length) await prisma.pushSubscription.deleteMany({ where: { id: { in: old.map((s) => s.id) } } });
  await prisma.pushSubscription.upsert({
    where: { endpoint: endpoint! },
    create: { userId: session.id, endpoint: endpoint!, p256dh, auth },
    update: { userId: session.id, p256dh, auth },
  });
  return NextResponse.json({ on: true });
}

export async function DELETE(request: Request) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await request.json().catch(() => null) as { endpoint?: unknown } | null;
  const endpoint = str(body?.endpoint, 1000);
  if (endpoint) await prisma.pushSubscription.deleteMany({ where: { endpoint, userId: session.id } });
  return NextResponse.json({ on: false });
}
