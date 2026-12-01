/**
 * lib/gds/parse.ts — read a GDSII stream (the layout file a place-and-route flow writes) into cells that keep their
 * hierarchy: each cell's own polygons per layer, its labels, and references to other cells with their transforms.
 * Pure TS, no DOM, so it runs in a worker (lib/gds/worker.ts) and in scripts/gds.check.ts.
 *
 * Coordinates are µm (the file's database units divided out). Polygons for one cell and layer are packed into one
 * Float32Array (x0,y0,x1,y1,…) with a start index per polygon, so a parsed file moves between threads without copying.
 * PATHs become one quad per segment (overlaps are harmless under a non-zero fill). Arrays (AREF) are expanded into
 * one reference per element.
 */

/** Affine transform as canvas setTransform takes it: x' = a·x + c·y + e, y' = b·x + d·y + f. */
export type Mat = [number, number, number, number, number, number];
export const IDENTITY: Mat = [1, 0, 0, 1, 0, 0];
export const mul = (p: Mat, q: Mat): Mat => [       // p ∘ q: apply q, then p
  p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1],
  p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3],
  p[0] * q[4] + p[2] * q[5] + p[4], p[1] * q[4] + p[3] * q[5] + p[5],
];
export const apply = (m: Mat, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

export type Box = [number, number, number, number];   // x0, y0, x1, y1
export const EMPTY: Box = [Infinity, Infinity, -Infinity, -Infinity];
export const isEmpty = (b: Box) => b[0] > b[2];
/** The box around b after transform m (its four corners). */
export function boxThrough(m: Mat, b: Box): Box {
  if (isEmpty(b)) return EMPTY;
  const out: Box = [...EMPTY];
  for (const [x, y] of [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]]) {
    const [u, v] = apply(m, x, y);
    out[0] = Math.min(out[0], u); out[1] = Math.min(out[1], v); out[2] = Math.max(out[2], u); out[3] = Math.max(out[3], v);
  }
  return out;
}

/** One cell's polygons on one layer: coordinates packed, start[i] = index into xy of polygon i (count = start.length). */
export interface Shapes { xy: Float32Array; start: Uint32Array }
export interface Ref { cell: string; m: Mat }
export interface Label { text: string; layer: string; x: number; y: number }
export interface Cell { name: string; layers: Record<string, Shapes>; refs: Ref[]; labels: Label[]; box: Box }
export interface Gds { lib: string; dbuPerUm: number; top: string; cells: Record<string, Cell>; polygons: number; instances: number }

export const MAX_GDS_BYTES = 40 * 1024 * 1024;

/** GDSII 8-byte real: sign, 7-bit excess-64 exponent of 16, 56-bit fraction. */
export function real8(v: DataView, at: number): number {
  const b0 = v.getUint8(at);
  const sign = b0 & 0x80 ? -1 : 1;
  const exp = (b0 & 0x7f) - 64;
  let frac = 0;
  for (let i = 1; i < 8; i++) frac = frac * 256 + v.getUint8(at + i);
  return sign * (frac / 2 ** 56) * 16 ** exp;
}

const R = {
  UNITS: 0x03, ENDLIB: 0x04, BGNSTR: 0x05, STRNAME: 0x06, ENDSTR: 0x07, BOUNDARY: 0x08, PATH: 0x09, SREF: 0x0a, AREF: 0x0b,
  TEXT: 0x0c, LAYER: 0x0d, DATATYPE: 0x0e, WIDTH: 0x0f, XY: 0x10, ENDEL: 0x11, SNAME: 0x12, COLROW: 0x13, TEXTTYPE: 0x16,
  STRING: 0x19, STRANS: 0x1a, MAG: 0x1b, ANGLE: 0x1c, LIBNAME: 0x02, PATHTYPE: 0x21, BOX: 0x2d, BOXTYPE: 0x2e,
  BGNEXTN: 0x30, ENDEXTN: 0x31,
} as const;

/** Twice the signed area of a polygon (positive: counter-clockwise). */
export function signedArea2(xy: ArrayLike<number>, a = 0, b = xy.length): number {
  let s = 0;
  for (let i = a; i < b; i += 2) { const j = i + 2 < b ? i + 2 : a; s += xy[i] * xy[j + 1] - xy[j] * xy[i + 1]; }
  return s;
}

/**
 * Polygons collected for one cell and layer before packing. Each is stored counter-clockwise, so overlapping shapes
 * add up under the viewer's non-zero fill instead of cancelling into holes.
 */
class Builder {
  private xy: number[] = []; private start: number[] = [];
  add(points: number[]) {
    this.start.push(this.xy.length);
    if (signedArea2(points) < 0) for (let i = points.length - 2; i >= 0; i -= 2) this.xy.push(points[i], points[i + 1]);
    else for (const p of points) this.xy.push(p);
  }
  pack(): Shapes { return { xy: Float32Array.from(this.xy), start: Uint32Array.from(this.start) }; }
}

/** A PATH's centre line as quads, one per segment, widened to w and extended at the ends per pathtype. */
function pathQuads(pts: number[], w: number, type: number, bgn: number, end: number): number[][] {
  const h = w / 2, out: number[][] = [];
  const n = pts.length / 2;
  for (let i = 0; i < n - 1; i++) {
    let x0 = pts[2 * i], y0 = pts[2 * i + 1], x1 = pts[2 * i + 2], y1 = pts[2 * i + 3];
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len === 0) continue;
    const ux = (x1 - x0) / len, uy = (y1 - y0) / len;
    // ends: pathtype 2 extends by w/2, 4 by the given extensions, 0 not at all; inner joints overlap by w/2 so corners close
    const e0 = i === 0 ? (type === 2 ? h : type === 4 ? bgn : 0) : h;
    const e1 = i === n - 2 ? (type === 2 ? h : type === 4 ? end : 0) : h;
    x0 -= ux * e0; y0 -= uy * e0; x1 += ux * e1; y1 += uy * e1;
    const nx = -uy * h, ny = ux * h;
    out.push([x0 + nx, y0 + ny, x1 + nx, y1 + ny, x1 - nx, y1 - ny, x0 - nx, y0 - ny]);
  }
  return out;
}

/** Parse a GDSII file. Throws an Error with a readable message on anything it can't read. */
export function parseGds(buf: ArrayBuffer): Gds {
  if (buf.byteLength > MAX_GDS_BYTES) throw new Error(`The GDS is ${(buf.byteLength / 1048576).toFixed(0)} MB; the viewer opens files up to 40 MB.`);
  const v = new DataView(buf);
  let lib = "", scale = 1e-3, dbuPerUm = 1000;   // scale: µm per database unit
  const cells: Record<string, Cell> = {};
  let cell: { name: string; b: Record<string, Builder>; refs: Ref[]; labels: Label[] } | null = null;
  // the element being read
  let el: number | null = null, layer = 0, dtype = 0, xy: number[] = [], width = 0, ptype = 0, bgn = 0, end = 0;
  let sname = "", text = "", reflect = false, mag = 1, angle = 0, cols = 1, rows = 1;
  let polygons = 0, sawHeader = false;

  const str = (at: number, n: number) => {
    let s = "";
    for (let i = 0; i < n; i++) { const c = v.getUint8(at + i); if (c) s += String.fromCharCode(c); }
    return s;
  };
  const refMat = (x: number, y: number): Mat => {
    const r = (angle * Math.PI) / 180, cs = Math.cos(r) * mag, sn = Math.sin(r) * mag;
    const fy = reflect ? -1 : 1;   // reflect about x first, then magnify and rotate, then translate
    return [cs, sn, -sn * fy, cs * fy, x, y];
  };
  const builder = (key: string) => (cell!.b[key] ??= new Builder());

  let at = 0;
  while (at + 4 <= v.byteLength) {
    const len = v.getUint16(at), type = v.getUint8(at + 2);
    if (len < 4) { if (len === 0 && sawHeader) break; throw new Error(`Not a GDSII file: bad record at byte ${at}.`); }   // zero padding after ENDLIB
    if (at + len > v.byteLength) throw new Error("The GDS file is cut short (truncated download?).");
    const d = at + 4, n = len - 4;
    if (!sawHeader) { if (type !== 0x00) throw new Error("Not a GDSII file."); sawHeader = true; }
    switch (type) {
      case R.LIBNAME: lib = str(d, n); break;
      case R.UNITS: { const m = real8(v, d + 8); if (m > 0) { scale = m * 1e6; dbuPerUm = 1 / scale; } break; }
      case R.BGNSTR: cell = { name: "", b: {}, refs: [], labels: [] }; break;
      case R.STRNAME: if (cell) cell.name = str(d, n); break;
      case R.ENDSTR:
        if (cell) {
          const layers: Record<string, Shapes> = {};
          for (const [k, b] of Object.entries(cell.b)) layers[k] = b.pack();
          cells[cell.name] = { name: cell.name, layers, refs: cell.refs, labels: cell.labels, box: EMPTY };
        }
        cell = null; break;
      case R.BOUNDARY: case R.BOX: case R.PATH: case R.SREF: case R.AREF: case R.TEXT:
        el = type; layer = 0; dtype = 0; xy = []; width = 0; ptype = 0; bgn = 0; end = 0;
        sname = ""; text = ""; reflect = false; mag = 1; angle = 0; cols = 1; rows = 1; break;
      case R.LAYER: layer = v.getInt16(d); break;
      case R.DATATYPE: case R.TEXTTYPE: case R.BOXTYPE: dtype = v.getInt16(d); break;
      case R.WIDTH: width = Math.abs(v.getInt32(d)) * scale; break;
      case R.PATHTYPE: ptype = v.getInt16(d); break;
      case R.BGNEXTN: bgn = v.getInt32(d) * scale; break;
      case R.ENDEXTN: end = v.getInt32(d) * scale; break;
      case R.XY: for (let i = 0; i + 8 <= n; i += 8) xy.push(v.getInt32(d + i) * scale, v.getInt32(d + i + 4) * scale); break;
      case R.SNAME: sname = str(d, n); break;
      case R.STRING: text = str(d, n); break;
      case R.STRANS: reflect = (v.getUint16(d) & 0x8000) !== 0; break;
      case R.MAG: mag = real8(v, d); break;
      case R.ANGLE: angle = real8(v, d); break;
      case R.COLROW: cols = v.getInt16(d); rows = v.getInt16(d + 2); break;
      case R.ENDEL: {
        if (!cell || el === null) break;
        const key = `${layer}/${dtype}`;
        if ((el === R.BOUNDARY || el === R.BOX) && xy.length >= 6) {
          // the last point repeats the first; drop it
          const pts = xy.length >= 8 && xy[0] === xy[xy.length - 2] && xy[1] === xy[xy.length - 1] ? xy.slice(0, -2) : xy;
          builder(key).add(pts); polygons++;
        } else if (el === R.PATH && xy.length >= 4 && width > 0) {
          for (const q of pathQuads(xy, width, ptype, bgn, end)) { builder(key).add(q); polygons++; }
        } else if (el === R.SREF && xy.length >= 2) {
          cell.refs.push({ cell: sname, m: refMat(xy[0], xy[1]) });
        } else if (el === R.AREF && xy.length >= 6 && cols > 0 && rows > 0) {
          const [ox, oy, cx, cy, rx, ry] = xy;
          const dcx = (cx - ox) / cols, dcy = (cy - oy) / cols, drx = (rx - ox) / rows, dry = (ry - oy) / rows;
          for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cell.refs.push({ cell: sname, m: refMat(ox + c * dcx + r * drx, oy + c * dcy + r * dry) });
        } else if (el === R.TEXT && xy.length >= 2 && text) {
          cell.labels.push({ text, layer: key, x: xy[0], y: xy[1] });
        }
        el = null; break;
      }
      case R.ENDLIB: at = v.byteLength; continue;
    }
    at += len;
  }
  if (!sawHeader) throw new Error("Not a GDSII file.");
  const names = Object.keys(cells);
  if (!names.length) throw new Error("The GDS has no cells.");

  // bounding boxes, children first (memoised; a reference cycle is invalid GDS and comes out empty)
  const busy = new Set<string>();
  const boxOf = (name: string): Box => {
    const c = cells[name];
    if (!c) return EMPTY;
    if (!isEmpty(c.box) || busy.has(name)) return c.box;
    busy.add(name);
    const b: Box = [...EMPTY];
    const grow = (x0: number, y0: number, x1: number, y1: number) => { b[0] = Math.min(b[0], x0); b[1] = Math.min(b[1], y0); b[2] = Math.max(b[2], x1); b[3] = Math.max(b[3], y1); };
    for (const s of Object.values(c.layers)) for (let i = 0; i < s.xy.length; i += 2) grow(s.xy[i], s.xy[i + 1], s.xy[i], s.xy[i + 1]);
    for (const r of c.refs) { const rb = boxThrough(r.m, boxOf(r.cell)); if (!isEmpty(rb)) grow(...rb); }
    c.box = b;
    return b;
  };
  names.forEach(boxOf);

  // the top cell: referenced by no one (the biggest, if there are several)
  const used = new Set<string>();
  for (const c of Object.values(cells)) for (const r of c.refs) used.add(r.cell);
  const area = (b: Box) => (isEmpty(b) ? -1 : (b[2] - b[0]) * (b[3] - b[1]));
  const top = names.filter((n) => !used.has(n)).sort((a, b) => area(cells[b].box) - area(cells[a].box))[0] ?? names[0];

  return { lib, dbuPerUm, top, cells, polygons, instances: cells[top].refs.length };
}

/** Every typed array in a parsed file, for postMessage's transfer list. */
export function transferables(g: Gds): ArrayBuffer[] {
  const out: ArrayBuffer[] = [];
  for (const c of Object.values(g.cells)) for (const s of Object.values(c.layers)) out.push(s.xy.buffer as ArrayBuffer, s.start.buffer as ArrayBuffer);
  return out;
}
