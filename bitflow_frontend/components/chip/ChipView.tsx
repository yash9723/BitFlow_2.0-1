"use client";
/**
 * components/chip/ChipView.tsx — the Living Chip on screen: every tile's real cells at their real places (lib/chip/draw.ts), each
 * tile simulated on those same cells (lib/chip/run.ts). Drag to move, pinch or Ctrl + wheel to zoom, click a tile, then a cell.
 * Clock cells glow steadily instead of blinking. Someone who asked for less motion gets it stopped, with a Step button.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PITCH_UM, ROW_UM, STREET_UM, chipDrawing, type ChipDrawing, type View } from "@/lib/chip/draw";
import { spot } from "@/lib/chip/rules";
import { runTile, type RunningTile } from "@/lib/chip/run";
import { CELLS, TILE_UM, widthOf, type Tile } from "@/lib/chip/tile";

export interface Shown { id: string; slot: number; name: string; owner: string; tile: Tile }
export interface Live { out: number; input: number; cell: { index: number; value: 0 | 1 | null } | null; cycle: number }

const SPEEDS = [{ perSecond: 3, label: "3 a second" }, { perSecond: 12, label: "12 a second" }, { perSecond: 60, label: "60 a second" }];
const COLOURS = { logic: [0.09, 0.27, 0.16], register: [0.12, 0.27, 0.42], clock: [0.62, 0.45, 0.1], floor: [0.022, 0.05, 0.034], glow: [0.36, 1, 0.58] } as const;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export default function ChipView({ tiles, picked, onPick, cell, onCell, input, onLive }: {
  tiles: Shown[]; picked: string | null; onPick: (id: string | null) => void; cell: number | null; onCell: (cell: number | null) => void;
  /** What the picked tile's inputs are set to, or null for the count every tile gets. */
  input: number | null; onLive: (live: Live) => void;
}) {
  const box = useRef<HTMLDivElement>(null), gl = useRef<HTMLCanvasElement>(null), over = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(false), [speed, setSpeed] = useState(3), [ready, setReady] = useState(false), [flat, setFlat] = useState(false);
  const spots = useMemo(() => tiles.map((t) => spot(t.slot)), [tiles]);
  const s = useRef({ view: { x: 0, y: 0, scale: 1 } as View, goal: null as View | null, sims: [] as RunningTile[], outs: [] as number[], drawing: null as ChipDrawing | null, cycle: 0, dirty: true, still: false, /** Showing all of it, so a new size means a new fit. */ all: true });
  const now = useRef({ tiles, spots, picked, cell, input, onLive, playing, speed }); now.current = { tiles, spots, picked, cell, input, onLive, playing, speed };

  const whole = useCallback((): View => {
    const { spots } = now.current, r = box.current!.getBoundingClientRect();
    const c = spots.map((p) => p.col), w = spots.map((p) => p.row), x0 = Math.min(...c), x1 = Math.max(...c) + 1, y0 = Math.min(...w), y1 = Math.max(...w) + 1;
    return { x: (x0 + x1) / 2 * PITCH_UM - STREET_UM / 2, y: (y0 + y1) / 2 * PITCH_UM - STREET_UM / 2, scale: Math.min(r.width / ((x1 - x0) * PITCH_UM + 20), r.height / ((y1 - y0) * PITCH_UM + 20)) };
  }, []);
  const go = useCallback((v: View, all = false) => { s.current.all = all; s.current.goal = v; if (s.current.still) { s.current.view = v; s.current.goal = null; } s.current.dirty = true; }, []);
  const zoom = useCallback((by: number, at?: [number, number]) => {
    const { view } = s.current, r = box.current!.getBoundingClientRect(), px = at ? at[0] - r.left - r.width / 2 : 0, py = at ? -(at[1] - r.top - r.height / 2) : 0, scale = clamp(view.scale * by, whole().scale * 0.7, 40);
    const v = { x: view.x + px / view.scale - px / scale, y: view.y + py / view.scale - py / scale, scale };
    if (at) { s.current.all = false; s.current.view = v; s.current.goal = null; s.current.dirty = true; } else go(v);
  }, [go, whole]);

  /** What the picked tile's inputs are now: what you set, or what the last clock cycle counted to. */
  const inputNow = useCallback(() => now.current.input ?? ((s.current.cycle - 1) >> 3) & 255, []);
  /** One clock cycle on every tile. */
  const tick = useCallback(() => {
    const st = s.current, { tiles, picked, input } = now.current, lit = st.drawing?.lit;
    st.sims.forEach((sim, i) => {
      const at = st.drawing?.from[i] ?? 0;
      st.outs[i] = sim.step(tiles[i].id === picked && input !== null ? input : (st.cycle >> 3) & 255, st.cycle < 2 ? 1 : 0);
      sim.changed((k) => { if (lit) lit[at + k] = 255; });
    });
    st.cycle++; st.dirty = true;
  }, []);
  const tell = useCallback(() => {
    const st = s.current, { tiles, picked, cell, onLive } = now.current, i = tiles.findIndex((t) => t.id === picked);
    if (i >= 0 && st.sims[i]) onLive({ out: st.outs[i] ?? 0, input: inputNow(), cycle: st.cycle, cell: cell === null ? null : { index: cell, value: st.sims[i].value(cell) } });
  }, [inputNow]);

  // Build every tile's circuit, a few at a time so the page stays quick.
  useEffect(() => {
    let gone = false; const st = s.current; setReady(false);
    (async () => {
      const sims: RunningTile[] = [];
      for (let i = 0; i < tiles.length; i++) { sims.push(runTile(tiles[i].tile)); if (i % 6 === 5) await new Promise((r) => setTimeout(r)); if (gone) return; }
      const d = gl.current && chipDrawing(gl.current, tiles.map((t, i) => ({ tile: t.tile, ...spots[i] })), sims.map((x) => x.clock), COLOURS as unknown as Parameters<typeof chipDrawing>[3]);
      st.sims = sims; st.outs = []; st.drawing = d || null; st.cycle = 0; st.view = whole(); st.goal = null; st.all = true; st.dirty = true;
      setFlat(!d); setReady(true);
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches; st.still = calm; setPlaying(!calm);
      tick(); tick(); tick(); tell();
    })();
    return () => { gone = true; };
  }, [tiles, spots, whole, tick, tell]);

  useEffect(() => {
    if (!ready) return;
    const st = s.current, canvas = gl.current!, top = over.current!, ctx = top.getContext("2d")!; let raf = 0, last = performance.now(), owed = 0, told = 0, seen = true;
    const size = () => { const r = box.current!.getBoundingClientRect(), k = Math.min(2, window.devicePixelRatio || 1); for (const c of [canvas, top]) { c.width = Math.round(r.width * k); c.height = Math.round(r.height * k); } if (st.all) { st.view = whole(); st.goal = null; } st.dirty = true; };
    const ro = new ResizeObserver(size); ro.observe(box.current!); size();
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; }); io.observe(box.current!);
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(100, t - last); last = t; if (!seen) return;
      const { playing, speed, tiles, spots, picked, cell } = now.current;
      if (playing) { owed += dt * speed / 1000; for (let n = 0; owed >= 1 && n < 2; n++) { tick(); owed--; } if (owed > 2) owed = 0; }
      if (st.goal) { const k = 1 - Math.exp(-dt / 110), g = st.goal, v = st.view; st.view = { x: v.x + (g.x - v.x) * k, y: v.y + (g.y - v.y) * k, scale: v.scale * (g.scale / v.scale) ** k }; if (Math.abs(g.scale / st.view.scale - 1) < 0.002 && Math.hypot(g.x - st.view.x, g.y - st.view.y) * g.scale < 0.4) { st.view = g; st.goal = null; } st.dirty = true; }
      if (t - told > 120) { told = t; tell(); }
      if (!st.dirty && !playing) return;
      st.dirty = false;
      const k = canvas.width / box.current!.clientWidth, v = { ...st.view, scale: st.view.scale * k };
      if (st.drawing) { tiles.forEach((x, i) => { st.drawing!.lit[i] = x.id === picked ? 255 : 0; }); if (playing) st.drawing.fade(Math.ceil(dt * 255 / clamp(1000 / speed, 90, 420))); st.drawing.draw(v); }
      // names, and what the picked cell is wired to
      const X = (x: number) => (x - v.x) * v.scale + top.width / 2, Y = (y: number) => top.height / 2 - (y - v.y) * v.scale, wide = TILE_UM * v.scale;
      ctx.clearRect(0, 0, top.width, top.height);
      const type = Math.min(12 * k, STREET_UM * v.scale * 0.75);
      if (type > 8 * k) { ctx.textBaseline = "top"; tiles.forEach((x, i) => { ctx.font = `${Math.min(type, wide / (x.name.length * 0.62))}px ui-monospace, monospace`; const px = X(spots[i].col * PITCH_UM), py = Y(spots[i].row * PITCH_UM) + 2 * k; if (px > top.width || px + wide < 0 || py > top.height || py < 0) return; ctx.fillStyle = x.id === picked ? "#5cff94" : "#9fb8a6"; ctx.save(); ctx.beginPath(); ctx.rect(px, py, wide, 16 * k); ctx.clip(); ctx.fillText(x.name, px, py); ctx.restore(); }); }
      const at = tiles.findIndex((x) => x.id === picked), tile = tiles[at]?.tile;
      if (tile) { ctx.strokeStyle = "#2bff88"; ctx.lineWidth = 1.5 * k; ctx.strokeRect(X(spots[at].col * PITCH_UM), Y(spots[at].row * PITCH_UM + TILE_UM), wide, wide); }
      if (tile && cell !== null && tile.cells[cell]) {
        const ox = spots[at].col * PITCH_UM, oy = spots[at].row * PITCH_UM, mid = (i: number) => { const c = tile.cells[i]; return [X(ox + c[2] + widthOf(c[0], c[1]) / 2), Y(oy + c[3] + ROW_UM / 2)] as const; }, outsOf = (i: number) => { const c = tile.cells[i], n = CELLS[c[0]].i.length; return c.slice(4 + n) as number[]; }, insOf = (i: number) => { const c = tile.cells[i], n = CELLS[c[0]].i.length; return c.slice(4, 4 + n) as number[]; };
        const from = new Set(insOf(cell).filter((n) => n > 1)), to = new Set(outsOf(cell)), [cx, cy] = mid(cell); ctx.lineWidth = 1.25 * k;
        tile.cells.forEach((_, i) => { if (i === cell) return; const feeds = outsOf(i).some((n) => from.has(n)), reads = insOf(i).some((n) => to.has(n)); if (!feeds && !reads) return; const [x, y] = mid(i); ctx.strokeStyle = feeds ? "#6cb8ff" : "#5cff94"; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y); ctx.stroke(); });
        const c = tile.cells[cell]; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2 * k; ctx.strokeRect(X(ox + c[2]), Y(oy + c[3] + ROW_UM), Math.max(3, widthOf(c[0], c[1]) * v.scale), Math.max(3, ROW_UM * v.scale));
      }
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
  }, [ready, tick, tell, whole]);
  // Plain logic answers a new input at once, without waiting for the clock.
  useEffect(() => {
    const st = s.current, i = now.current.tiles.findIndex((t) => t.id === picked), sim = st.sims[i], lit = st.drawing?.lit, at = st.drawing?.from[i] ?? 0;
    if (sim) { st.outs[i] = sim.look(inputNow()); sim.changed((k) => { if (lit) lit[at + k] = 255; }); }
    st.dirty = true; tell();
  }, [picked, cell, input, inputNow, tell]);
  // Fly to a tile when it's picked, from here or from the list.
  useEffect(() => {
    if (!ready) return; const i = tiles.findIndex((t) => t.id === picked); if (i < 0) return;
    const r = box.current!.getBoundingClientRect(); go({ x: spots[i].col * PITCH_UM + TILE_UM / 2, y: spots[i].row * PITCH_UM + TILE_UM / 2, scale: Math.min(r.width, r.height) / (TILE_UM * 1.18) });
  }, [picked, ready, tiles, spots, go]);

  // Ctrl + wheel, and a trackpad's pinch, zoom; a plain wheel scrolls the page. React's own wheel listener can't stop the browser's zoom.
  useEffect(() => { const el = box.current!, wheel = (e: WheelEvent) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoom(Math.exp(-clamp(e.deltaY, -60, 60) * 0.008), [e.clientX, e.clientY]); }; el.addEventListener("wheel", wheel, { passive: false }); return () => el.removeEventListener("wheel", wheel); }, [zoom]);
  const fingers = useRef(new Map<number, [number, number]>()), moved = useRef(0);
  const down = (e: React.PointerEvent) => { e.currentTarget.setPointerCapture(e.pointerId); if (!fingers.current.size) moved.current = 0; fingers.current.set(e.pointerId, [e.clientX, e.clientY]); };
  const move = (e: React.PointerEvent) => {
    const f = fingers.current, was = f.get(e.pointerId); if (!was) return;
    const other = [...f].find(([id]) => id !== e.pointerId)?.[1], st = s.current; moved.current += Math.hypot(e.clientX - was[0], e.clientY - was[1]);
    if (other) zoom(Math.hypot(e.clientX - other[0], e.clientY - other[1]) / Math.max(1, Math.hypot(was[0] - other[0], was[1] - other[1])), [(e.clientX + other[0]) / 2, (e.clientY + other[1]) / 2]);
    else if (moved.current > 5) { st.goal = null; st.all = false; st.view = { ...st.view, x: st.view.x - (e.clientX - was[0]) / st.view.scale, y: st.view.y + (e.clientY - was[1]) / st.view.scale }; st.dirty = true; }
    f.set(e.pointerId, [e.clientX, e.clientY]);
  };
  const up = (e: React.PointerEvent) => {
    const had = fingers.current.delete(e.pointerId); if (!had || moved.current > 5 || fingers.current.size || e.type === "pointercancel") return;
    const r = box.current!.getBoundingClientRect(), { view } = s.current, x = (e.clientX - r.left - r.width / 2) / view.scale + view.x, y = view.y - (e.clientY - r.top - r.height / 2) / view.scale;
    const i = spots.findIndex((p) => x >= p.col * PITCH_UM && x <= p.col * PITCH_UM + TILE_UM && y >= p.row * PITCH_UM && y <= p.row * PITCH_UM + TILE_UM);
    if (i < 0) { onCell(null); onPick(null); return; }
    if (tiles[i].id !== picked) { onCell(null); onPick(tiles[i].id); return; }
    const lx = x - spots[i].col * PITCH_UM, ly = y - spots[i].row * PITCH_UM, slack = 6 / view.scale; let best = -1, near = slack;
    tiles[i].tile.cells.forEach((c, k) => { const d = Math.hypot(Math.max(c[2] - lx, 0, lx - c[2] - widthOf(c[0], c[1])), Math.max(c[3] - ly, 0, ly - c[3] - ROW_UM)); if (d < near) { near = d; best = k; } });
    onCell(best < 0 ? null : best);
  };
  const key = (e: React.KeyboardEvent) => {
    const st = s.current, by = 60 / st.view.scale, d = { ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, by], ArrowDown: [0, -by] }[e.key];
    if (d) go({ ...(st.goal ?? st.view), x: (st.goal ?? st.view).x + d[0], y: (st.goal ?? st.view).y + d[1] }); else if (e.key === "+" || e.key === "=") zoom(1.4); else if (e.key === "-") zoom(1 / 1.4); else if (e.key === "0") { onPick(null); go(whole(), true); } else return;
    e.preventDefault();
  };

  const btn = "rounded-md border border-rim bg-pit px-3 py-1.5 text-[14px] text-pale transition-colors hover:border-ghost hover:text-bright disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
  return (
    <div className="min-w-0">
      <div ref={box} role="application" aria-label="The chip. Arrow keys move, plus and minus zoom, 0 shows all of it. The tiles are also listed below." tabIndex={0} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key}
        className="relative h-[min(62svh,640px)] min-h-[320px] cursor-grab touch-none overflow-hidden rounded-xl border border-rim bg-[#030604] active:cursor-grabbing focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor">
        <canvas ref={gl} aria-hidden className="absolute inset-0 h-full w-full" /><canvas ref={over} aria-hidden className="absolute inset-0 h-full w-full" />
        {!ready && <p className="absolute inset-0 grid place-items-center text-[14px] text-ghost">Powering up the chip…</p>}
        {ready && flat && <p className="absolute inset-0 grid place-items-center px-6 text-center text-[14px] text-ghost">This browser can&apos;t draw the chip (it needs WebGL 2). The tiles still run: pick one from the list.</p>}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" className={btn} disabled={!ready} onClick={() => setPlaying((p) => !p)}>{playing ? "Pause" : "Run"}</button>
        <button type="button" className={btn} disabled={!ready || playing} onClick={() => { s.current.drawing?.fade(255); tick(); tell(); }}>One clock cycle</button>
        <label className="flex items-center gap-2 text-[14px] text-ghost">Clock<select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="rounded-md border border-rim bg-pit px-2 py-1.5 text-[14px] text-pale focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor">{SPEEDS.map((x) => <option key={x.perSecond} value={x.perSecond}>{x.label}</option>)}</select></label>
        <span className="ml-auto flex gap-2"><button type="button" className={btn} aria-label="Zoom out" onClick={() => zoom(1 / 1.6)}>−</button><button type="button" className={btn} aria-label="Zoom in" onClick={() => zoom(1.6)}>+</button><button type="button" className={btn} onClick={() => { onCell(null); onPick(null); go(whole(), true); }}>Whole chip</button></span>
      </div>
    </div>
  );
}
