/**
 * POST /api/email/unsubscribe?u=&k=&s= — turn off one kind of email (k = digest | notify | streak) or all of it, with
 * the signed link from the message (lib/email.ts unsubscribeSig), no sign-in. Mail clients call it from the
 * List-Unsubscribe-Post header (body "List-Unsubscribe=One-Click"); the /unsubscribe page's button posts here too
 * and is sent back to that page.
 */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { EMAIL_KINDS, parseEmailPrefs, unsubscribeOk } from "@/lib/email";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const q = new URL(request.url).searchParams;
  const u = q.get("u") ?? "", k = q.get("k") ?? "", s = q.get("s") ?? "";
  if (!unsubscribeOk(u, k, s)) return NextResponse.json({ error: "This unsubscribe link isn't valid." }, { status: 400 });
  const user = await prisma.user.findUnique({ where: { id: u }, select: { emailPrefs: true } });
  if (user) {
    const prefs = parseEmailPrefs(user.emailPrefs);
    for (const kind of EMAIL_KINDS) if (k === "all" || k === kind) prefs[kind] = false;
    await prisma.user.update({ where: { id: u }, data: { emailPrefs: JSON.stringify(prefs) } });
  }
  const form = await request.formData().catch(() => null);
  if (form?.get("from") === "page") return NextResponse.redirect(new URL(`/unsubscribe?done=${k}`, request.url), 303);
  return NextResponse.json({ ok: true });
}
