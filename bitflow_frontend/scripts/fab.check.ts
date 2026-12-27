/**
 * scripts/fab.check.ts — is /fab right (lib/fab)? KLayout, a layout tool that shares nothing with us, sliced the same piece of the same chip along 60 lines and judged 700 specks of
 * dust; scripts/fab-judge.json has what it said. Our wafer has to agree, step by step has to matter (a recipe with a step missing gives a wrong chip), the masks come in
 * SkyWater's order, the yield is the textbook's, and every case leaves exactly one suspect.
 */
import assert from "node:assert/strict";
import { compile } from "@/lib/core/compile";
import { stuck } from "@/lib/chip/faults";
import { toNet } from "@/lib/chip/tile";
import { designOf } from "@/lib/fab/carry";
import { SPOTS } from "@/lib/fab/case";
import { CASES, judge as verdict, open } from "@/lib/fab/cases";
import chipJson from "@/lib/fab/chip.json";
import { GND, floorOf, harmOf, near, pieces, testerOf, type Speck } from "@/lib/fab/dust";
import { SILICON, type Span, type Wafer } from "@/lib/fab/grow";
import pieceJson from "@/lib/fab/piece.json";
import { masksAlong, type Piece } from "@/lib/fab/piece";
import { LI, METALS, RECIPE, make, type Step } from "@/lib/fab/recipe";
import { chipOf, run, shareOf, type Design } from "@/lib/fab/run";
import { layerInfo } from "@/lib/gds/sky130";
import first from "@/lib/live/start.json";
import judged from "./fab-judge.json";

const piece = pieceJson as unknown as Piece, design = chipJson as unknown as Design, J = judged as unknown as { by: string; lines: [axis: "h" | "v", at: number, seen: Record<string, number[]>][]; specks: [number, string, number, number, number, number[] | Record<string, number[][]>][] };

// ── Making it ─────────────────────────────────────────────────────────────────
const tiny = 0.0011, clip = (a: Span[]) => a.filter((s) => s[1] - s[0] > tiny), same = (a: Span[], b: Span[]) => a.length === b.length && a.every((s, i) => Math.abs(s[0] - b[i][0]) < tiny && Math.abs(s[1] - b[i][1]) < tiny);
const union = (...l: Span[][]) => { const o: Span[] = []; for (const s of l.flat().sort((p, q) => p[0] - q[0])) { const e = o[o.length - 1]; if (e && s[0] <= e[1] + 1e-6) e[1] = Math.max(e[1], s[1]); else o.push([...s]); } return o; };
const minus = (a: Span[], b: Span[]) => { let o = a.map((s): Span => [...s]); for (const [p, q] of b) o = o.flatMap(([x, y]): Span[] => (q <= x || p >= y ? [[x, y]] : ([[x, p], [q, y]] as Span[]).filter((s) => s[1] - s[0] > 1e-6))); return o; };
let count = 0;
/** What's wrong with a finished slice, according to what KLayout saw along the same line. */
function wrong(w: Wafer, seen: Record<string, number[]>, end: number): string[] {
  const j = (k: string): Span[] => { const l = seen[k] ?? [], o: Span[] = []; for (let i = 0; i < l.length; i += 2) o.push([l[i] / 1000, l[i + 1] / 1000]); return o; }, all: Span[] = [[0, end]], both = (a: Span[], b: Span[]) => minus(a, minus(all, b));
  const active = union(j("65/20"), j("65/44")), gate = j("66/20"), wide = union(gate.map(([a, b]): Span => [Math.max(0, a - 0.03), Math.min(end, b + 0.03)])), licon = j(LI.via), doped = (k: string) => minus(both(active, j(k)), wide);
  const want: [string, Span[], Span[]][] = [
    ["silicon", w.where(SILICON, 0.001, 0.32), active], ["trenches", w.where("field", 0.001, 0.326), minus(all, active)], ["n-well", w.where("nwell", -0.6, -0.1), j("64/20")], ["p-well", w.where("pwell", -0.5, -0.1), minus(all, j("64/20"))],
    ["gates", w.where("poly", 0.3263, 0.5061), gate], ["gate oxide", w.where("gate", 0.3223, 0.3261), both(active, gate)], ["spacers", w.where("spacer", 0.33, 0.506), minus(wide, gate)], ["tips", w.where("ntip", 0.27, 0.322), both(minus(wide, gate), both(active, j("93/44")))],
    ["n+", w.where("n+", 0.2063, 0.3221), doped("93/44")], ["p+", w.where("p+", 0.2063, 0.3221), doped("94/20")], ["contacts", w.where("tungsten", 0.5063, 0.936), licon], ["contacts to silicon", w.where("tungsten", 0.3263, 0.936), minus(licon, gate)], ["first wires", w.where("tin", LI.z + 1e-4, LI.z + LI.t - 1e-4), j(LI.layer)],
    ...METALS.flatMap((m): [string, Span[], Span[]][] => [[`contacts to metal ${m.n}`, w.where("tungsten", m.from + 1e-4, m.z - 1e-4), j(m.via)], [`metal ${m.n}`, w.where("metal", m.z + 1e-4, m.z + m.t - 1e-4), j(m.layer)], [`contacts to metal ${m.n} stop where they should`, w.where("tungsten", m.from - 0.005, m.z - 1e-4), []]]),
    ["seal", w.where("seal", 6.64, 6.95), j("72/20")],
  ];
  return want.filter(([, got, right]) => { count += right.length; return !same(clip(got), clip(right)); }).map(([name]) => name);
}
const slice = ([axis, at]: (typeof J.lines)[number], recipe?: Step[]) => make(masksAlong(piece, axis, at), 0, axis === "h" ? piece.w : piece.h, recipe), end = (l: (typeof J.lines)[number]) => (l[0] === "h" ? piece.w : piece.h);
for (const l of J.lines) assert.deepEqual(wrong(slice(l), l[2], end(l)), [], `a slice ${l[0]} at ${l[1]} is what ${J.by} measured`);
const total = count, broken = (recipe: Step[]) => J.lines.some((l) => { try { return wrong(slice(l, recipe), l[2], end(l)).length > 0; } catch { return true; } });
for (const s of RECIPE) assert.ok(broken(RECIPE.filter((x) => x !== s)), `without "${s.id}" the chip comes out wrong`);
for (const m of [...METALS, { ...LI, n: 0 }]) { const k = layerInfo(m.layer), v = layerInfo(m.via); assert.ok(Math.abs(k.z! - m.z) < 1e-9 && Math.abs(k.t - m.t) < 1e-9, `${k.name} is as high here as in the layout viewer`); assert.ok(Math.abs(v.z! + v.t - m.z) < 1e-4, `${v.name} reaches up to ${k.name}`); }
// skywater-pdk.readthedocs.io/en/main/rules/masks.html, the ones used in SKY130
const LIST = "FOM DNM NWM HVTPM LVTNM HVTRM TUNM ONOM LVOM RPM P1M NTM HVNTM LDNTM NPCM PSDM NSDM LICM1 LI1M CTM1 MM1 VIM MM2 VIM2 MM3 VIM3 MM4 VIM4 MM5 NSM PDM".split(" "), used = RECIPE.flatMap((s) => (s.mask ? [LIST.indexOf(s.mask)] : []));
assert.ok(used.every((p, i) => p >= 0 && (!i || p > used[i - 1])), "the masks come in SkyWater's order");
assert.ok(RECIPE.every((s) => s.title.length > 8 && s.say.length > 40), "every step is explained"); assert.equal(new Set(RECIPE.map((s) => s.id)).size, RECIPE.length);
console.log(`fab: ${RECIPE.length} steps make ${J.lines.length} slices, ${total} pieces, as ${J.by} measured them`);

// ── Dust ──────────────────────────────────────────────────────────────────────
const f = floorOf(chipOf(design)); assert.equal(f.chip.failed.length, 0); let harmful = 0;
for (const [layer, k, r, x, y, says] of J.specks) {
  const s: Speck = { layer, kind: k === "e" ? "extra" : "missing", r, x, y }, h = harmOf(f, s); if (h) harmful++;
  if (Array.isArray(says)) { assert.deepEqual(h && "joins" in h ? h.joins : [], says, `a speck at ${x}, ${y} joins what ${J.by} says`); continue; }
  const got: Record<string, number[][]> = {}; for (const t of near(f, s)) if (t.nodes.length) (got[t.net] ??= []).push(...pieces(f, t, s).map((g) => g.filter((n) => f.contacts.has(n)).sort((a, b) => a - b)).filter((g) => g.length)); for (const g of Object.values(got)) g.sort((a, b) => a[0] - b[0]);
  assert.deepEqual(got, says, `a speck at ${x}, ${y} cuts what ${J.by} says`);
}
assert.ok(harmful > 400);
// A wire held at the ground rail does what a gate stuck at 0 does in lib/chip/faults.ts, which knows nothing of dust.
{ const { tile, io } = f.chip, net = toNet(tile, io), test = testerOf(f, 200), clk = tile.ports.clk[0], gates = new Set(net.cells.filter((c) => c.conn.Y).map((c) => c.conn.Y![0])); let n = 0, seen = 0;
  const outs = Object.entries(io).filter(([, p]) => p.direction === "output").map(([k]) => k), ins = Object.entries(io).filter(([, p]) => p.direction === "input" && p.bits[0] !== clk).map(([k]) => k);
  for (const w of f.chip.raw.keys()) { if (w === clk || !gates.has(w)) continue; const good = compile(net), bad = compile(stuck(net, { cell: 0, net: w, value: 0 })); let seed = 7, at = -1; const roll = () => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) >>> 8;
    for (let t = 0; t < 200 && at < 0; t++) { for (const k of ins) { const v = /^rst/.test(k) ? Number(t < 3 || (t < 50 && roll() % 97 === 0)) : roll() & 0x7fffff; good.set[k](v); bad.set[k](v); } good.settle(0); bad.settle(0); if (t >= 2 && outs.some((k) => good.get[k]() !== bad.get[k]())) at = t; good.clock(); bad.clock(); }
    assert.equal(test({ joins: [GND, w] }, 0).cycle, at, `wire ${w} held at 0`); n++; if (at >= 0) seen++; }
  assert.ok(n > 60 && seen > n * 0.9, "and most of them are noticed"); }
const share = shareOf(f), test = testerOf(f, 100); for (const [dust, area, clumps] of [[10, 100, 0], [40, 200, 0], [20, 100, 2]]) {
  let good = 0, all = 0; for (let seed = 1; seed <= 150; seed++) for (const c of run(f, { dust, area, clumps, cycles: 100, seed }, () => ({ cycle: 0 }))) { all++; if (!c.wounds.length) good++; }
  const x = (dust * area / 100) * share, book = clumps ? (1 + x * clumps) ** (-1 / clumps) : Math.exp(-x); assert.ok(Math.abs(good / all - book) < 0.012, `${dust}/cm², ${area} mm², clumps ${clumps}: ${(good / all).toFixed(4)} good, ${book.toFixed(4)} by the formula`);
}
const slip = (cycles: number, t = testerOf(f, cycles)) => { let hurt = 0, missed = 0; for (let seed = 1; seed <= 12; seed++) for (const c of run(f, { dust: 40, area: 100, clumps: 0, cycles, seed }, t)) if (c.wounds.length) { hurt++; if (c.wounds.every((w) => w.cycle < 0)) missed++; } return missed / hurt; }, short = slip(10), long = slip(1000);
assert.ok(short > 0.25 && long < 0.06, `a longer test misses fewer (${short.toFixed(2)}, ${long.toFixed(2)})`); void test;
// A chip from /live gets here whole.
{ const c = designOf({ tile: first.tile, io: first.io, wires: new Float32Array(), from: new Int32Array(), name: "fibonacci" } as never), g = floorOf(chipOf(JSON.parse(JSON.stringify(c)))); assert.equal(g.chip.tile.cells.length, first.tile.cells.length); assert.equal(g.chip.failed.length, 0); assert.ok(testerOf(g, 60)({ joins: [GND, first.io.f.bits[0]] }, 0).cycle >= 0); }
console.log(`fab: ${J.specks.length} specks do what ${J.by} says, the yield is the formula's, and a test of 10 ticks misses ${Math.round(short * 100)}% of the broken chips, one of 1,000 ticks ${Math.round(long * 100)}%`);

// ── The cases ─────────────────────────────────────────────────────────────────
assert.equal(CASES.length, 8); assert.equal(new Set(CASES.map((c) => c.id)).size, 8);
for (const c of CASES) {
  assert.ok(c.options.includes(c.answer) && new Set(c.options).size === c.options.length); assert.ok(c.wafers.every((w) => w.map.length === SPOTS.length && w.did.length === c.columns.length));
  const seen = JSON.stringify(open(c)); assert.ok(!seen.includes(c.why.slice(0, 40)) && !/"(answer|why|bad|cleared|met)"/.test(seen), `${c.id}: the page gets no answer`);
  const hurt = c.wafers.map((w) => [...w.map].filter((v) => v === "1").length), fits = c.options.filter((o) => c.wafers.every((w, i) => c.met!(w, i, o) === c.bad[i]));
  if (c.id === "worst-one") { const mean = hurt.reduce((a, b) => a + b, 0) / hurt.length; assert.ok(mean > 7 && mean < 11 && Math.max(...hurt) < mean + 3.2 * Math.sqrt(mean) && Math.max(...hurt) > mean + 1.5 * Math.sqrt(mean), "the worst wafer looks bad and is only bad luck"); }
  else { assert.deepEqual(fits.filter((o) => !c.cleared?.[o]), [c.answer], `${c.id}: the evidence leaves one suspect`); if (c.id !== "two-at-once" && c.bad.includes(false)) assert.ok(Math.min(...hurt.filter((_, i) => c.bad[i])) > Math.max(...hurt.filter((_, i) => !c.bad[i])), `${c.id}: you can see which wafers are bad`); }
  for (const o of c.options) { const v = verdict(c, o); assert.equal(v.right, o === c.answer); if (!v.right) { assert.ok(v.say.length > 20 && !v.say.includes(c.answer), `${c.id}: ${o} gets a hint, not the answer`); const m = /Look at (W\d\d)\. It met/.exec(v.say); if (m) { const i = c.wafers.findIndex((w) => w.id === m[1]); assert.ok(!c.bad[i] && c.met!(c.wafers[i], i, o)); } } }
}
console.log("fab: eight cases, one suspect left in each");
