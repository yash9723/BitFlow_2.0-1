/**
 * lib/share-pictures.tsx — what a link looks like when someone posts it (app/share/[...what]/route.tsx, 1200 x 630). Every one is
 * drawn from the thing itself: the cells of a tile as they switch, the paths two robots took, a CPU's measured time. They show
 * what a signed-out visitor sees on the page and nothing else, so names follow the same rules (viewer: null).
 *
 * Shapes are SVG text in an <img>; the words are laid out around it, because the drawing library has no fonts inside an <img>.
 */
import type { ReactElement } from "react";
import { ROWS, RUNS, down, edge } from "@/lib/bugs/draw";
import { KNOWN, divide } from "@/lib/bugs/srt";
import { CATCHES, latest } from "@/lib/catch/list";
import { BARS } from "@/lib/scripts/example";
import analogPicture from "@/lib/analog/share.json";   // the amplifier of /analog
import boardPicture from "@/lib/firmware/share.json";   // a photograph of the board on /firmware
import fabPicture from "@/lib/fab/share.json";      // a photograph of the finished chip on /fab (lib/fab/scene.ts)
import { runTile } from "@/lib/chip/run";
import { spot } from "@/lib/chip/rules";
import { chip, unpack } from "@/lib/chip/server";
import { FLOOR, GLOW, ROW_UM, paintOf } from "@/lib/chip/paint";
import { TILE_UM, treeOf, widthOf, type Tile } from "@/lib/chip/tile";
import { PITCH_UM } from "@/lib/chip/draw";
import { racer } from "@/lib/core/league-server";
import { Machine, PartsCore, SIDE } from "@/lib/core/machine";
import { PROGRAMS } from "@/lib/core/programs";
import { CONTACT, METAL } from "@/lib/live/draw";
import { runLive } from "@/lib/live/run";
import first from "@/lib/live/start.json";
import type { Shown } from "@/lib/live/worker";
import { counting, programsOf } from "@/lib/core/season";
import { assemble } from "@/lib/riscv/asm";
import { RIM, RING, ROBOT, replay } from "@/lib/sumo/ring";
import { watch } from "@/lib/sumo/server";
import { CYCLES } from "@/lib/wave/game";
import { isOut, puzzle, today } from "@/lib/wave/puzzles";

export const SIZE = { width: 1200, height: 630 };
const INK = "#e8eaf6", SOFT = "#b0b3cc", DIM = "#80839d", GREEN = "#00e87a", BLUE = "#6cb8ff", BACK = "#07080a";
const n = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: 1 });
const Art = ({ svg, w, h }: { svg: string; w: number; h: number }) => <img alt="" width={w} height={h} src={svg.startsWith("data:") ? svg : `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`} />;   // eslint-disable-line @next/next/no-img-element
const rect = (x: number, y: number, w: number, h: number, fill: string, more = "") => `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" fill="${fill}"${more}/>`;

/** Words on the left, a square drawing on the right. */
export function beside(title: string, line: string, art: string): ReactElement {
  const word = Math.max(...title.split(" ").map((w) => w.length));      // names people type can be one long word
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", background: BACK, color: INK }}>
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 570, padding: "60px 40px 56px 64px" }}>
        <div style={{ display: "flex", fontSize: 32, color: GREEN }}>BitFlow</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: word > 13 ? 40 : title.length > 34 ? 52 : 64, lineHeight: 1.1, wordBreak: "break-word" }}>{title}</div>
          <div style={{ display: "flex", fontSize: 29, lineHeight: 1.35, color: SOFT, marginTop: 22 }}>{line}</div>
        </div>
        <div style={{ display: "flex", fontSize: 26, color: DIM }}>bitflowvlsi.com</div>
      </div>
      <Art svg={art} w={630} h={630} />
    </div>
  );
}

// ── Tiles ─────────────────────────────────────────────────────────────────────
/** Tiles at their places, with the cells that switched in the last of a few clock cycles lit. */
export function tilesSvg(tiles: { tile: Tile; col: number; row: number }[], pad: number): string {
  const c = tiles.map((t) => t.col), r = tiles.map((t) => t.row), street = PITCH_UM - TILE_UM, x0 = Math.min(...c) * PITCH_UM, y0 = Math.min(...r) * PITCH_UM;
  const w = (Math.max(...c) + 1) * PITCH_UM - street - x0, h = (Math.max(...r) + 1) * PITCH_UM - street - y0, side = Math.max(w, h) + 2 * pad;
  const cells = tiles.map(({ tile, col, row }) => {
    const ox = col * PITCH_UM - x0, top = h - (row * PITCH_UM - y0), clock = treeOf(tile, "clk").cells, run = runTile(tile), lit = new Set<number>();
    for (let k = 0; k < 44; k++) { run.step((k >> 3) & 255, k < 2 ? 1 : 0); lit.clear(); run.changed((i) => lit.add(i)); }
    return rect(ox, top - TILE_UM, TILE_UM, TILE_UM, FLOOR) + tile.cells.map(([kind, drive, x, y], i) => rect(ox + x, top - y - ROW_UM, Math.max(0.6, widthOf(kind, drive) - 0.3), ROW_UM - 0.4, lit.has(i) ? `rgb(${GLOW})` : paintOf(kind, clock.has(i)))).join("");
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="630" height="630" viewBox="${(w - side) / 2} ${(h - side) / 2} ${side} ${side}">${cells}</svg>`;
}
/** The chip /live opens on, with its wires, and the cells that switched last lit. */
export function liveSvg(): string {
  const { tile } = first as unknown as Shown, run = runLive({ ...first, from: [], name: "" } as unknown as Shown), lit = new Set<number>(), side = Math.max(tile.w, tile.h) + 4, w = first.wires;
  for (const p of run.inputs) if (!p.reset) run.set(p.name, 1); for (let k = 0; k < 48; k++) { run.step(); lit.clear(); run.changed((i) => lit.add(i)); }
  const cells = tile.cells.map(([kind, drive, x, y], i) => rect(x + 0.08, tile.h - y - ROW_UM + 0.08, widthOf(kind, drive) - 0.16, ROW_UM - 0.16, lit.has(i) ? `rgb(${GLOW})` : paintOf(kind, false))).join("");
  const lines = METAL.map((c, l) => { let d = ""; for (let i = 0; i < w.length; i += 6) if (w[i + 1] === l) d += `M${w[i + 2]} ${(tile.h - w[i + 3]).toFixed(2)}L${w[i + 4]} ${(tile.h - w[i + 5]).toFixed(2)}`; return `<path d="${d}" stroke="${c}" stroke-width="0.14" stroke-linecap="round" fill="none"/>`; }).join("");
  let dots = ""; for (let i = 0; i < w.length; i += 6) if (w[i + 1] === CONTACT) dots += rect(w[i + 2] - 0.13, tile.h - w[i + 3] - 0.13, 0.26, 0.26, "rgba(255,255,255,.3)");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="630" height="630" viewBox="${(tile.w - side) / 2} ${(tile.h - side) / 2} ${side} ${side}">${rect(0, 0, tile.w, tile.h, FLOOR)}${cells}${lines}${dots}</svg>`;
}
/** The Pentium's table, with the famous remainder in its gap; and the first milliseconds of WIRE's box. */
export function tableSvg(): string {
  const w = 36, h = 1500, top = 205, d = divide(KNOWN[0].a, KNOWN[0].b), fill: Record<string, string> = { 2: "rgba(0,232,122,.62)", 1: "rgba(0,232,122,.24)" };
  const cells = RUNS.filter((r) => r.q > 0).map((r) => rect((r.D - 16) * w, down(r.to + 1) * h - top, w - 2, ((r.to - r.from + 1) / ROWS) * h, fill[r.q])).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="630" height="630" viewBox="-10 0 630 630"><g>${cells}<path d="${edge(w, h, 1)}" transform="translate(0 ${-top})" fill="none" stroke="${INK}" stroke-width="3" stroke-dasharray="10 8"/><circle cx="${(d.D - 16) * w + w / 2 - 1}" cy="${((down(d.steps[d.hole].P) - 0.5 / ROWS) * h - top).toFixed(1)}" r="13" fill="#ff4f4f" stroke="${INK}" stroke-width="4"/></g></svg>`;
}
export function wakeSvg(): string {
  const at = 390, ticks = Array.from({ length: 16 }, (_, k) => `H${at + k * 14}V150h7V210`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="630" height="630" viewBox="0 0 630 630">${rect(110, 90, at - 110, 450, "rgba(255,184,77,.12)")}<path d="M20 210${ticks}H610" fill="none" stroke="${BLUE}" stroke-width="4"/><path d="M20 370H110V310H${at}V370H610" fill="none" stroke="#ffb84d" stroke-width="5"/><path d="M20 510H110V440H${at}V510H610" fill="none" stroke="#ff4f4f" stroke-width="8"/></svg>`;
}
/** The obvious test of this week's mistake, which passes, and a question mark over what comes after it. */
export function catchSvg(): string {
  const c = CATCHES[latest() - 1], ones = c.inputs.map((p, i) => [p, i] as const).filter(([[, w]]) => w === 1), wave = (v: number[], y: number, colour: string) => { let d = `M20 ${v[0] ? y : y + 60}`; v.forEach((b, t) => { if (t && b !== v[t - 1]) d += `V${b ? y : y + 60}`; d += `H${20 + (t + 1) * 76}`; }); return `<path d="${d}" fill="none" stroke="${colour}" stroke-width="5"/>`; };
  const bits = (ones.length ? ones.slice(0, 2).map(([, i]) => c.test.slice(0, 5).map((r) => r[i])) : [[0, 1, 1, 0, 1]]).map((v) => [...v, ...Array<number>(Math.max(0, 5 - v.length)).fill(0)]);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="630" height="630" viewBox="0 0 630 630">${bits.map((v, k) => wave(v, 110 + k * 120, BLUE)).join("")}${wave([0, 1, 1, 0, 0], 390, INK)}${rect(420, 90, 170, 390, "rgba(255,79,79,.16)", ' rx="10"')}<path d="M478 235c0-56 72-58 72-6 0 36-40 38-40 78" fill="none" stroke="#ff4f4f" stroke-width="14" stroke-linecap="round"/><circle cx="510" cy="352" r="10" fill="#ff4f4f"/></svg>`;
}
/** How close a real chip comes to being too slow: what the example on /scripts draws. Red is below zero. */
export const slackSvg = () => `<svg xmlns="http://www.w3.org/2000/svg" width="630" height="630" viewBox="0 0 630 630">${BARS.map((k, i) => k ? rect(20 + i * 24, 510 - k * 33, 18, k * 33, i < 8 ? "#ff4f4f" : GREEN, ' rx="3"') : rect(20 + i * 24, 506, 18, 4, DIM)).join("")}${rect(208, 90, 3, 440, INK)}</svg>`;
/** ponytail: a picture holds this many tiles, from the middle out; a drawing of thousands of cells takes a server seconds. */
const TILES = 36;
async function wholeChip() {
  const { tiles } = await chip(null), art = tilesSvg(tiles.slice(0, TILES).map((t) => ({ tile: unpack(t.tile), ...spot(t.slot) })), 14);
  return beside("The Living Chip", `One chip, shared by everyone. ${tiles.length} designs, ${n(tiles.reduce((a, t) => a + t.cells, 0))} real cells, all running in your browser.`, art);
}
/** A tile as a visitor sees it, or null: gone, or off the chip until staff have looked at its reports. */
export const tileOnShow = async (id: string) => (await chip(null)).tiles.find((t) => t.id === id) ?? null;
async function oneTile(id: string) {
  const t = await tileOnShow(id);
  return t && beside(t.name, `By ${t.owner}, on the Living Chip. ${n(t.cells)} real cells on SkyWater 130 nm, running in your browser.`, tilesSvg([{ tile: unpack(t.tile), col: 0, row: 0 }], 5));
}

// ── Gate Sumo ─────────────────────────────────────────────────────────────────
/** The longest of the three bouts from above, most of the way through: where each robot is and how it got there. Who wins isn't given away. */
async function sumo(aId: string, bId: string) {
  const w = aId === bId ? null : await watch(aId, bId, null); if (!w) return null;
  const long = w.bouts.map((b) => ({ start: b.start, tapes: b.tapes.map((t) => new Uint8Array(Buffer.from(t, "base64"))) as [Uint8Array, Uint8Array] })).sort((x, y) => y.tapes[0].length - x.tapes[0].length)[0];
  const all = replay(long.start, ...long.tapes), frames = all.slice(0, Math.max(2, Math.ceil(all.length * 0.72))), R = 430;
  const bots = [w.a, w.b].map((side, k) => {
    const path = frames.filter((_, i) => i % 4 === 0 || i === frames.length - 1).map((f) => `${f[k].x.toFixed(1)},${(-f[k].y).toFixed(1)}`).join(" "), at = frames[frames.length - 1][k];
    return { trail: `<polyline points="${path}" fill="none" stroke="${side.colour}" stroke-opacity=".5" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>`,
      body: `<g transform="translate(${at.x.toFixed(1)} ${(-at.y).toFixed(1)}) rotate(${(-at.a * 180 / Math.PI).toFixed(1)})"><circle r="${ROBOT + 5}" fill="#0b0c0d"/><circle r="${ROBOT}" fill="${side.colour}"/><path d="M30.4 -34.7A46 46 0 0 1 30.4 34.7" fill="none" stroke="#dfe3e7" stroke-width="9"/><rect x="-26" y="-14" width="28" height="28" fill="#0c0e10"/></g>` };
  });
  const art = `<svg xmlns="http://www.w3.org/2000/svg" width="630" height="630" viewBox="${-R} ${-R} ${2 * R} ${2 * R}"><circle r="${RING + 9}" fill="#5b3b1d"/><circle r="${RING}" fill="#f3f1ea"/><circle r="${RING - RIM}" fill="#23211f"/><rect x="-62" y="-50" width="10" height="100" fill="#cfc9bd"/><rect x="52" y="-50" width="10" height="100" fill="#cfc9bd"/>${bots.map((b) => b.trail).join("")}${bots.map((b) => b.body).join("")}</svg>`;
  return beside(`${w.a.name} against ${w.b.name}`, `Two robots in Gate Sumo, each run by a circuit: ${n(w.a.weight)} gates against ${n(w.b.weight)}. Who goes out first?`, art);
}

// ── CPUs ──────────────────────────────────────────────────────────────────────
async function race(aId: string, bId: string) {
  const [a, b] = await Promise.all([racer(aId, null), racer(bId, null)]); if (!a || !b) return null;
  const season = a.house ? b.season : a.season, programs = programsOf(season).slice(0, counting(season)).filter((p) => a.cycles[p.id] && b.cycles[p.id]); if (!programs.length) return null;
  const sides = [a, b].map((r) => ({ r, us: programs.reduce((t, p) => t + r.cycles[p.id] / r.mhz, 0) })), slow = Math.max(...sides.map((s) => s.us));
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "60px 64px 56px", background: BACK, color: INK }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 32 }}><div style={{ display: "flex", color: GREEN }}>BitFlow Core League</div><div style={{ display: "flex", color: DIM, fontSize: 26 }}>bitflowvlsi.com</div></div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        {sides.map(({ r, us }, i) => (
          <div key={i} style={{ display: "flex", flexDirection: "column", marginTop: i ? 44 : 0 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}><div style={{ display: "flex", fontSize: 50 }}>{r.name}</div><div style={{ display: "flex", fontSize: 50, color: i ? BLUE : GREEN }}>{`${n(us)} µs`}</div></div>
            <div style={{ display: "flex", height: 34, marginTop: 14, background: "#15161d" }}><div style={{ display: "flex", width: `${(100 * us) / slow}%`, background: i ? BLUE : GREEN }} /></div>
            <div style={{ display: "flex", fontSize: 26, color: DIM, marginTop: 10 }}>{`${n(r.mhz)} MHz, ${n(Math.round(r.areaUm2))} µm² of logic`}</div>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", fontSize: 28, color: SOFT }}>{`Time to run ${programs.length === 1 ? `one program, ${programs[0].name}` : `the season's ${programs.length} programs`}. Less is better.`}</div>
    </div>
  );
}
/** Snake a while into its game, off the screen of the software CPU. The same every time, so worked out once. */
let snake: string | null = null;
function core() {
  if (!snake) {
    const p = PROGRAMS[0], m = new Machine(assemble(p.src).words, new PartsCore());
    for (let f = 0; f < 420; f++) { m.buttons = p.autopilot?.(m.screen) ?? 0; m.run(200_000); if (m.score >= 14) break; m.nextFrame(); }
    snake = `<svg xmlns="http://www.w3.org/2000/svg" width="630" height="630" viewBox="-1.5 -1.5 ${SIDE + 3} ${SIDE + 3}">${Array.from(m.screen, (v, i) => rect((i % SIDE) + 0.04, Math.floor(i / SIDE) + 0.04, 0.92, 0.92, p.colours[v])).join("")}</svg>`;
  }
  return beside("Build a CPU, then play Snake on it", "In RISC-V assembly, on a processor you swap for your own hardware, one part at a time.", snake);
}

// ── Wave of the Day ───────────────────────────────────────────────────────────
/** The puzzle as it's given: the inputs, and y as far as anyone gets to see it. */
function wave(day: number) {
  if (!isOut(day)) return null;
  const p = puzzle(day), L = 130, W = 1072, cell = (W - L) / CYCLES, X = (t: number) => L + t * cell;
  const lanes = [...(p.kind === "reg" ? [{ name: "clk", width: 0, wave: [] as number[], colour: DIM }] : []), ...p.inputs.map((i) => ({ ...i, colour: BLUE })), { name: "y", width: p.width, wave: p.shown, colour: GREEN }];
  const row = Math.min(92, 340 / lanes.length), H = lanes.length * row, pad = row * 0.2, words: { x: number; y: number; text: string; colour: string }[] = [];
  const shapes = lanes.map((l, i) => {
    const hi = i * row + pad, lo = (i + 1) * row - pad, mid = (hi + lo) / 2, line = (d: string) => `<path d="${d}" fill="none" stroke="${l.colour}" stroke-width="${l.name === "y" ? 5 : 3.5}" stroke-linejoin="round"/>`;
    if (l.name === "clk") return line(Array.from({ length: CYCLES }, (_, t) => `${t ? "L" : "M"}${X(t)} ${lo}V${hi}H${X(t + 0.5)}V${lo}H${X(t + 1)}`).join(""));
    const hidden = l.name === "y" ? rect(X(l.wave.length), hi, X(CYCLES) - X(l.wave.length), lo - hi, "#15161d") : "";
    if (hidden) words.push({ x: (X(l.wave.length) + X(CYCLES)) / 2, y: mid, text: "?", colour: INK });
    if (l.width === 1) return hidden + line(l.wave.map((v, t) => `${t ? "L" : "M"}${X(t)} ${v ? hi : lo}L${X(t + 1)} ${v ? hi : lo}`).join(""));
    const runs: { from: number; to: number; v: number }[] = []; l.wave.forEach((v, t) => { const r = runs[runs.length - 1]; if (r && r.v === v) r.to = t + 1; else runs.push({ from: t, to: t + 1, v }); });
    return hidden + runs.map((r) => { words.push({ x: (X(r.from) + X(r.to)) / 2, y: mid, text: String(r.v), colour: INK }); return line(`M${X(r.from)} ${mid}L${X(r.from) + 8} ${hi}H${X(r.to) - 8}L${X(r.to)} ${mid}L${X(r.to) - 8} ${lo}H${X(r.from) + 8}Z`); }).join("");
  }).join("");
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "52px 64px 48px", background: BACK, color: INK }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}><div style={{ display: "flex", fontSize: 58 }}>{`Wave of the Day ${day}`}</div><div style={{ display: "flex", fontSize: 32, color: GREEN }}>BitFlow</div></div>
      <div style={{ display: "flex", position: "relative", width: W, height: H }}>
        <Art svg={`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${Array.from({ length: CYCLES + 1 }, (_, t) => rect(X(t) - 0.5, 0, 1, H, "#22232d")).join("")}${shapes}</svg>`} w={W} h={H} />
        {lanes.map((l, i) => <div key={l.name} style={{ position: "absolute", left: 0, top: i * row, height: row, display: "flex", alignItems: "center", fontSize: 34, color: l.colour }}>{l.name}</div>)}
        {words.map((w, i) => <div key={i} style={{ position: "absolute", left: w.x - 40, top: w.y - 24, width: 80, height: 48, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 28, color: w.colour }}>{w.text}</div>)}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28, color: SOFT }}><div style={{ display: "flex" }}>One line of Verilog draws y. Six tries to find it.</div><div style={{ display: "flex", color: DIM, fontSize: 26 }}>bitflowvlsi.com</div></div>
    </div>
  );
}

/** The picture for /share/<what>, or null when there's no such thing to show. */
export async function picture(what: readonly string[]): Promise<ReactElement | null> {
  const [kind, a, b, more] = what; if (more !== undefined) return null;
  if (kind === "chip" && a === undefined) return wholeChip();
  if (kind === "tile" && a && b === undefined) return oneTile(a);
  if (kind === "sumo" && a && b) return sumo(a, b);
  if (kind === "race" && a && b) return race(a, b);
  if (kind === "core" && a === undefined) return core();
  if (kind === "live" && a === undefined) return beside("Type Verilog, get a chip", "Change a line, and its cells find their places, get wired up and start running. In your browser, on real SkyWater cells.", liveSvg());
  if (kind === "famous-bugs" && b === undefined) {
    if (a === undefined) return beside("Bugs that made history", "The Pentium that got divisions wrong, and the NASA telescope that failed as it was switched on. Break them, mend them, and prove it.", tableSvg());
    if (a === "pentium-division") return beside("The $475 million division", "Type two numbers, and watch a remainder fall through the gap in the Pentium's table.", tableSvg());
    if (a === "wire-telescope") return beside("The telescope that lost its cover", "Its reset was waiting for a clock that hadn't started. Switch it on and see.", wakeSvg());
  }
  if (kind === "fab" && a === undefined) return beside("Your own fab", "Make a slice of a real chip, step by step from a bare wafer. Then find out why some copies don't work.", fabPicture.jpg);
  if (kind === "firmware" && a === undefined) return beside("C on the CPU you built", "Write C, and it runs on a small RISC-V computer in your browser: LEDs, buttons, a serial line and interrupts.", boardPicture.jpg);
  if (kind === "analog" && a === undefined) return beside("Shape your own transistors", "Pull real transistors into shape and watch the circuit answer. Simulated in your browser, with SkyWater's own models.", analogPicture.jpg);
  if (kind === "scripts" && a === undefined) return beside("Python for chip engineers", "Write the scripts they write, on real reports of chips we built. This one shows how much of a chip is too slow.", slackSvg());
  if (kind === "catch" && a === undefined) return beside("Catch the AI", "It wrote this Verilog. It builds, it passes the obvious test, and it's wrong. Can you find the inputs that show it?", catchSvg());
  if (kind === "wave" && b === undefined) return wave(a === undefined ? today() : /^\d{1,5}$/.test(a) ? Number(a) : 0);
  return null;
}
