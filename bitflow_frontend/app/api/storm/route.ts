/**
 * POST /api/storm — save a BitStorm sweep (lib/storm.ts) and measure its finalists on the server.
 *
 * Body: { title, spec: StormSpec, points: [{ passed, metrics: { gates, depth, ffBits }, note? }] in variantsOf(spec) order,
 *         finalists: indices of up to MAX_FINALISTS points that passed }.
 * The server rebuilds every variant from the spec (a point's parameters can't be made up), keeps only the
 * browser-measured fields it was sent, then for each finalist runs the testbench again and Sky130 synthesis with
 * OpenSTA itself. A finalist the server couldn't measure (heavy-job budget used up, backend error) is left
 * unmeasured, never marked failed. The row is written as "measuring" first, so a run that outlives the
 * function's time limit still shows up. Returns { id, url }.
 */
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { heavyBudget } from "@/lib/heavy-limit";
import { getSessionUser, signInRequired } from "@/lib/auth-utils";
import { asicOnBackend, simulateOnBackend } from "@/lib/backend";
import { sentinelPassed } from "@/lib/regression";
import { reportError } from "@/lib/error-log";
import { YOWASP_YOSYS } from "@/lib/synth/run";
import { BROWSER_KEYS, MAX_FINALISTS, specProblem, variantSource, variantsOf, type StormPoint, type StormSpec } from "@/lib/storm";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** One finalist, measured here: the testbench, then Sky130 area, Fmax, slack and power. */
async function measure(request: Request, userId: string, spec: StormSpec, p: StormPoint): Promise<StormPoint> {
  const src = variantSource(spec, p);
  if (typeof src === "string") return { ...p, serverPassed: null, note: src };
  const sim = await simulateOnBackend({ design_v: src.design, testbench_v: src.testbench, timeout: 30 });
  if (sim.status !== 200) return { ...p, serverPassed: null, note: `The simulator answered ${sim.status}; not measured.` };
  const passed = sentinelPassed(!!sim.data?.success, String(sim.data?.stdout ?? ""));
  if (!passed) return { ...p, serverPassed: false, note: "Failed its testbench on the server." };
  if (await heavyBudget(request, userId)) return { ...p, serverPassed: true, note: "Server busy: Sky130 not measured." };
  const asic = await asicOnBackend({ design_v: src.design, testbench_v: null, period_ns: spec.periodNs, clock: spec.clock });
  if (asic.status !== 200 || !asic.data?.ok) return { ...p, serverPassed: true, note: `Sky130 run failed: ${String(asic.data?.error ?? asic.data?.detail ?? asic.status).slice(0, 200)}` };
  const t = asic.data.timing ?? {};
  const watts = num(asic.data.power?.total);
  return { ...p, serverPassed: true, note: undefined, metrics: { ...p.metrics, areaUm2: num(asic.data.areaUm2), fmaxMhz: num(t.fmaxMhz), wnsNs: num(t.wnsNs),
                                               powerMw: watts === null ? null : +(watts * 1000).toPrecision(4) } };   // OpenSTA reports watts
}

export async function POST(request: Request) {
  const me = await getSessionUser();
  if (!me) return signInRequired();
  const { success } = await rateLimit(request, { limit: 10, windowMs: 60 * 60_000, prefix: "storm", key: `user:${me.id}` });
  if (!success) return NextResponse.json({ error: "That's a lot of BitStorm runs for one hour. Try again later." }, { status: 429 });

  const body = await request.json().catch(() => null);
  const spec = body?.spec as StormSpec;
  const bad = specProblem(spec);
  if (bad) return NextResponse.json({ error: bad }, { status: 400 });
  const spec2: StormSpec = { designs: spec.designs.map((d) => ({ name: d.name, code: d.code })), testbench: spec.testbench,
                             params: spec.params.map((p) => ({ name: p.name, values: p.values })), periodNs: spec.periodNs, clock: spec.clock,
                             tools: { yosys: YOWASP_YOSYS } };
  const variants = variantsOf(spec2);
  if (!Array.isArray(body?.points) || body.points.length !== variants.length) return NextResponse.json({ error: "One result per variant, in order." }, { status: 400 });
  const points: StormPoint[] = variants.map((v, i) => {
    const sent = body.points[i] ?? {};
    return { ...v, passed: typeof sent.passed === "boolean" ? sent.passed : null,
             metrics: Object.fromEntries(BROWSER_KEYS.map((k) => [k, num(sent.metrics?.[k])])),
             ...(typeof sent.note === "string" && sent.note ? { note: sent.note.slice(0, 300) } : {}) };
  });
  const finalists: number[] = Array.isArray(body?.finalists) ? [...new Set<number>(body.finalists)] : [];
  if (finalists.length > MAX_FINALISTS || finalists.some((i) => !Number.isInteger(i) || !points[i]?.passed)) {
    return NextResponse.json({ error: `Up to ${MAX_FINALISTS} finalists, each a variant that passed its testbench.` }, { status: 400 });
  }
  const title = typeof body?.title === "string" && body.title.trim() ? body.title.trim().slice(0, 120) : "BitStorm sweep";

  const run = await prisma.stormRun.create({
    data: { id: crypto.randomBytes(9).toString("base64url"), userId: me.id, title, spec: JSON.stringify(spec2), points: JSON.stringify(points) },
    select: { id: true },
  });
  // Two at a time (the simulator runs two heavy jobs at once), saving after each, so a run cut off by the time
  // limit keeps what it measured.
  let next = 0;
  const measurer = async () => {
    while (next < finalists.length) {
      const i = finalists[next++];
      points[i] = await measure(request, me.id, spec2, points[i])
        .catch(async (err) => { await reportError("[storm] measuring a finalist failed:", err); return { ...points[i], serverPassed: null, note: "The server couldn't measure this one." }; });
      await prisma.stormRun.update({ where: { id: run.id }, data: { points: JSON.stringify(points) } });
    }
  };
  await Promise.all([measurer(), measurer()]);
  await prisma.stormRun.update({ where: { id: run.id }, data: { points: JSON.stringify(points), status: "done", finishedAt: new Date() } });
  return NextResponse.json({ id: run.id, url: `/storm/${run.id}` });
}
