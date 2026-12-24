"use client";
/**
 * components/home/LiveTile.tsx — a finished chip tile running on the landing page. Every bar is a real logic cell at its real place,
 * simulated as wired in the layout (lib/chip/run.ts); a cell lights when its output changes. Few enough cells for a plain canvas.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { runTile, type RunningTile } from "@/lib/chip/run";
import { widthOf, type Tile } from "@/lib/chip/tile";

const ROW_UM = 2.72, PER_SECOND = 6, FLOOR = "#07100b", LOGIC = "#1b4c2d", REGISTER = "#22496f", CLOCK = "#a07319", GLOW = "92,255,148";
const BIT = "h-9 w-8 rounded border font-mono text-caption", FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
const BUTTON = `rounded-md border border-rim px-3 py-1.5 text-small text-pale transition-colors hover:border-ghost hover:text-bright ${FOCUS}`;
const BITS = [7, 6, 5, 4, 3, 2, 1, 0];

export default function LiveTile({ tile, name, start, tip }: { tile: Tile; name: string; /** What its inputs start at. */ start: number; tip: string }) {
  const canvas = useRef<HTMLCanvasElement>(null), [input, setInput] = useState(start), [out, setOut] = useState(0), [playing, setPlaying] = useState(false);
  const s = useRef({ sim: null as RunningTile | null, lit: new Uint8Array(0), cycle: 0, dirty: true }), now = useRef({ input, playing }); now.current = { input, playing };
  const lights = useCallback(() => { const { sim, lit } = s.current; sim?.changed((c) => { lit[c] = 255; }); s.current.dirty = true; }, []);
  const tick = useCallback(() => { const st = s.current; if (!st.sim) return; const o = st.sim.step(now.current.input, st.cycle++ < 2 ? 1 : 0); lights(); setOut(o); }, [lights]);

  useEffect(() => {
    s.current = { sim: runTile(tile), lit: new Uint8Array(tile.cells.length), cycle: 0, dirty: true };
    for (let i = 0; i < 4; i++) tick();
    setPlaying(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, [tile, tick]);
  // Plain logic answers a pressed input at once; registers wait for the clock.
  useEffect(() => { const { sim } = s.current; if (sim) { setOut(sim.look(input)); lights(); } }, [input, lights]);

  useEffect(() => {
    const el = canvas.current!, g = el.getContext("2d")!, clock = new Set(s.current.sim?.clock ?? []); let raf = 0, last = performance.now(), owed = 0, seen = true;
    const size = () => { const d = Math.min(2, window.devicePixelRatio || 1); el.width = Math.round(el.clientWidth * d); el.height = Math.round(el.clientHeight * d); s.current.dirty = true; };
    const ro = new ResizeObserver(size); ro.observe(el); size();
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; }); io.observe(el);
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(100, t - last), { lit } = s.current, { playing } = now.current; last = t; if (!seen) return;
      if (playing) { owed += dt * PER_SECOND / 1000; if (owed >= 1) { owed %= 1; tick(); } for (let i = 0; i < lit.length; i++) lit[i] = Math.max(0, lit[i] - dt * 0.9); }
      if (!playing && !s.current.dirty) return;
      s.current.dirty = false;
      const k = el.width / tile.w;
      g.fillStyle = FLOOR; g.fillRect(0, 0, el.width, el.height);
      tile.cells.forEach(([kind, drive, x, y], i) => {
        const box = [x * k, el.height - (y + ROW_UM) * k, Math.max(1, widthOf(kind, drive) * k - 1), Math.max(1, ROW_UM * k - 1)] as const;
        g.fillStyle = clock.has(i) ? CLOCK : /^e?df|^s(e?)df/.test(kind) ? REGISTER : LOGIC; g.fillRect(...box);
        if (lit[i]) { g.fillStyle = `rgba(${GLOW},${lit[i] / 255})`; g.fillRect(...box); }
      });
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
  }, [tile, tick]);

  const swatch = (c: string, what: string) => <span className="flex items-center gap-1.5"><span aria-hidden className="h-2 w-4" style={{ background: c }} />{what}</span>;
  return (
    <div className="grid w-full items-center gap-x-10 gap-y-7 sm:grid-cols-[minmax(0,1fr)_auto]">
      <canvas ref={canvas} role="img" aria-label={`The finished layout of ${name}: ${tile.cells.length} logic cells, lighting up as they switch`} className="aspect-square w-full max-w-[380px] justify-self-center rounded-md" />
      <div className="min-w-0">
        <p className="font-mono text-caption text-info">in</p>
        <div className="mt-1.5 flex gap-1.5">{BITS.map((b) => { const on = input >> b & 1; return (
          <button key={b} type="button" role="switch" aria-checked={!!on} aria-label={`in[${b}]`} onClick={() => setInput(input ^ 1 << b)} className={`${BIT} ${FOCUS} transition-colors ${on ? "border-info bg-info/20 text-bright" : "border-rim bg-void text-ghost hover:border-ghost"}`}>{on}</button>); })}</div>
        <p className="mt-5 font-mono text-caption text-phosphor">out</p>
        <div className="mt-1.5 flex gap-1.5">{BITS.map((b) => { const on = out >> b & 1; return (
          <span key={b} className={`${BIT} grid place-items-center rounded-full ${on ? "border-phosphor bg-phosphor/25 text-bright" : "border-rim bg-void text-ghost"}`}>{on}</span>); })}</div>
        <p data-testid="tile-out" className="mt-2 font-mono text-caption tabular-nums text-ghost">{out}</p>
        <p className="mt-4 max-w-[34ch] text-small text-pale">{tip}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className={BUTTON} onClick={() => setPlaying(!playing)}>{playing ? "Pause" : "Run"}</button>
          <button type="button" className={BUTTON} onClick={() => { setPlaying(false); s.current.lit.fill(0); tick(); }}>One clock cycle</button>
        </div>
        <p className="mt-5 flex flex-wrap gap-x-4 gap-y-1 text-caption text-ghost">{swatch(LOGIC, "logic")}{swatch(REGISTER, "registers")}{swatch(CLOCK, "clock tree")}</p>
      </div>
    </div>
  );
}
