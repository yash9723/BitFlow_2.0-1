/**
 * lib/chip/draw.ts — the whole chip in one WebGL2 draw call: a rectangle per real cell, at its real place and width, glowing
 * when its output changes and fading after. Positions are in µm; the view is a centre and a scale (pixels per µm).
 */
import { TILE_UM, widthOf, type Tile } from "@/lib/chip/tile";

/** The streets between tiles, µm, and the height of a row of cells. */
export const STREET_UM = 22, PITCH_UM = TILE_UM + STREET_UM, ROW_UM = 2.72;
export interface View { x: number; y: number; scale: number }
export interface Placed { tile: Tile; col: number; row: number }
type RGB = [number, number, number];

const VERT = `#version 300 es
in vec2 q; in vec4 box; in float kind; in float lit;
uniform vec2 size; uniform vec3 view; uniform vec3 inks[4]; uniform vec3 glow;
out vec3 ink;
void main() {
  vec2 px = max(box.zw * view.z - min(1.0, box.w * view.z * 0.15), vec2(0.7));
  vec2 p = (box.xy - view.xy) * view.z + q * px;
  gl_Position = vec4(p / size * 2.0, 0.0, 1.0);
  float on = kind == 2.0 ? 0.0 : kind == 3.0 ? lit * 0.03 : lit;
  ink = mix(inks[int(kind)], glow, on);
}`;
const FRAG = `#version 300 es
precision mediump float; in vec3 ink; out vec4 c; void main() { c = vec4(ink, 1.0); }`;

export interface ChipDrawing { /** Where each tile's cells start in `lit`; the tile's own floor is at its index. */ from: number[]; lit: Uint8Array; draw(view: View): void; fade(by: number): void; stop(): void; cells: number }

export function chipDrawing(canvas: HTMLCanvasElement, tiles: Placed[], clocks: number[][], colour: { logic: RGB; register: RGB; clock: RGB; floor: RGB; glow: RGB }): ChipDrawing | null {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: true });
  if (!gl) return null;
  const from: number[] = []; let n = tiles.length;      // first a floor under each tile, then the cells
  for (const t of tiles) { from.push(n); n += t.tile.cells.length; }
  const still = new Float32Array(n * 5), lit = new Uint8Array(n);
  tiles.forEach(({ tile, col, row }, t) => {
    still.set([col * PITCH_UM, row * PITCH_UM, TILE_UM, TILE_UM, 3], t * 5);
    const clock = new Set(clocks[t]);
    tile.cells.forEach(([kind, drive, x, y], i) => still.set([col * PITCH_UM + x, row * PITCH_UM + y, widthOf(kind, drive), ROW_UM, clock.has(i) ? 2 : /^e?df|^sdf|^sedf/.test(kind) ? 1 : 0], (from[t] + i) * 5));
  });
  const shader = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const p = gl.createProgram()!; gl.attachShader(p, shader(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
  gl.useProgram(p); gl.bindVertexArray(gl.createVertexArray());
  const attr = (name: string, size: number, type: number, norm: boolean, stride: number, at: number, div: number) => { const l = gl.getAttribLocation(p, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, type, norm, stride, at); gl.vertexAttribDivisor(l, div); };
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); attr("q", 2, gl.FLOAT, false, 0, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, still, gl.STATIC_DRAW); attr("box", 4, gl.FLOAT, false, 20, 0, 1); attr("kind", 1, gl.FLOAT, false, 20, 16, 1);
  const live = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, live); gl.bufferData(gl.ARRAY_BUFFER, lit, gl.DYNAMIC_DRAW); attr("lit", 1, gl.UNSIGNED_BYTE, true, 0, 0, 1);
  const u = (name: string) => gl.getUniformLocation(p, name);
  gl.uniform3fv(u("inks"), [...colour.logic, ...colour.register, ...colour.clock, ...colour.floor]); gl.uniform3fv(u("glow"), colour.glow);
  const size = u("size"), viewAt = u("view");
  return {
    from, lit, cells: n - tiles.length,
    fade(by) { for (let i = tiles.length; i < n; i++) lit[i] = lit[i] > by ? lit[i] - by : 0; },
    draw(view) {
      gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindBuffer(gl.ARRAY_BUFFER, live); gl.bufferSubData(gl.ARRAY_BUFFER, 0, lit);
      gl.uniform2f(size, canvas.width, canvas.height); gl.uniform3f(viewAt, view.x, view.y, view.scale);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    },
    stop() { gl.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}
