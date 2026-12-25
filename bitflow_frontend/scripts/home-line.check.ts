/**
 * scripts/home-line.check.ts — the landing page's line. The gates made in the browser say what the Verilog says; the five laid-out lines
 * are the same circuit as their gates and as their files in layout/tiles/home, for every value of t; the first picture is the real one;
 * and no line can flash the screen more than WCAG allows. With YOWASP_YOSYS set (the path of @yowasp/yosys's bundle.js), Yosys agrees too.
 * Run: npx tsx scripts/home-line.check.ts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { inflateSync } from "node:zlib";
import { toNet, type Tile } from "@/lib/chip/tile";
import { compile } from "@/lib/core/compile";
import type { BoardNetlist } from "@/lib/gate-sim";
import { benchOf } from "@/lib/home/bench";
import { FIRST_PICTURE, START } from "@/lib/home/first";
import { FILES, FIRST, H, TAPS, W, circuitOf, lineOf, moduleOf, readLine } from "@/lib/home/line";
import LINES from "@/lib/home/lines.json";
import { FAST, PIXELS, jumped, painter } from "@/lib/home/painter";
import { BANDS } from "@/lib/home/palette";
import { parseBench } from "@/lib/lab/bench";
import { evaluateIn, parseExpr } from "@/lib/studio/expr";
import { synthesize } from "@/lib/synth/run";

const NAMES = { x: 8, y: 8, t: 8 }, tiles = LINES as unknown as Record<string, Tile>;
let seed = 7; const R = (n: number) => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0, (seed >>> 8) % n), one = <T,>(a: T[]) => a[R(a.length)];
const leaf = (): string => one([() => one([..."xyt"]), () => one([..."xyt"]), () => { const h = R(8), l = R(h + 1); return `${one([..."xyt"])}[${h}${l === h ? "" : `:${l}`}]`; }, () => String(R(300)), () => `8'd${R(256)}`, () => `${1 + R(8)}'b${R(2)}`])();
const any = (d: number): string => (d <= 0 ? leaf() : one([() => `(${any(d - 1)} ${one(["+", "-", "&", "|", "^", "+", "^"])} ${any(d - 1)})`, () => `(${any(d - 1)} ${one(["==", "!=", "<", "<=", ">", ">=", "&&", "||"])} ${any(d - 1)})`, () => `(~${any(d - 1)})`, () => `(${one([..."&|^!"])}(${any(d - 1)}))`, () => `(${any(d - 1)} ? ${any(d - 1)} : ${any(d - 1)})`, leaf])());
/** Only the line, with x, y and t as inputs. */
const alone = (src: string) => { const c = circuitOf(parseExpr(src)), port = (direction: string, bits: BoardNetlist["ports"][string]["bits"]) => ({ direction, bits }); return compile({ ports: { x: port("input", c.x), y: port("input", c.y), t: port("input", c.t), d: port("output", c.d) }, cells: c.gates.map((g) => ({ type: `$_${g.type}_`, conn: { A: [g.in[0]], ...(g.in.length > 1 ? { B: [g.in[1]] } : {}), Y: [g.out] } })) }); };

// 1. What's typed means what Verilog says it means.
for (let i = 0; i < 2000; i++) {
  const src = any(1 + R(3)), s = alone(src), e = parseExpr(src);
  for (let k = 0; k < 20; k++) { const v = { x: R(256), y: R(256), t: R(256) }; s.set.x(v.x); s.set.y(v.y); s.set.t(v.t); s.settle(0); assert.equal(s.get.d(), Number(evaluateIn(e, 8, NAMES, v)), `${src} at ${JSON.stringify(v)}`); }
}
for (const [src, why] of [["", /Write something/], ["(x ^ z) + t", /There's no z/], ["x << 1", /The Bench takes/], ["(x ^ y", /expected "\)"/i], ["x ^ y ^ ".repeat(9), /under 60/], ["x[9]", /past its width/i]] as [string, RegExp][]) { const r = readLine(src); assert.ok(!r.ok, src); if (!r.ok) { assert.match(r.error, why); assert.match(r.error, /^[A-Z].*\.$/); } }
assert.ok(readLine("out <= x + y;").ok && readLine("out = x;").ok, "a whole statement is fine too");

// 2. The five taps: the file laid out is the one shown, and its cells make the same pixels as the gates, for all 256 values of t.
const reset = (net: BoardNetlist) => { const s = compile(net); assert.ok(!s.slow); s.set.rst(1); s.set.in(1); s.settle(0); s.clock(); s.clock(); s.set.rst(0); return s; };
for (const op of TAPS) {
  const src = lineOf(op), file = join(__dirname, "..", "..", "layout", "tiles", "home", `${FILES[op]}.v`), tile = tiles[FILES[op]];
  assert.equal(readFileSync(file, "utf8").replace(/\r/g, "").trim(), moduleOf(src), `${file} is the module the page shows`);
  const a = reset(circuitOf(parseExpr(src)).net), b = reset(toNet(tile));
  // Read once everything has settled: the finished layout has buffers between the registers and its pins.
  for (let i = 0; i < W * H * 256; i++) { a.settle(0); b.settle(0); if (a.get.out() !== b.get.out()) assert.fail(`${src}: the layout differs at tick ${i}`); a.clock(); b.clock(); }
}

// 3. The picture in the page before any script runs is the one the gates paint.
{
  const png = Buffer.from(FIRST_PICTURE.split(",")[1], "base64"), parts: Record<string, Buffer[]> = {}; for (let i = 8; i < png.length;) { const n = png.readUInt32BE(i); (parts[png.toString("latin1", i + 4, i + 8)] ??= []).push(png.subarray(i + 8, i + 8 + n)); i += n + 12; }
  const depth = parts.IHDR[0][8], raw = inflateSync(Buffer.concat(parts.IDAT)), row = Math.ceil(W * depth / 8), want = painter(circuitOf(parseExpr(FIRST)).net, START).next(), up = Buffer.alloc(row);
  for (let y = 0; y < H; y++) {
    const kind = raw[y * (row + 1)], line = Buffer.from(raw.subarray(y * (row + 1) + 1, (y + 1) * (row + 1)));
    for (let i = 0; i < row; i++) { const l = i ? line[i - 1] : 0, u = up[i], c = i ? up[i - 1] : 0, p = l + u - c, pa = Math.abs(p - l), pb = Math.abs(p - u), pc = Math.abs(p - c); line[i] = line[i] + [0, l, u, (l + u) >> 1, pa <= pb && pa <= pc ? l : pb <= pc ? u : c][kind] & 255; }
    line.copy(up); for (let x = 0; x < W; x++) { const at = x * depth, colour = line[at >> 3] >> (8 - depth - (at & 7)) & ((1 << depth) - 1); assert.deepEqual([...parts.PLTE[0].subarray(colour * 3, colour * 3 + 3)], BANDS[want[y * W + x] >> 4], `the first picture at ${x}, ${y}`); }
  }
}

// 4. No more than three flashes in any second, whatever is typed: six changes of light, two to a flash.
const flashes = (src: string, calm: boolean) => { const p = painter(circuitOf(parseExpr(src)).net, 0, calm), at: number[] = []; let now = 0, was: Uint8Array | null = null, worst = 0; for (let i = 0; i < 256; i++) { const is = p.next(); assert.equal(is.length, PIXELS); now += 1000 / p.pace(); if (was && jumped(was, is)) { at.push(now); while (at[0] <= now - 1000) at.shift(); worst = Math.max(worst, at.length); } was = is; } return { worst, pace: p.pace() }; };
for (const op of TAPS) { const f = flashes(lineOf(op), true); assert.ok(f.worst <= 3 && f.pace === FAST, `${lineOf(op)} is calm at full speed`); }
for (const src of ["t[0] ? 90 : 0", "t[1] ? 90 : 0", "t[2] ? 90 : 0", "t + t + t + t + t + t + t + t", "t[0] ? x : 255 - x", "(x + y) & (t[1] ? 255 : 0)"]) { const f = flashes(src, false); assert.ok(f.worst <= 6, `${src} flashes: ${f.worst}`); }

async function yosys() {
  if (!process.env.YOWASP_YOSYS) return "Yosys skipped";
  const { runYosys } = await import(pathToFileURL(process.env.YOWASP_YOSYS).href), gates = async (code: string) => { const n: any = await synthesize(runYosys, "gates", code); assert.ok(n.ok, n.error); return compile({ ports: n.ports, cells: n.cells } as BoardNetlist); };
  const lines: string[] = []; while (lines.length < 200) { const e = any(1 + R(3)); if (e.length < 160) lines.push(e); }
  const all = await gates(`module many (input [7:0] x, y, t, ${lines.map((_, i) => `output [7:0] d${i}`).join(", ")});\n${lines.map((l, i) => `assign d${i} = ${l};`).join("\n")}\nendmodule`), mine = lines.map(alone);
  for (let k = 0; k < 200; k++) { const v = { x: R(256), y: R(256), t: R(256) }; for (const s of [all, ...mine]) { s.set.x(v.x); s.set.y(v.y); s.set.t(v.t); s.settle(0); } lines.forEach((l, i) => assert.equal(mine[i].get.d(), all.get[`d${i}`](), `${l}: Yosys disagrees`)); }
  const a = reset(circuitOf(parseExpr(FIRST)).net), b = await gates(moduleOf(FIRST)); b.set.rst(1); b.set.in(1); b.settle(0); b.clock(); b.clock(); b.set.rst(0);
  for (let i = 0; i < W * H * 3; i++) { a.settle(0); b.settle(0); a.clock(); b.clock(); if (a.get.out() !== b.get.out()) assert.fail(`the module differs from Yosys's at tick ${i}`); }
  // The line on the Bench is a bench that opens, and a design that builds.
  for (const op of TAPS) { const bench = benchOf(lineOf(op))!; assert.equal(typeof parseBench(JSON.stringify(bench)), "object"); await gates(bench.code); }
  return "Yosys agrees on 200 lines, the whole module and the Bench's design";
}
assert.equal(benchOf("x ^ z"), null);
yosys().then((y) => console.log(`home line: 2,000 lines, five layouts of ${TAPS.map((op) => tiles[FILES[op]].cells.length).join(", ")} cells for 256 pictures each; ${y}`)).catch((e) => { console.error(e); process.exit(1); });
