"use client";
/**
 * components/firmware/Pins.tsx — a logic analyser on the pins of /firmware's board: what each LED's pin and the serial line really did, to the tick. Over a second, a pin that switches fast
 * looks like the brightness people see; over a few milliseconds it turns out to be on or off, and nothing in between.
 */
import { useEffect, useRef, useState, type MutableRefObject, type RefObject } from "react";
import { TICKS } from "@/lib/firmware/board";
import type { State } from "@/lib/firmware/worker";

export interface PinsHandle { /** What happened since the last time: changes of the LEDs, bytes sent, and the board's clock. */ add(edges: [number, number][], bytes: [number, number][], time: number, state: State): void }
const COLOURS = ["255,92,78", "255,172,62", "64,226,126", "92,152,255"], SPANS = [["1 s", 1], ["100 ms", 0.1], ["10 ms", 0.01]] as const, ROW = 17, GAP = 4, WIRE = 26, HIGH = 8 * (ROW + GAP) + WIRE;
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export default function Pins({ handle, dots, lit }: { handle: MutableRefObject<PinsHandle | null>; dots: RefObject<HTMLDivElement>; /** The lit LEDs, in words. */ lit: string }) {
  const canvas = useRef<HTMLCanvasElement>(null), [span, setSpan] = useState(0), chosen = useRef(0), redraw = useRef(() => {}); chosen.current = span;
  useEffect(() => {
    const c = canvas.current!, g = c.getContext("2d")!; let edges: [number, number][] = [[0, 0]], bytes: [number, number][] = [], now = 0, clock = 0, running = false, before = 0, seen = true;
    const draw = () => {
      const w = c.clientWidth, dpr = Math.min(window.devicePixelRatio || 1, 2); if (!w || !seen) return; if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = HIGH * dpr; } g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, HIGH);
      const long = SPANS[chosen.current][1] * TICKS, close = chosen.current > 0; let t0 = now - long;
      // close up the picture has to stand still: it starts at the last moment an LED came on
      if (close && running) for (let i = edges.length - 1; i > 0; i--) if (edges[i][0] <= now - long * 0.94 && edges[i][1] & ~edges[i - 1][1]) { t0 = edges[i][0] - long * 0.06; break; }
      const x = (t: number) => ((t - t0) / long) * w; g.strokeStyle = "rgba(160,190,210,.09)"; g.lineWidth = 1; g.beginPath(); for (let i = 1; i < 10; i++) { const u = Math.round((i / 10) * w) + 0.5; g.moveTo(u, 0); g.lineTo(u, HIGH); } g.stroke();
      let from = 0; for (let i = edges.length - 1; i > 0; i--) if (edges[i][0] <= t0) { from = i; break; }
      for (let led = 0; led < 8; led++) {
        const y = led * (ROW + GAP) + 2, rgb = COLOURS[led % 4], b = 1 << led; g.fillStyle = `rgba(${rgb},.07)`; g.fillRect(0, y, w, ROW);
        if (!close) { const cols = Math.ceil(w), on = new Float32Array(cols + 1); for (let i = from; i < edges.length; i++) { if (!(edges[i][1] & b)) continue; const a = Math.max(0, x(edges[i][0])), z = Math.min(cols, x(i + 1 < edges.length ? edges[i + 1][0] : now)); for (let u = Math.floor(a); u < z; u++) on[u] += Math.min(z, u + 1) - Math.max(a, u); } for (let u = 0; u < cols; u++) if (on[u] > 0.01) { g.fillStyle = `rgba(${rgb},${Math.min(1, on[u]) ** 0.75})`; g.fillRect(u, y, 1.02, ROW); } continue; }
        g.beginPath(); let last = -1; for (let i = from; i < edges.length && edges[i][0] < t0 + long; i++) { const v = edges[i][1] & b ? 1 : 0; if (v === last) continue; const u = Math.max(0, x(edges[i][0])); if (last < 0) g.moveTo(u, y + (v ? 1 : ROW - 1)); else { g.lineTo(u, y + (last ? 1 : ROW - 1)); g.lineTo(u, y + (v ? 1 : ROW - 1)); } last = v; } if (last >= 0) g.lineTo(Math.min(w, x(now)), y + (last ? 1 : ROW - 1));
        g.strokeStyle = `rgb(${rgb})`; g.lineWidth = 1.4; g.lineJoin = "round"; g.stroke(); for (let i = from; i < edges.length && edges[i][0] < t0 + long; i++) if (edges[i][1] & b) { const a = Math.max(0, x(edges[i][0])), z = Math.min(w, x(i + 1 < edges.length ? edges[i + 1][0] : now)); g.fillStyle = `rgba(${rgb},.22)`; g.fillRect(a, y + 1, z - a, ROW - 2); }
      }
      const y = 8 * (ROW + GAP) + 3; g.fillStyle = "rgba(160,190,210,.07)"; g.fillRect(0, y, w, WIRE - 6); g.font = "500 11px ui-monospace, monospace"; g.textBaseline = "middle"; let free = -9; for (const [t, v] of bytes) { const u = x(t); if (u < 0 || u > w) continue; g.fillStyle = "rgba(200,214,232,.85)"; g.fillRect(u, y, 1.4, WIRE - 6); if (u >= free) { g.fillText(v > 32 && v < 127 ? String.fromCharCode(v) : v === 10 ? "\u21b5" : "\u00b7", u + 4, y + (WIRE - 6) / 2 + 0.5); free = u + 14; } }
    };
    redraw.current = draw; handle.current = { add(e, b, time, state) {
      const on = state === "running"; if (time < clock) { edges = [[0, 0]]; bytes = []; } if (e.length) edges = edges.concat(e); if (b.length) bytes = bytes.concat(b); clock = time; now = state === "ended" ? time + TICKS : time; running = on;      // a program that has ended leaves its LEDs as they are: a second later they still look the same
      const old = now - TICKS * 1.2; let k = 0; while (k + 1 < edges.length && edges[k + 1][0] < old) k++; if (k > 400) edges = edges.slice(k); if (bytes.length > 2000) bytes = bytes.slice(-1200);
      const t = performance.now(); if (!on || t - before > (calm() ? 700 : chosen.current ? 450 : 0)) { before = t; draw(); }
    } };
    const io = new IntersectionObserver(([x]) => { seen = x.isIntersecting; if (seen) draw(); }), ro = new ResizeObserver(draw); io.observe(c); ro.observe(c); return () => { handle.current = null; redraw.current = () => {}; io.disconnect(); ro.disconnect(); };
  }, [handle]);
  useEffect(() => { redraw.current(); }, [span]);
  return (
    <div className="px-4 pb-4 pt-3">
      <div className="mb-2.5 flex flex-wrap items-center gap-x-4 gap-y-2"><h2 className="text-small font-semibold text-[#e8ebf5]">What the pins do</h2>
        <div role="group" aria-label="How much time it shows" className="ml-auto flex gap-1">{SPANS.map(([name], i) => <button key={name} type="button" aria-pressed={span === i} onClick={() => setSpan(i)} className="rounded-md px-2 py-1 text-small tabular-nums text-[#aab4c6] transition-colors hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00e87a] aria-pressed:bg-white/10 aria-pressed:text-white">{name}</button>)}</div></div>
      <div className="flex gap-3">
        <div ref={dots} role="img" aria-label={lit ? `LEDs on: ${lit}` : "All LEDs off"} className="shrink-0 pt-0.5 font-mono text-[11px] leading-none text-[#aab4c6]">{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <span key={i} className="flex items-center gap-1.5" style={{ height: ROW, marginBottom: GAP }}><span data-led={i} className="h-2.5 w-2.5 rounded-full opacity-15" style={{ background: `rgb(${COLOURS[i % 4]})` }} />LED {i}</span>)}<span className="flex items-center pl-4" style={{ height: WIRE - 4 }}>serial</span></div>
        <canvas ref={canvas} aria-hidden className="min-w-0 flex-1 rounded-sm" style={{ height: HIGH }} />
      </div>
    </div>
  );
}
