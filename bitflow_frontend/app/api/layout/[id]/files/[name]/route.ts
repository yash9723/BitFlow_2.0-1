/** GET /api/layout/<id>/files/<name> — a finished job's layout picture (.webp, or .png from LibreLane) or GDS, streamed from the service. */
import { NextResponse } from "next/server";
import { LAYOUT_FILES, isJobId, layoutFetch } from "@/lib/layout";
import { getSessionUser, signInRequired } from "@/lib/auth-utils";

export const dynamic = "force-dynamic";
export const maxDuration = 120;   // streaming a big GDS through

export async function GET(_req: Request, { params }: { params: { id: string; name: string } }) {
  const user = await getSessionUser();
  if (!user) return signInRequired();
  if (!isJobId(params.id) || !(LAYOUT_FILES as readonly string[]).includes(params.name)) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  try {
    const gds = params.name.endsWith(".gds");
    // a GDS can be megabytes, and the timeout also covers streaming the body (the in-browser viewer reads it whole)
    const res = await layoutFetch(`/jobs/${params.id}/files/${params.name}`, user.id, {}, gds ? 120_000 : 20_000);
    if (!res.ok || !res.body) return NextResponse.json({ error: "Not found." }, { status: res.status === 200 ? 404 : res.status });
    // fetch decompresses a gzipped body but keeps the compressed length: pass the length on only for an uncompressed one
    const length = res.headers.get("content-encoding") ? null : res.headers.get("content-length");
    return new NextResponse(res.body, {
      headers: {
        ...(length ? { "Content-Length": length } : {}),   // lets the GDS viewer refuse an oversized file before reading it
        "Content-Type": gds ? "application/octet-stream" : params.name.endsWith(".png") ? "image/png" : "image/webp",
        "Cache-Control": "private, max-age=86400, immutable",   // a job id is a hash of its inputs: the file never changes
        ...(gds ? { "Content-Disposition": `attachment; filename="${params.id.slice(0, 8)}.gds"` } : {}),
      },
    });
  } catch {
    return NextResponse.json({ error: "The layout service didn't answer." }, { status: 502 });
  }
}
