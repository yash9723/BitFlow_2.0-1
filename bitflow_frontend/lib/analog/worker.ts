/** lib/analog/worker.ts — the simulator (lib/analog/engine.ts) in a worker of its own, so that the page never waits for it. */
import { simulator, type Spice } from "./engine";
import { circuitById, measure, type Result, type Sizes } from "./circuits";

export type Ask = { circuit: string; sizes: Sizes };
export type Answer = { t: "ready" } | { t: "failed"; why: string } | { t: "result"; ask: Ask; result: Result; ms: number };
const say = (a: Answer) => (self as unknown as Worker).postMessage(a);
const file = async (n: string) => { const r = await fetch(`${self.location.origin}/analog/${n}.bin`); if (!r.ok || !r.body) throw new Error(`${n} didn't arrive (${r.status})`); return new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(); };
const ready: Promise<Spice> = Promise.all([file("spice"), file("models")]).then(([a, b]) => simulator(a, new TextDecoder().decode(b)));
ready.then(() => say({ t: "ready" }), (e) => say({ t: "failed", why: e instanceof Error ? e.message : String(e) }));
self.onmessage = async (e: MessageEvent<Ask>) => { try { const s = await ready, c = circuitById(e.data.circuit)!, t = performance.now(), result = measure(s, c, e.data.sizes); say({ t: "result", ask: e.data, result, ms: performance.now() - t }); } catch (x) { say({ t: "failed", why: x instanceof Error ? x.message : String(x) }); } };
