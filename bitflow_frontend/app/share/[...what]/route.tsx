/** /share/<what>: the picture a posted link shows (lib/share-pictures.tsx). An hour old at most, so a hidden tile or a changed name doesn't live on. */
import { ImageResponse } from "next/og";
import { SIZE, picture } from "@/lib/share-pictures";

export const dynamic = "force-dynamic";
export async function GET(_: Request, { params }: { params: { what: string[] } }) {
  const p = await picture(params.what);
  // "cache-control" in lower case: ImageResponse spells its own year-long one that way, and any other spelling is added to it.
  return p ? new ImageResponse(p, { ...SIZE, headers: { "cache-control": "public, max-age=3600, s-maxage=3600" } }) : new Response("There's no such picture.", { status: 404 });
}
