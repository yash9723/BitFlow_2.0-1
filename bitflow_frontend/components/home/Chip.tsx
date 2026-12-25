"use client";
/**
 * components/home/Chip.tsx — the finished layout of the line, running: every bar is a real logic cell in its real place
 * (lib/home/lines.json, from layout/tiles/home), and it lights when its output changes. Slowed down from the picked pixel on, so the
 * switching can be seen; the small picture beside it came out of these same cells at full speed. Loaded on its own, for its data.
 * The five taps were laid out by the real tools. A visitor's own line is laid out here, when they ask for it (hooks/useLiveChip.ts).
 */
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLine } from "@/components/home/line";
import { CLOCK, FLOOR, GLOW, LOGIC, REGISTER, ROW_UM, paintOf } from "@/lib/chip/paint";
import { runTile, type RunningTile } from "@/lib/chip/run";
import { CELLS, treeOf, widthOf, type Tile } from "@/lib/chip/tile";
import { FILES, H, W, lineOf, moduleOf, type Tap } from "@/lib/home/line";
import LINES from "@/lib/home/lines.json";
import { PIXELS } from "@/lib/home/palette";
import { MOST_CELLS, toHash } from "@/lib/live/code";
import type { Shown } from "@/lib/live/worker";
import { useLiveChip } from "@/hooks/useLiveChip";

const TICKS_A_SECOND = 8, tiles = LINES as unknown as Record<string, Tile>;
const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
const LINK = `text-pale underline decoration-rim underline-offset-4 transition-colors hover:text-bright hover:decoration-phosphor ${FOCUS}`;

/** A live chip with the ports a tile has: this page's module has those same four. */
const asTile = ({ tile, io }: Shown): Tile => ({ ...tile, ports: { clk: tile.ports.clk, rst: io.rst.bits, in: io.in.bits, out: io.out.bits } });

/** One whole picture from the tile's own cells. */
function paint(tile: Tile, el: HTMLCanvasElement) {
  const s = runTile(tile), g = el.getContext("2d")!, image = g.createImageData(W, H), px = new Uint32Array(image.data.buffer); s.step(70, 1);
  for (let i = 0; i < W * H; i++) s.step(70, 0);                            // carries t to 70, like the page's first picture
  for (let i = 0; i < W * H; i++) px[i] = PIXELS[s.step(0, 0) >> 4];
  g.putImageData(image, 0, 0);
}

export default function Chip() {
  const { line, tap, pick, playing } = useLine(), kept = useRef<Tap>("^"); if (tap) kept.current = tap;
  const op = kept.current, [asked, setAsked] = useState(false), code = useMemo(() => moduleOf(line), [line]), live = useLiveChip(code, { most: MOST_CELLS, on: asked && !tap }), mine = !tap && asked && !live.busy && !live.problem ? live.chip : null, own = useMemo(() => mine && asTile(mine), [mine]), tile = own ?? tiles[FILES[op]], canvas = useRef<HTMLCanvasElement>(null), small = useRef<HTMLCanvasElement>(null), [run, setRun] = useState(true);
  const s = useRef({ sim: null as RunningTile | null, lit: new Uint8Array(0), tick: 0, dirty: true }), [at, setAt] = useState({ x: 0, y: 0, out: 0 });
  const registers = useMemo(() => tile.cells.filter((c) => CELLS[c[0]].ff).length, [tile]), start = pick.y * W + pick.x, going = useRef(true); going.current = run && playing;
  useEffect(() => { paint(tile, small.current!); }, [tile]);
  const step = useRef(() => {}); step.current = () => { const st = s.current; if (!st.sim) return; const out = st.sim.step(0, 0), i = st.tick++ % (W * H); st.sim.changed((c) => { st.lit[c] = 255; }); st.dirty = true; setAt({ x: i % W, y: Math.floor(i / W), out }); };
  // Straight to the picked pixel at full speed, then slowly. That's thousands of ticks, so not for every pixel a pointer passes over.
  useEffect(() => { const go = setTimeout(() => { const sim = runTile(tile); sim.step(0, 1); for (let i = 0; i < start; i++) sim.step(0, 0); sim.changed(() => {}); s.current = { sim, lit: new Uint8Array(tile.cells.length), tick: start, dirty: true }; step.current(); }, 120); return () => clearTimeout(go); }, [tile, start]);
  useEffect(() => {
    const el = canvas.current!, g = el.getContext("2d")!, clock = treeOf(tile, "clk").cells; let raf = 0, last = performance.now(), owed = 0, seen = true;
    const size = () => { const d = Math.min(2, window.devicePixelRatio || 1); el.width = Math.round(el.clientWidth * d); el.height = Math.round(el.clientHeight * d); s.current.dirty = true; };
    const ro = new ResizeObserver(size); ro.observe(el); size(); const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; }); io.observe(el);
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame); const dt = Math.min(100, t - last), { lit } = s.current; last = t; if (!seen) return;
      if (going.current) { owed += dt * TICKS_A_SECOND / 1000; if (owed >= 1) { owed %= 1; step.current(); } for (let i = 0; i < lit.length; i++) lit[i] = Math.max(0, lit[i] - dt * 0.9); }
      if (!going.current && !s.current.dirty) return; s.current.dirty = false;
      const k = Math.min(el.width / tile.w, el.height / tile.h), left = (el.width - tile.w * k) / 2, foot = (el.height + tile.h * k) / 2; g.fillStyle = FLOOR; g.fillRect(0, 0, el.width, el.height);
      tile.cells.forEach(([kind, drive, x, y], i) => { const b = [left + x * k, foot - (y + ROW_UM) * k, Math.max(1, widthOf(kind, drive) * k - 1), Math.max(1, ROW_UM * k - 1)] as const; g.fillStyle = paintOf(kind, clock.has(i)); g.fillRect(...b); if (lit[i]) { g.fillStyle = `rgba(${GLOW},${lit[i] / 255})`; g.fillRect(...b); } });
    };
    raf = requestAnimationFrame(frame); return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
  }, [tile]);
  const swatch = (c: string, what: string) => <span className="flex items-center gap-1.5"><span aria-hidden className="h-2 w-4" style={{ background: c }} />{what}</span>;
  const button = `rounded-md border border-rim px-3 py-1.5 text-small text-pale transition-colors hover:border-ghost hover:text-bright ${FOCUS}`;
  return (
    <div className="grid items-start gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
      <div>
        <canvas ref={canvas} role="img" aria-label={`The finished layout of out <= ${own ? line : lineOf(op)}: ${tile.cells.length} logic cells, lighting up as they switch`} className="aspect-square w-full" />
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-small text-ghost">{swatch(LOGIC, "logic")}{swatch(REGISTER, "registers")}{swatch(CLOCK, "clock tree")}</p>
      </div>
      <div className="space-y-6">
        {!tap && (own ? <p role="status" className="border-l-2 border-phosphor pl-4 text-body text-pale">This is <span className="no-ligatures font-mono text-bright">out &lt;= {line}</span>, laid out just now in your browser, by simplified rules. <button type="button" onClick={async () => { window.location.assign(`/live${await toHash(code)}`); }} className={LINK}>See its wires, and change the rest of it</button></p>
          : <div role="status" className="space-y-3 border-l-2 border-warn pl-4 text-body text-pale"><p>{live.problem && asked ? `This line couldn't be laid out here. ${live.problem.text}` : "Nobody has laid your own line out yet."} Until then, this is <span className="no-ligatures font-mono text-bright">out &lt;= {lineOf(op)}</span>.</p>
            {!asked ? <><button type="button" className={button} onClick={() => setAsked(true)}>Lay out my line</button><p className="text-small text-ghost">In your browser, in seconds. The first time also downloads Yosys, about 6 MB.</p></> : live.busy && <p className="text-bright">{live.loading ? "Loading Yosys…" : "Laying it out…"}</p>}</div>)}
        <p className="text-body text-pale"><strong className="font-semibold text-bright">{tile.cells.length} cells</strong> on a chip {Math.round(tile.w)} thousandths of a millimetre wide, in SkyWater&apos;s 130 nm process. That&apos;s the whole circuit: {tap || own ? "your line" : "that line"}, {registers} registers, and the counters that move x, y and t.</p>
        <figure>
          <canvas ref={small} width={W} height={H} role="img" aria-label="One picture, drawn by the cells of this layout" className="aspect-video w-full max-w-[420px] [image-rendering:pixelated]" />
          <figcaption className="mt-2 text-small text-ghost">Drawn by this layout&apos;s own cells, one pixel per clock tick.</figcaption>
        </figure>
        <div>
          <p className="font-mono text-small text-ghost">x <span className="inline-block w-[3ch] text-right text-pale">{at.x}</span>  y <span className="inline-block w-[2ch] text-right text-pale">{at.y}</span>  out <span data-testid="chip-out" className="inline-block w-[3ch] text-right text-phosphor">{at.out}</span></p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={button} onClick={() => setRun(!run)}>{run && playing ? "Stop the clock" : "Start the clock"}</button>
            <button type="button" className={button} onClick={() => { setRun(false); s.current.lit.fill(0); step.current(); }}>One clock tick</button>
          </div>
        </div>
      </div>
    </div>
  );
}
