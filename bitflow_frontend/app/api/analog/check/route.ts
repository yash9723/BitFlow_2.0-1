/**
 * POST /api/analog/check { id, sizes } — somebody's sizes for a circuit of /analog, worked out again by the same simulator as on the page (lib/analog/engine.ts, public/analog/*.bin). It takes a
 * few thousandths of a second, so it needs none of the simulation servers. The first time every goal is met earns the circuit's XP.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { NextResponse } from "next/server";
import { circuitById, measure, met, sizesOf } from "@/lib/analog/circuits";
import { simulator, type Spice } from "@/lib/analog/engine";
import { getSessionUser, signInRequired } from "@/lib/auth-utils";
import { recordChallenge } from "@/lib/lesson-progress";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
let ready: Promise<Spice> | null = null;
const spice = () => (ready ??= (async () => { const [a, b] = await Promise.all(["spice", "models"].map((n) => readFile(join(process.cwd(), "public", "analog", `${n}.bin`)).then((z) => gunzipSync(z)))); return simulator(a, b.toString("utf8")); })().catch((e) => { ready = null; throw e; }));

export async function POST(request: Request) {
  const user = await getSessionUser(); if (!user) return signInRequired();
  const { success } = await rateLimit(request, { limit: 60, windowMs: 5 * 60_000, prefix: "analog-check", key: `user:${user.id}` }); if (!success) return NextResponse.json({ ok: false, error: "That's a lot of tries. Please wait a few minutes." }, { status: 429 });
  const body = (await request.json().catch(() => null)) as { id?: unknown; sizes?: unknown } | null, circuit = circuitById(body?.id); if (!circuit) return NextResponse.json({ ok: false, error: "There's no such circuit." }, { status: 404 });
  const sizes = sizesOf(circuit, body?.sizes); if (!sizes) return NextResponse.json({ ok: false, error: "Some of the sizes are missing." }, { status: 400 });
  let values: Record<string, number>; try { values = measure(await spice(), circuit, sizes).values; } catch (e) { ready = null; console.error("[analog] check", e); return NextResponse.json({ ok: false, error: "Our simulator stumbled over this one. Please change a size a little and try again." }, { status: 500 }); }
  const off = circuit.goals.filter((g) => !met(g, values[g.key])), right = off.length === 0; const xp = right ? await recordChallenge(user.id, `analog-${circuit.id}`, circuit.xp, JSON.stringify(sizes)) : 0;
  const say = right ? "Our server worked it out again, and every goal is met." : off.map((g) => `${g.name}: ${values[g.key].toFixed(g.digits)} ${g.unit}, and it should be ${g.how === "<" ? "below" : g.how === ">" ? "above" : "close to"} ${g.at}${g.by ? `, ${g.by} more or less` : ""}.`).join(" "); return NextResponse.json({ ok: true, right, say, xp });
}
