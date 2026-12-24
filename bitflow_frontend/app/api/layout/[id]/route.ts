/**
 * GET /api/layout/<id> — a layout job's state, stage and (when done) results; see app/api/layout/route.ts. It answers when
 * something changes or after about 20 seconds, so ask again at once.
 */
import { NextResponse } from "next/server";
import { LAYOUT_FILES, isJobId } from "@/lib/layout";
import { layoutNews } from "@/lib/layout-start";
import { getSessionUser, signInRequired } from "@/lib/auth-utils";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const user = await getSessionUser();
  if (!user) return signInRequired();
  if (!isJobId(params.id)) return NextResponse.json({ error: "No such job." }, { status: 404 });
  try {
    const res = await layoutNews(params.id, user.id);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return NextResponse.json({ error: res.status === 404 ? "The machine has let this layout go. Run it again." : data?.detail || "The layout service didn't answer." }, { status: res.status });
    // Only what the page shows: not the service's internal fields.
    const { id, state, stage, message, results, position, files, period_ns, clock, top } = data;
    return NextResponse.json({ id, state, stage, message, results, position, files: Array.isArray(files) ? files.filter((f) => (LAYOUT_FILES as readonly string[]).includes(f)) : files, periodNs: period_ns, clock, top });
  } catch {
    return NextResponse.json({ error: "The layout service didn't answer." }, { status: 502 });
  }
}
