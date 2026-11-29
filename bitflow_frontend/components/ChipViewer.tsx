"use client";
/**
 * components/ChipViewer.tsx — pan and zoom one layout picture KLayout drew at the end of a layout job
 * (layout/render_views.py). Drag to pan; Ctrl+scroll (or a trackpad pinch) zooms around the pointer, plain scroll
 * still scrolls the page; buttons and keys (+ − 0, arrows) when focused. The scale bar comes from the chip's size in
 * µm. No easing: zoom and pan are used constantly, so they answer at once.
 */
import { useEffect, useRef, useState } from "react";

const MAX = 8;
const NICE = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];

export default function ChipViewer({ src, alt, widthUm }: { src: string; alt: string; widthUm: number | null }) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; tx: number; ty: number } | null>(null);
  const [v, setV] = useState({ s: 1, tx: 0, ty: 0 });
  const [w, setW] = useState(0);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => setV({ s: 1, tx: 0, ty: 0 }), [src]);

  // keep the picture covering the square: no panning off into empty space
  const clamp = (s: number, tx: number, ty: number) => {
    const lo = w - w * s;
    return { s, tx: Math.min(0, Math.max(lo, tx)), ty: Math.min(0, Math.max(lo, ty)) };
  };
  const zoomAt = (factor: number, cx = w / 2, cy = w / 2) => setV((p) => {
    const s = Math.min(MAX, Math.max(1, p.s * factor));
    const k = s / p.s;
    return clamp(s, cx - (cx - p.tx) * k, cy - (cy - p.ty) * k);
  });

  // Ctrl+wheel only (React's onWheel is passive, so preventDefault needs a native listener)
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(e.deltaY < 0 ? 1.25 : 0.8, e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  });

  const umPerPx = widthUm && w ? widthUm / (w * v.s) : null;
  const bar = umPerPx ? NICE.find((n) => n / umPerPx >= 60) ?? NICE[NICE.length - 1] : null;

  return (
    <div className="space-y-1">
      <div ref={box} tabIndex={0} role="img" aria-label={`${alt}. Zoom ${v.s.toFixed(1)}×. Plus and minus zoom, arrows pan, 0 fits.`}
           style={{ touchAction: v.s > 1 ? "none" : "pan-y" }}   // at Fit a finger still scrolls the page past it
           className="relative mx-auto aspect-square w-full max-w-xl select-none overflow-hidden rounded border border-rim bg-black outline-none focus-visible:ring-1 focus-visible:ring-info cursor-grab active:cursor-grabbing"
           onPointerDown={(e) => { (e.target as Element).setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, tx: v.tx, ty: v.ty }; }}
           onPointerMove={(e) => { const d = drag.current; if (d) setV((p) => clamp(p.s, d.tx + e.clientX - d.x, d.ty + e.clientY - d.y)); }}
           onPointerUp={() => { drag.current = null; }}
           onDoubleClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); zoomAt(2, e.clientX - r.left, e.clientY - r.top); }}
           onKeyDown={(e) => {
             const step = w / 8, keys: Record<string, () => void> = {
               "+": () => zoomAt(1.5), "=": () => zoomAt(1.5), "-": () => zoomAt(1 / 1.5), "0": () => setV({ s: 1, tx: 0, ty: 0 }),
               ArrowLeft: () => setV((p) => clamp(p.s, p.tx + step, p.ty)), ArrowRight: () => setV((p) => clamp(p.s, p.tx - step, p.ty)),
               ArrowUp: () => setV((p) => clamp(p.s, p.tx, p.ty + step)), ArrowDown: () => setV((p) => clamp(p.s, p.tx, p.ty - step)),
             };
             if (keys[e.key]) { e.preventDefault(); keys[e.key](); }
           }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a private picture from our own route, zoomed by transform */}
        <img src={src} alt="" draggable={false} className="absolute left-0 top-0 w-full max-w-none origin-top-left"
             style={{ transform: `translate(${v.tx}px, ${v.ty}px) scale(${v.s})`, imageRendering: v.s > 2 ? "pixelated" : "auto" }} />
        {bar && umPerPx && (
          <div className="pointer-events-none absolute bottom-2 left-2 rounded bg-black/70 px-1.5 py-0.5 font-mono text-[10px] text-bright">
            <div className="h-1 border-x border-b border-bright" style={{ width: bar / umPerPx }} />
            {bar} µm
          </div>
        )}
      </div>
      <div className="flex items-center justify-center gap-1 font-mono text-[11px]">
        <button onClick={() => zoomAt(1 / 1.5)} disabled={v.s <= 1} aria-label="Zoom out" className="w-7 rounded border border-rim text-ghost hover:text-bright disabled:opacity-40">−</button>
        <span className="w-12 text-center text-dim">{v.s.toFixed(1)}×</span>
        <button onClick={() => zoomAt(1.5)} disabled={v.s >= MAX} aria-label="Zoom in" className="w-7 rounded border border-rim text-ghost hover:text-bright disabled:opacity-40">+</button>
        <button onClick={() => setV({ s: 1, tx: 0, ty: 0 })} disabled={v.s === 1} className="ml-1 rounded border border-rim px-2 text-ghost hover:text-bright disabled:opacity-40">Fit</button>
        <span className="ml-2 hidden text-dim sm:inline">drag to pan · Ctrl+scroll to zoom</span>
      </div>
    </div>
  );
}
