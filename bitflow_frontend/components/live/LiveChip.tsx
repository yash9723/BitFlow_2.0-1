"use client";
/**
 * components/live/LiveChip.tsx — one live chip, drawn and running (lib/live): its cells slide to their new places when the code changes, the
 * wires grow back in, and a cell flashes when its output changes. Inputs can be set by hand; until then, wide ones change by themselves.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { Live } from "@/hooks/useLiveChip";
import { ROW_UM } from "@/lib/chip/paint";
import { widthOf } from "@/lib/chip/tile";
import { drawLive, ease, fit, type LiveView } from "@/lib/live/draw";
import { runLive, type LiveRun } from "@/lib/live/run";

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
const BUTTON = `rounded-md border border-rim px-3 py-1.5 text-small text-pale transition-colors hover:border-ghost hover:text-bright ${FOCUS}`;
const TICK_MS = 125, HOLD_TICKS = 6, WIDE = 8;
interface Held { value: number; mine: boolean }
const top = (bits: number) => 2 ** Math.min(32, bits) - 1;

export default function LiveChip({ live }: { live: Live }) {
  const { chip, old, since } = live, canvas = useRef<HTMLCanvasElement>(null), [playing, setPlaying] = useState(true), [shown, setShown] = useState<Record<string, number>>({}), [held, setHeld] = useState<Record<string, Held>>({});
  const run = useMemo(() => { try { return chip && runLive(chip); } catch { return null; } }, [chip]);
  const s = useRef({ run: null as LiveRun | null, lit: new Float32Array(0), tick: 0, held: {} as Record<string, Held>, view: null as LiveView | null, calm: false, dirty: true });
  useEffect(() => { const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches; s.current.calm = calm; if (calm) setPlaying(false); }, []);

  const show = (r: LiveRun) => { const c = s.current; r.changed((i) => { c.lit[i] = 1; }); c.dirty = true; setShown(Object.fromEntries([...r.outputs.map((p) => [p.name, r.get(p.name)]), ...r.inputs.map((p) => [p.name, c.held[p.name]?.value ?? 0])])); }, tick = useRef(() => {}); tick.current = () => {
    const c = s.current, r = c.run; if (!r) return;
    for (const p of r.inputs) { const h = c.held[p.name]; if (h && !h.mine && p.bits > 1 && c.tick % HOLD_TICKS === 0) h.value = Math.floor(Math.random() * (top(p.bits) + 1)); if (h) r.set(p.name, h.value); }
    r.step(); c.tick++; show(r);
  };
  // A new chip starts from its reset. An input that was there before keeps what it was set to.
  useEffect(() => {
    const c = s.current; c.run = run; c.lit = new Float32Array(chip?.tile.cells.length ?? 0); c.tick = 1; if (!run) return;
    const next: Record<string, Held> = {}; for (const p of run.inputs) { const h = c.held[p.name]; next[p.name] = h && h.value <= top(p.bits) ? h : { value: p.reset ? (p.reset === "high" ? 0 : 1) : p.bits === 1 ? 1 : Math.floor(Math.random() * (top(p.bits) + 1)), mine: false }; }
    c.held = next; setHeld(next); run.changed(() => {}); tick.current(); c.lit.fill(0);
  }, [run, chip]);
  useEffect(() => { if (!playing || !run) return; const go = setInterval(() => { if (!document.hidden) tick.current(); }, TICK_MS); return () => clearInterval(go); }, [playing, run]);
  const put = (port: string, value: number) => { const c = s.current; c.held[port] = { value, mine: true }; setHeld({ ...c.held }); if (c.run) { c.run.set(port, value); c.run.look(); show(c.run); } };      // the registers wait for the clock

  useEffect(() => {
    const el = canvas.current; if (!el || !chip) return;      // no chip yet, so no canvas
    const g = el.getContext("2d")!; let raf = 0, last = performance.now(), seen = true; const c = s.current; c.dirty = true;
    const size = () => { const d = Math.min(2, window.devicePixelRatio || 1); el.width = Math.round(el.clientWidth * d); el.height = Math.round(el.clientHeight * d); c.dirty = true; c.view = null; };
    const ro = new ResizeObserver(size); ro.observe(el); size(); const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; }); io.observe(el);
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame); const dt = Math.min(60, now - last); last = now; if (!seen) return;
      const age = c.calm || !since ? 1e9 : now - since, glow = c.lit.some((l) => l > 0.02); if (age > 1500 && !glow && !c.dirty) return; c.dirty = false;
      const want = fit(chip, el.width, el.height, Math.min(el.width, el.height) * 0.03), v = c.view, k = c.calm ? 1 : 1 - Math.exp(-dt / 90); c.view = v ? { scale: v.scale + (want.scale - v.scale) * k, w: v.w + (want.w - v.w) * k, h: v.h + (want.h - v.h) * k } : want;
      g.clearRect(0, 0, el.width, el.height);
      const wired = ease((age - 320) / (old ? 500 : 900));
      drawLive(g, el.width, el.height, c.view, { chip, old, moved: ease(age / 520), gone: Math.min(1, age / 260), grown: [wired, wired, wired, wired], lit: age > 500 ? c.lit : null, news: Math.max(0, 1 - age / 1200) });
      for (let i = 0; i < c.lit.length; i++) c.lit[i] *= Math.exp(-dt / 130);
    };
    raf = requestAnimationFrame(frame); return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
  }, [chip, old, since]);

  const facts = useMemo(() => {
    if (!chip) return null; let um = 0; for (let i = 0; i < chip.wires.length; i += 6) um += Math.abs(chip.wires[i + 4] - chip.wires[i + 2]) + Math.abs(chip.wires[i + 5] - chip.wires[i + 3]);
    const dx = old ? (chip.tile.w - old.tile.w) / 2 : 0, dy = old ? (chip.tile.h - old.tile.h) / 2 : 0; let still = 0; if (old) chip.from.forEach((o, i) => { if (o < 0) return; const a = old.tile.cells[o], b = chip.tile.cells[i]; if (Math.abs(a[2] + dx - b[2]) + Math.abs(a[3] + dy - b[3]) < 0.3) still++; });
    return { cells: chip.tile.cells.length, w: chip.tile.w, h: chip.tile.h, mm: um / 1000, still, area: chip.tile.cells.reduce((a, c) => a + widthOf(c[0], c[1]) * ROW_UM, 0) };
  }, [chip, old]);
  if (!chip || !facts) return <div className="grid h-full min-h-[280px] place-items-center rounded-lg border border-rim bg-pit p-6 text-center text-body text-ghost">{live.problem ? "There's no chip to show yet." : "Loading Yosys, about 6 MB. That happens once."}</div>;
  const port = (p: LiveRun["inputs"][number]) => { const h = held[p.name]; if (!h) return null; const now = h.mine ? h.value : shown[p.name] ?? h.value;
    return p.bits === 1
      ? <button key={p.name} type="button" aria-pressed={now === 1} onClick={() => put(p.name, now ? 0 : 1)} className={`rounded-md border px-3 py-1.5 font-mono text-small transition-colors ${now ? "border-phosphor text-phosphor" : "border-rim text-pale hover:border-ghost hover:text-bright"} ${FOCUS}`}>{p.name} = {now}</button>
      : <label key={p.name} className="flex items-center gap-2 font-mono text-small text-pale">{p.name}<input type="number" min={0} max={top(p.bits)} value={now} onChange={(e) => put(p.name, Math.min(top(p.bits), Math.max(0, Math.floor(Number(e.target.value) || 0))))} className={`w-[9ch] rounded-md border border-rim bg-pit px-2 py-1 text-bright ${FOCUS}`} /></label>; };
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {live.problem && <p className="text-small text-warn">Still showing {chip.name}, the last chip that worked.</p>}
      <canvas ref={canvas} role="img" aria-label={`The chip of ${chip.name}: ${facts.cells} cells, running`} className="min-h-[260px] w-full flex-1" />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        {run?.inputs.map(port)}
        <p aria-label="Outputs" className="flex flex-wrap gap-x-5 gap-y-1 font-mono text-body text-bright">{run?.outputs.slice(0, WIDE).map((p) => <span key={p.name}>{p.name} = <span className="inline-block text-right tabular-nums text-phosphor" style={{ minWidth: `${String(top(p.bits)).length}ch` }}>{shown[p.name] ?? 0}</span></span>)}</p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p className="text-small text-ghost"><span className="text-pale">{facts.cells} cells</span>, {facts.w.toFixed(0)} × {facts.h.toFixed(0)} µm, {facts.mm.toFixed(2)} mm of wire{live.ms !== null && <>, made in {(live.ms / 1000).toFixed(2)} s</>}{old && facts.still > 0 && <>. {facts.still} cells stayed put</>}.</p>
        <div className="flex gap-2">
          <button type="button" className={BUTTON} onClick={() => setPlaying(!playing)}>{playing ? "Stop" : "Run"}</button>
          <button type="button" className={BUTTON} onClick={() => { setPlaying(false); s.current.lit.fill(0); tick.current(); }}>{run?.clocked === false ? "New inputs" : "One clock tick"}</button>
        </div>
      </div>
      <p role="status" className="sr-only">{live.busy ? "" : `Chip ready: ${facts.cells} cells`}</p>
    </div>
  );
}
