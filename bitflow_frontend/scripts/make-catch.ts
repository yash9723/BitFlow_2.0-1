/**
 * scripts/make-catch.ts — puts AI mistakes on the list of Catch the AI (lib/catch/catches.json), at the end of it.
 *   YOWASP_YOSYS=<bundle.js> npx tsx scripts/make-catch.ts <drafts.json>
 * A draft is what a person writes: { id, title, model, asked, ask, code, rightCode, clocked, inputs, outputs, test, why, lines }. `code` is the
 * AI's answer, untouched; `rightCode` does what was asked. This turns both into gates, makes sure the AI's passes the test, and looks for the
 * shortest input that shows it's wrong. An entry whose id is on the list already is replaced where it stands, so nobody's number changes.
 */
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { MOST, play, type Port, type Rows } from "@/lib/catch/game";
import type { Kept } from "@/lib/catch/list";
import { compile, type Sim } from "@/lib/core/compile";
import type { BoardNetlist } from "@/lib/gate-sim";
import { packNet } from "@/lib/sumo/robot";
import { synthesize, type RunYosys } from "@/lib/synth/run";

const LIST = join(__dirname, "..", "lib/catch/catches.json");
export type Draft = Omit<Kept, "net" | "right" | "show">;

export async function gates(yosys: RunYosys, code: string, inputs: Port[], outputs: Port[], clocked: boolean): Promise<BoardNetlist> {
  const r = (await synthesize(yosys, "board", code)) as { ok: boolean; error?: string } & BoardNetlist; assert.ok(r.ok, r.error);
  const want = Object.fromEntries([...(clocked ? [["clk", 1], ["rst", 1]] : []), ...inputs, ...outputs].map(([n, w]) => [n, w]));
  assert.deepEqual(Object.fromEntries(Object.entries(r.ports).map(([n, p]) => [n, p.bits.length])), want, "the module has the ports it was asked for");
  return { ports: r.ports, cells: r.cells };
}
/** A repeatable stream of inputs, with the values that tend to matter more often than chance would have them. */
export function maker(seed: number) {
  const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n, one = (w: number) => { const top = 2 ** w; return rnd(3) ? rnd(top) : [0, 1, top - 1, top >> 1, (top >> 1) - 1, 2 % top][rnd(6)]; };
  return (inputs: Port[], cycles: number): Rows => { const hold = rnd(3); let last = inputs.map(([, w]) => one(w)); return Array.from({ length: cycles }, () => (last = inputs.map(([, w], i) => (hold && rnd(4) ? last[i] : one(w))))); };
}
type Shape = Pick<Kept, "clocked" | "inputs" | "outputs">;
export const differ = (a: Sim, b: Sim, c: Shape, rows: Rows) => { const x = play(a, c, rows), y = play(b, c, rows); for (let t = 0; t < rows.length; t++) for (let o = 0; o < c.outputs.length; o++) if (x[t][o] !== y[t][o]) return { cycle: t, output: o }; return null; };

/** The shortest input that shows two designs apart, and where: found by trying, then cut down as far as it goes. */
export function shortest(a: Sim, b: Sim, c: Shape, tries = 60_000): Kept["show"] | null {
  const make = maker(7); let best: Rows | null = null; const cut = (rows: Rows) => { const d = differ(a, b, c, rows); return d && rows.slice(0, d.cycle + 1); };
  for (let k = 0; k < tries && best?.length !== 1; k++) { const got = cut(make(c.inputs, c.clocked ? 1 + (k % Math.min(MOST, best ? best.length - 1 : MOST)) : 1)); if (got && (!best || got.length < best.length)) best = got; }
  if (!best) return null;
  for (let again = true; again;) {
    again = false; const options = [...best.map((_, i) => best!.filter((_, k) => k !== i)).filter((r) => r.length), ...best.flatMap((r, i) => r.flatMap((v, j) => (v ? [0, 1].filter((z) => z < v).map((z) => best!.map((q, k) => (k === i ? q.map((u, m) => (m === j ? z : u)) : q))) : [])))];
    for (const o of options) { const got = cut(o); if (got && got.length <= best.length && (got.length < best.length || got.flat().reduce((s, v) => s + v, 0) < best.flat().reduce((s, v) => s + v, 0))) { best = got; again = true; break; } }
  }
  return { rows: best, claim: differ(a, b, c, best)! };
}

if (process.argv[1]?.includes("make-catch")) void (async () => {
  const { runYosys } = (await import(pathToFileURL(process.env.YOWASP_YOSYS!).href)) as { runYosys: RunYosys };
  let list: Kept[] = []; try { list = JSON.parse(readFileSync(LIST, "utf8")); } catch { /* the first ones */ }
  for (const d of JSON.parse(readFileSync(process.argv[2], "utf8")) as Draft[]) {
    const ai = await gates(runYosys, d.code, d.inputs, d.outputs, d.clocked), right = await gates(runYosys, d.rightCode, d.inputs, d.outputs, d.clocked), a = compile(ai), b = compile(right);
    assert.equal(differ(a, b, d, d.test), null, `${d.id}: the AI's design passes the test`);
    const show = shortest(a, b, d); assert.ok(show, `${d.id}: found nothing wrong with it`);
    const kept: Kept = { ...d, net: packNet(ai), right: packNet(right), show }, at = list.findIndex((x) => x.id === d.id); if (at < 0) list.push(kept); else list[at] = kept;
    console.log(`${String(at < 0 ? list.length : at + 1).padStart(3)}  ${d.id}: ${ai.cells.length} gates, wrong after ${show.rows.length}: ${d.outputs[show.claim.output][0]} is ${play(a, d, show.rows)[show.claim.cycle][show.claim.output]}, should be ${play(b, d, show.rows)[show.claim.cycle][show.claim.output]}  ${JSON.stringify(show.rows)}`);
  }
  writeFileSync(LIST, JSON.stringify(list, null, 1) + "\n");
})();
