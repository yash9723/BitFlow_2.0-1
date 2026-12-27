"use client";
/**
 * components/fab/Chip3D.tsx — the canvas of lib/fab/scene.ts, as a page needs it: it follows what it's told with a moving camera, sweeps from one step to the next, turns when dragged, and
 * gets better while nothing moves. It draws only when it's on the screen and only as long as there's something to gain.
 */
import { useEffect, useRef } from "react";
import { mixPose, sceneOn, type Cut, type Pose, type Scene, type Shot } from "@/lib/fab/scene";

export interface Hit { kind: string; thick: number; x: number; y: number }
interface Props {
  blocks: Float32Array; w: number; h: number; step: number; cut: Cut; clear: boolean; /** Where the camera should be, for a canvas of this shape. */ pose: (ratio: number) => Pose;
  /** How long a step takes to sweep across, in ms. */ pace?: number; /** How quickly the camera follows: 6.5 if not given. */ ease?: number; onHit?: (h: Hit | null) => void; onReady?: () => void; onFail?: () => void; className?: string; turns?: boolean;
}
const GOOD = 160, calm = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export default function Chip3D(props: Props) {
  const ref = useRef<HTMLDivElement>(null), now = useRef(props), wake = useRef<() => void>(() => {}), last = useRef<Shot | null>(null), turned = useRef({ az: 0, el: 0 }), scene = useRef<Scene | null>(null); now.current = props;
  useEffect(() => {
    // a canvas of its own each time: one whose context was given back can't be used again
    const el = document.createElement("canvas"); el.style.cssText = "display:block;width:100%;height:100%"; ref.current!.append(el); let s: Scene | null = null; try { s = sceneOn(el); } catch { s = null; } if (!s) { el.remove(); now.current.onFail?.(); return; } scene.current = s;
    let raf = 0, seen = true, pose: Pose | null = null, step = now.current.step, t0 = 0, held: Float32Array | null = null, ready = false, before = 0, lazy = 1, many = 1, cutAt = now.current.cut.at, size = "";
    const lost = (e: Event) => { e.preventDefault(); cancelAnimationFrame(raf); seen = false; now.current.onFail?.(); };
    const frame = (t: number) => {
      raf = 0; const p = now.current; if (!seen || !el.clientWidth || !s) return; const dt = Math.min(0.25, (t - before) / 1000 || 0.016), gap = t - before; before = t;
      if (held !== p.blocks) { if (!held || size !== `${p.w} ${p.h}`) pose = null; size = `${p.w} ${p.h}`; held = p.blocks; s.load(p.blocks, p.w, p.h); step = p.step; cutAt = p.cut.at; }
      const ratio = el.clientWidth / el.clientHeight, still = calm(); let to = p.pose(ratio); to = { ...to, az: clamp(to.az + turned.current.az, -80, 80), el: clamp(to.el + turned.current.el, 0, 72) };
      if (p.step !== step) { t0 = p.step === step + 1 && !still ? t : 0; step = p.step; }
      const k = t0 ? clamp((t - t0) / (p.pace ?? 700), 0, 1) : 1; if (k >= 1) t0 = 0;
      const next: Pose = pose && !still ? mixPose(pose, to, 1 - Math.exp(-dt * (p.ease ?? 6.5))) : to, near = Math.abs(next.az - to.az) + Math.abs(next.el - to.el) < 0.05 && Math.abs(next.wide / to.wide - 1) < 0.001 && Math.hypot(next.at[0] - to.at[0], next.at[1] - to.at[1], next.at[2] - to.at[2]) < 0.002 * to.wide;
      pose = near ? to : next; const cutting = Math.abs(cutAt - p.cut.at) > 1e-6; cutAt = p.cut.at; const moving = !near || k < 1 || cutting, len = p.cut.axis === "h" ? p.w : p.h, e = k * k * (3 - 2 * k);
      // a graphics card that can't keep up draws the moving pictures smaller, and the still one in full
      if (moving && gap < 400) lazy = gap > 45 ? Math.min(2.2, lazy * 1.12) : gap < 24 ? Math.max(1, lazy * 0.97) : lazy; if (moving) many = gap > 21 ? Math.max(1, many - 0.5) : lazy === 1 ? Math.min(4, many + 0.12) : many;      // and one with time to spare gives them more light
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75), most = s.slow ? 0.28e6 : 2.2e6, area = el.clientWidth * el.clientHeight * dpr * dpr, small = Math.min(1, Math.sqrt(most / area)) * dpr / (moving && !s.slow ? lazy : 1); s.size(Math.round(el.clientWidth * small), Math.round(el.clientHeight * small));
      const shot: Shot = { step: p.step, sweep: k < 1 ? e * len : undefined, cut: p.cut, pose, clear: p.clear }; last.current = shot;
      const n = s.draw(shot, !moving, s.slow ? 1 : moving ? Math.floor(many) : gap < 40 ? 4 : 2); if (!ready) { ready = true; p.onReady?.(); }
      if (moving || n < (s.slow ? 5 : GOOD)) raf = requestAnimationFrame(frame); else delete el.dataset.settling;
    };
    wake.current = () => { if (!raf && seen) { before = performance.now(); el.dataset.settling = ""; raf = requestAnimationFrame(frame); } };
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) wake.current(); else delete el.dataset.settling; }, { rootMargin: "80px" }), ro = new ResizeObserver(() => wake.current()); io.observe(el); ro.observe(el); el.addEventListener("webglcontextlost", lost); wake.current();
    return () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); el.removeEventListener("webglcontextlost", lost); wake.current = () => {}; s?.free(); el.remove(); scene.current = null; };
  }, []);
  useEffect(() => { wake.current(); });

  const grab = useRef<{ x: number; y: number } | null>(null), turns = props.turns !== false;
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = now.current; if (grab.current) { turned.current.az = clamp(turned.current.az - (e.clientX - grab.current.x) * 0.28, -70, 70); turned.current.el = clamp(turned.current.el + (e.clientY - grab.current.y) * 0.2, -40, 45); grab.current = { x: e.clientX, y: e.clientY }; p.onHit?.(null); wake.current(); return; }
    if (e.pointerType !== "mouse" || !p.onHit || !scene.current || !last.current) return; const r = e.currentTarget.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, h = scene.current.pick(last.current, x / r.width, y / r.height); p.onHit(h ? { ...h, x, y } : null);
  };
  return <div ref={ref} aria-hidden className={props.className} style={{ touchAction: "pan-y", cursor: turns ? "grab" : undefined }} onPointerDown={(e) => { if (!turns || e.button) return; e.currentTarget.setPointerCapture(e.pointerId); grab.current = { x: e.clientX, y: e.clientY }; }} onPointerMove={move} onPointerUp={() => { grab.current = null; }} onPointerCancel={() => { grab.current = null; }} onPointerLeave={() => now.current.onHit?.(null)} onDoubleClick={() => { turned.current = { az: 0, el: 0 }; wake.current(); }} />;
}
