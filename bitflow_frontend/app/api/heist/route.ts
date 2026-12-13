/**
 * GET /api/heist — Silicon Heist season overview (lib/heist/server.ts overview): challenges without their sources,
 * solve counts, first blood, the board, and the viewer's own progress when signed in. Open to guests.
 */
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth-utils";
import { overview } from "@/lib/heist/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  return NextResponse.json(await overview(user?.id ?? null));
}
