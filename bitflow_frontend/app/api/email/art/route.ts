/**
 * GET /api/email/art?k=<scene>&d=<data>&s=<sig> — the animated header of an email (lib/email-art), drawn from
 * the signed data in the URL (lib/email.ts artUrl). No database read and nothing about the reader is logged;
 * the same URL always gives the same bytes, so the CDN keeps it for a year.
 */
import { artOk } from "@/lib/email";
import { cleanData, isScene, scene } from "@/lib/email-art/scenes";
import { sceneGif } from "@/lib/email-art/gif";

export const runtime = "nodejs";

const notFound = () => new Response("Not found", { status: 404 });

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const k = q.get("k") ?? "", d = q.get("d") ?? "", s = q.get("s") ?? "";
  if (!isScene(k) || d.length > 600 || !artOk(k, d, s)) return notFound();
  let raw: unknown;
  try { raw = JSON.parse(Buffer.from(d, "base64url").toString("utf8")); } catch { return notFound(); }
  const gif = sceneGif(scene(k, cleanData(raw)));
  return new Response(Buffer.from(gif), { headers: { "Content-Type": "image/gif", "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable" } });
}
