"use client";
/** components/fab/Slice2D.tsx — the slice as a flat drawing (lib/fab/draw.ts): what's there until the solid is ready, and all there is where a browser has no WebGL 2. */
import { useEffect, useRef } from "react";
import { useCanvas } from "@/components/fab/canvas";
import type { Hit } from "@/components/fab/Chip3D";
import { STAGE, drawSlice, matterAt, viewFor, type Box, type Frame, type View } from "@/lib/fab/draw";

export default function Slice2D({ frame, wide, mid, onHit, className }: { frame: Frame; wide: number; mid: number; onHit: (h: Hit | null) => void; className?: string }) {
  const cam = useRef<View | null>(null), box = useRef<Box>({ x: 0, y: 0, w: 1, h: 1 }), raf = useRef(0);
  const [ref, paint] = useCanvas((g, b) => { const want = viewFor(frame.top, wide, b, mid); if (box.current.w / box.current.h !== b.w / b.h) cam.current = want; box.current = b; g.fillStyle = STAGE; g.fillRect(0, 0, b.w, b.h); drawSlice(g, frame, cam.current ?? (cam.current = want), b); });
  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches; let last = performance.now();
    const go = (now: number) => { const want = viewFor(frame.top, wide, box.current, mid), v = cam.current, k = calm || !v ? 1 : 1 - Math.exp(-(now - last) / 110); last = now; cam.current = v ? { mid: v.mid + (want.mid - v.mid) * k, wide: v.wide + (want.wide - v.wide) * k, low: v.low + (want.low - v.low) * k } : want; paint(); if (Math.abs(cam.current.wide - want.wide) > 0.002 || Math.abs(cam.current.low - want.low) > 0.001) raf.current = requestAnimationFrame(go); };
    raf.current = requestAnimationFrame(go); return () => cancelAnimationFrame(raf.current);
  }, [frame, wide, mid, paint]);
  const look = (e: React.PointerEvent) => { const el = ref.current, v = cam.current; if (!el || !v) return; const r = el.getBoundingClientRect(), d = el.width / r.width, s = matterAt(frame, v, box.current, (e.clientX - r.left) * d, (e.clientY - r.top) * d); onHit(s && { x: e.clientX - r.left, y: e.clientY - r.top, kind: s.m, thick: s.hi - s.lo }); };
  return <canvas ref={ref} aria-hidden onPointerMove={look} onPointerLeave={() => onHit(null)} className={className} />;
}
