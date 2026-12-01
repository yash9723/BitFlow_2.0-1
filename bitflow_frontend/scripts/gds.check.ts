/**
 * scripts/gds.check.ts — self-check for lib/gds (npx tsx scripts/gds.check.ts). Builds small GDSII files with a writer
 * below, so every record type the parser reads is exercised: units, boundaries, boxes, paths, references with
 * reflection, rotation and magnification, arrays, labels. GDS_FIXTURE=<path> also writes a chip-sized file (20 000
 * placed cells) for trying the viewer's speed.
 */
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { MAX_GDS_BYTES, apply, parseGds, real8, signedArea2, type Gds } from "../lib/gds/parse";
import { crossSection, mergeSpans, polygonSpans } from "../lib/gds/cut";
import { layerInfo } from "../lib/gds/sky130";

// ---- a minimal GDSII writer (database unit 1 nm) ----
function real8Bytes(x: number): number[] {
  if (x === 0) return [0, 0, 0, 0, 0, 0, 0, 0];
  const sign = x < 0 ? 0x80 : 0;
  let m = Math.abs(x), e = 64;
  while (m >= 1) { m /= 16; e++; }
  while (m < 1 / 16) { m *= 16; e--; }
  const out = [sign | e];
  for (let i = 0; i < 7; i++) { m *= 256; const b = Math.floor(m); out.push(b); m -= b; }
  return out;
}
class W {
  bytes: number[] = [];
  rec(type: number, dt: number, data: number[] = []) {
    const len = 4 + data.length;
    this.bytes.push(len >> 8, len & 255, type, dt);
    for (const b of data) this.bytes.push(b);
  }
  i16(type: number, ...v: number[]) { this.rec(type, 2, v.flatMap((x) => [(x >> 8) & 255, x & 255])); }
  i32(type: number, ...v: number[]) { this.rec(type, 3, v.flatMap((x) => [(x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255])); }
  r8(type: number, ...v: number[]) { this.rec(type, 5, v.flatMap(real8Bytes)); }
  str(type: number, s: string) { const b = [...s].map((c) => c.charCodeAt(0)); if (b.length % 2) b.push(0); this.rec(type, 6, b); }
  begin() { this.i16(0x00, 600); this.i16(0x01, ...Array(12).fill(0)); this.str(0x02, "LIB"); this.r8(0x03, 0.001, 1e-9); }
  cell(name: string, body: () => void) { this.i16(0x05, ...Array(12).fill(0)); this.str(0x06, name); body(); this.rec(0x07, 0); }
  rect(layer: number, dt: number, x0: number, y0: number, x1: number, y1: number) {
    this.rec(0x08, 0); this.i16(0x0d, layer); this.i16(0x0e, dt); this.i32(0x10, x0, y0, x1, y0, x1, y1, x0, y1, x0, y0); this.rec(0x11, 0);
  }
  path(layer: number, w: number, type: number, ...xy: number[]) {
    this.rec(0x09, 0); this.i16(0x0d, layer); this.i16(0x0e, 20); this.i16(0x21, type); this.i32(0x0f, w); this.i32(0x10, ...xy); this.rec(0x11, 0);
  }
  sref(name: string, x: number, y: number, o: { reflect?: boolean; angle?: number; mag?: number } = {}) {
    this.rec(0x0a, 0); this.str(0x12, name);
    if (o.reflect || o.angle || o.mag) { this.rec(0x1a, 1, [o.reflect ? 0x80 : 0, 0]); if (o.mag) this.r8(0x1b, o.mag); if (o.angle) this.r8(0x1c, o.angle); }
    this.i32(0x10, x, y); this.rec(0x11, 0);
  }
  aref(name: string, cols: number, rows: number, x: number, y: number, dx: number, dy: number) {
    this.rec(0x0b, 0); this.str(0x12, name); this.i16(0x13, cols, rows); this.i32(0x10, x, y, x + cols * dx, y, x, y + rows * dy); this.rec(0x11, 0);
  }
  text(layer: number, s: string, x: number, y: number) { this.rec(0x0c, 0); this.i16(0x0d, layer); this.i16(0x16, 5); this.i32(0x10, x, y); this.str(0x19, s); this.rec(0x11, 0); }
  end() { this.rec(0x04, 0); return new Uint8Array(this.bytes).buffer; }
}

// ---- REAL8 round trip ----
for (const x of [1e-9, 0.001, 1, 90, 270, 2.5, -3.75]) {
  const v = new DataView(new Uint8Array(real8Bytes(x)).buffer);
  assert.ok(Math.abs(real8(v, 0) - x) <= Math.abs(x) * 1e-12, `real8 ${x}`);
}

// ---- a small hierarchical file ----
const w = new W();
w.begin();
w.cell("UNIT", () => {
  w.rect(68, 20, 0, 0, 1000, 500);     // met1, 1 × 0.5 µm
  w.rect(66, 20, 400, -200, 600, 700); // poly
  w.rec(0x08, 0); w.i16(0x0d, 66); w.i16(0x0e, 20); w.i32(0x10, 0, 0, 0, 100, 100, 100, 100, 0, 0, 0); w.rec(0x11, 0);   // drawn clockwise
});
w.cell("TOP", () => {
  w.sref("UNIT", 10000, 0);                        // plain
  w.sref("UNIT", 0, 10000, { angle: 90 });         // rotated: x→y
  w.sref("UNIT", 20000, 0, { reflect: true });     // mirrored in x
  w.sref("UNIT", 30000, 0, { mag: 2 });
  w.aref("UNIT", 3, 2, 0, 20000, 2000, 1000);      // 6 copies
  w.path(69, 200, 0, 0, 0, 5000, 0, 5000, 3000);   // met2 L, flush ends
  w.path(70, 200, 2, 0, -2000, 1000, -2000);       // met3, extended ends
  w.text(68, "VDD", 100, 200);
});
const file = w.end();
const g: Gds = parseGds(file);

assert.equal(g.lib, "LIB");
assert.equal(g.dbuPerUm, 1000);
assert.equal(g.top, "TOP");
assert.equal(g.cells.TOP.refs.length, 4 + 6, "arrays expand to one reference each");
assert.equal(g.instances, 10);
const u = g.cells.UNIT;
assert.deepEqual([...u.layers["68/20"].xy], [0, 0, 1, 0, 1, 0.5, 0, 0.5], "closing point dropped, coordinates in µm");
// every stored polygon winds the same way (counter-clockwise), even when the file draws it clockwise
for (const c of Object.values(g.cells)) for (const [k, s] of Object.entries(c.layers)) for (let i = 0; i < s.start.length; i++) {
  assert.ok(signedArea2(s.xy, s.start[i], i + 1 < s.start.length ? s.start[i + 1] : s.xy.length) > 0, `${c.name} ${k} polygon ${i} is counter-clockwise`);
}
assert.deepEqual(u.box.map((x) => +x.toFixed(6)), [0, -0.2, 1, 0.7]);

const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
const [plain, rot, mir, big] = g.cells.TOP.refs;
{ const [x, y] = apply(plain.m, 1, 0.5); assert.ok(near(x, 11) && near(y, 0.5), "plain"); }
{ const [x, y] = apply(rot.m, 1, 0); assert.ok(near(x, 0) && near(y, 11), "angle 90 turns x into y"); }
{ const [x, y] = apply(mir.m, 1, 0.5); assert.ok(near(x, 21) && near(y, -0.5), "reflection flips y before translating"); }
{ const [x, y] = apply(big.m, 1, 0.5); assert.ok(near(x, 32) && near(y, 1), "magnification"); }
const arr = g.cells.TOP.refs.slice(4).map((r) => [+r.m[4].toFixed(6), +r.m[5].toFixed(6)]);
assert.deepEqual(arr, [[0, 20], [2, 20], [4, 20], [0, 21], [2, 21], [4, 21]], "array pitch");

// paths: an L of two quads; pathtype 0 is flush, 2 extends by half the width
const xsOf = (a: Float32Array) => [...a].filter((_, i) => i % 2 === 0);
const m2 = g.cells.TOP.layers["69/20"];
assert.equal(m2.start.length, 2);
assert.ok(near(Math.min(...xsOf(m2.xy)), 0), "pathtype 0: no extension at the start");
const m3 = xsOf(g.cells.TOP.layers["70/20"].xy);
assert.ok(near(Math.min(...m3), -0.1) && near(Math.max(...m3), 1.1), "pathtype 2 extends by w/2");
assert.equal(g.cells.TOP.labels.length, 1);
assert.equal(g.cells.TOP.labels[0].text, "VDD");
assert.equal(g.cells.TOP.labels[0].layer, "68/5");
assert.ok(g.cells.TOP.box[2] >= 32 && g.cells.TOP.box[3] >= 21, "top box covers every instance");

// ---- bad input ----
assert.throws(() => parseGds(new Uint8Array([0, 8, 5, 2, 0, 0, 0, 0]).buffer), /Not a GDSII/);
assert.throws(() => parseGds(new Uint8Array(file).slice(0, 61).buffer), /cut short|no cells/);
assert.throws(() => parseGds(new ArrayBuffer(MAX_GDS_BYTES + 1)), /40 MB/);

// ---- layers ----
assert.equal(layerInfo("68/20").name, "met1");
assert.equal(layerInfo("68/16").name, "met1.pin");
assert.equal(layerInfo("68/16").on, false);
assert.equal(layerInfo("999/1").group, "other");
assert.ok(layerInfo("68/20").order < layerInfo("69/20").order, "drawn bottom to top");

// ---- cross-section ----
assert.deepEqual(polygonSpans([0, 0, 4, 0, 4, 2, 0, 2], "h", 1), [[0, 4]]);
assert.deepEqual(polygonSpans([0, 0, 4, 0, 4, 2, 0, 2], "v", 3), [[0, 2]]);
assert.deepEqual(polygonSpans([0, 0, 3, 0, 3, 1, 1, 1, 1, 2, 3, 2, 3, 3, 0, 3], "v", 2), [[0, 1], [2, 3]], "a C shape is crossed twice");
assert.deepEqual(mergeSpans([[3, 4], [0, 1], [0.5, 2], [2, 2.5]]), [[0, 2.5], [3, 4]]);
// a horizontal cut at y = 0.25: met1 of the plain copy (x 10..11) and of the magnified one (x 30..32); the mirrored
// copy sits below y = 0, so the cut misses it
const cs = crossSection(g, { axis: "h", at: 0.25, from: 0, to: 40 });
const met1 = cs.find((l) => l.name === "met1")!;
assert.deepEqual(met1.spans.map(([a, b]) => [+a.toFixed(4), +b.toFixed(4)]), [[10, 11], [30, 32]]);
assert.ok(cs.every((l, i) => i === 0 || cs[i - 1].z <= l.z), "side view sorted bottom to top");
assert.ok(cs.find((l) => l.name === "poly"), "poly crosses the cut too");
assert.deepEqual(crossSection(g, { axis: "h", at: 0.25, from: 10.5, to: 10.6 }).find((l) => l.name === "met1")!.spans.map(([a, b]) => [+a.toFixed(4), +b.toFixed(4)]), [[10.5, 10.6]], "clipped to the cut's ends");

console.log("gds.check: ok");

// ---- optional: a chip-sized file for the viewer ----
if (process.env.GDS_FIXTURE) {
  const f = new W();
  f.begin();
  const kinds = ["INV", "NAND2", "DFF", "BUF"];
  kinds.forEach((k, n) => f.cell(k, () => {
    const wd = 460 * (n + 2);
    f.rect(64, 20, -190, 1305, wd + 190, 2910); f.rect(81, 4, 0, 0, wd, 2720);
    f.rect(68, 20, 0, -240, wd, 240); f.rect(68, 20, 0, 2480, wd, 2960);
    for (let i = 0; i < 12 * (n + 1); i++) { const x = 140 + (i * 230) % (wd - 280); f.rect(66, 20, x, 300, x + 150, 2400); f.rect(65, 20, x - 100, 500, x + 250, 1000); f.rect(67, 20, x, 1200, x + 170, 1700); f.rect(67, 44, x + 10, 1300, x + 180, 1470); }
  }));
  f.cell("CHIP", () => {
    for (let r = 0; r < 140; r++) for (let c = 0; c < 143; c++) f.sref(kinds[(r * 7 + c) % 4], c * 2760, r * 2720, r % 2 ? { reflect: true } : {});
    for (let i = 0; i < 400; i++) f.path(69, 140, 0, (i * 997) % 390000, 0, (i * 997) % 390000, 380000);
    for (let i = 0; i < 300; i++) f.path(70, 300, 0, 0, (i * 1291) % 380000, 395000, (i * 1291) % 380000);
  });
  writeFileSync(process.env.GDS_FIXTURE, new Uint8Array(f.end()));
  console.log(`gds.check: wrote ${process.env.GDS_FIXTURE}`);
}
