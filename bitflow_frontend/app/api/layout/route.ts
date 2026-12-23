/**
 * POST /api/layout — place and route a design into a chip layout (RTL to GDS) on the layout service
 * (lib/layout-start.ts, layout/app.py: LibreLane on SkyWater 130 nm).
 *
 * Body: { designCode, top, clock?: string | "" (no clock), periodNs?: 1..1000, language?: "verilog" | "vhdl",
 *         overrides?: { SETTING: value } (fix-sheet Apply; LibreLane only, at most 6) }
 * Returns { id, state, cached } at once; poll GET /api/layout/<id>. { busy: true } means someone else's layout is running:
 * send it again in a few seconds. Signed-in learners only; the limits are in lib/layout-start.ts.
 */
import { NextResponse } from "next/server";
import { designAsVerilog } from "@/lib/backend";
import { layoutConfigured } from "@/lib/layout";
import { startLayout } from "@/lib/layout-start";
import { getSessionUser, signInRequired } from "@/lib/auth-utils";
import { reportError } from "@/lib/error-log";

export const dynamic = "force-dynamic";
export const maxDuration = 120;   // a new machine for the job (lib/layout-start.ts)

const MAX_SOURCE_CHARS = 100_000;   // the service's limit (layout/flow.py MAX_VERILOG_BYTES)
const IDENT = /^[A-Za-z_]\w{0,63}$/;

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return signInRequired();
  if (!layoutConfigured()) return NextResponse.json({ error: "Chip layout isn't available yet." }, { status: 503 });

  const body = await request.json().catch(() => ({}));
  const { designCode, top } = body ?? {};
  if (typeof designCode !== "string" || !designCode.trim()) return NextResponse.json({ error: "designCode is required." }, { status: 400 });
  if (designCode.length > MAX_SOURCE_CHARS) return NextResponse.json({ error: "The design is over 100 KB." }, { status: 413 });
  if (typeof top !== "string" || !IDENT.test(top)) return NextResponse.json({ error: "top must be a module name." }, { status: 400 });
  const clock = body.clock === "" ? "" : typeof body.clock === "string" && IDENT.test(body.clock) ? body.clock : undefined;
  const period = Number(body.periodNs);
  const periodNs = Number.isFinite(period) ? Math.min(1000, Math.max(1, period)) : 10;
  // fix-sheet settings: shape checked here, names and ranges by the service (layout/flow.py check_overrides)
  const ov = body.overrides;
  const overrides = ov && typeof ov === "object" && !Array.isArray(ov) && Object.keys(ov).length <= 6 &&
    Object.entries(ov).every(([k, v]) => /^[A-Z][A-Z0-9_]{0,39}$/.test(k) && ["string", "number", "boolean"].includes(typeof v) && String(v).length <= 40)
    ? ov as Record<string, string | number | boolean> : undefined;
  if (ov !== undefined && !overrides) return NextResponse.json({ error: "Those settings can't be used." }, { status: 400 });

  try {
    const converted = await designAsVerilog(designCode, body.language);
    if ("error" in converted) return NextResponse.json({ error: converted.error }, { status: 422 });
    const s = await startLayout(request, user.id, { verilog: converted.verilog, top, clock, period_ns: periodNs, platform: "sky130hd", ...(overrides ? { overrides } : {}) });
    return s.ok ? NextResponse.json(s) : NextResponse.json({ error: s.error, busy: s.busy }, { status: s.status });
  } catch (err) {
    await reportError("[layout] service unreachable:", err);
    return NextResponse.json({ error: "The layout service didn't answer. Try again in a minute." }, { status: 502 });
  }
}
