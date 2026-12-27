"use client";
/** components/fab/WaferDisc.tsx — one wafer on a canvas (lib/fab/disc.ts). The lamp follows the pointer, and new results come in the way a tester finds them. Still otherwise. */
import { useEffect, useRef } from "react";
import { discPress, type Die } from "@/lib/fab/disc";

const REST: [number, number] = [-0.95, 0.95];
/** The lamp every small wafer of a page shares, so that they shimmer together. */
export const lamps = { at: REST as [number, number], all: new Set<() => void>() };
export default function WaferDisc({ dies, side, pick = null, small = false, probe = false, blank = false, onFail, className }: { dies: readonly Die[]; side: number; pick?: number | null; small?: boolean; /** Bring new results in one after another. */ probe?: boolean; /** Nothing is known yet. */ blank?: boolean; onFail?: () => void; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null), live = useRef({ dies, side, pick, blank }), lamp = useRef<[number, number]>([...REST]), goal = useRef<[number, number]>([...REST]), t0 = useRef(0), raf = useRef(0), wake = useRef(() => {}); live.current = { dies, side, pick, blank };
  useEffect(() => {
    const el = ref.current!, press = discPress(); if (!press) { onFail?.(); return; } const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches; let seen = true, last = 0;
    const frame = (t: number) => {
      raf.current = 0; if (!seen || !el.clientWidth) return; const d = Math.min(small ? 1.75 : 2, window.devicePixelRatio || 1), w = Math.round(el.clientWidth * d), h = Math.round(el.clientHeight * d); if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
      const want = small ? lamps.at : goal.current, k = calm ? 1 : 1 - Math.exp(-Math.min(0.2, (t - last) / 1000 || 0.016) * 7); last = t; lamp.current = [lamp.current[0] + (want[0] - lamp.current[0]) * k, lamp.current[1] + (want[1] - lamp.current[1]) * k]; const tested = t0.current && !calm ? Math.min(1, (t - t0.current) / 1500) : 1;
      const none = live.current.blank; discPress()?.draw(el, live.current.dies, live.current.side, { lamp: lamp.current, tested: none ? 0 : tested, pick: live.current.pick, small }); if (tested < 1 || Math.hypot(want[0] - lamp.current[0], want[1] - lamp.current[1]) > 0.004) raf.current = requestAnimationFrame(frame); else t0.current = 0;
    };
    const go = () => { if (!raf.current && seen) raf.current = requestAnimationFrame(frame); }; wake.current = go; const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; go(); }, { rootMargin: "120px" }), ro = new ResizeObserver(go); io.observe(el); ro.observe(el); if (small) lamps.all.add(go); go();
    return () => { cancelAnimationFrame(raf.current); raf.current = 0; io.disconnect(); ro.disconnect(); lamps.all.delete(go); };
  }, [small]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (probe && dies.length) t0.current = performance.now(); wake.current(); }, [dies, probe, blank]); useEffect(() => { wake.current(); }, [pick, side]);
  const shine = (e: React.PointerEvent) => { if (small || e.pointerType === "touch") return; const r = e.currentTarget.getBoundingClientRect(); goal.current = [((e.clientX - r.left) / r.width - 0.5) * 2.6, (0.5 - (e.clientY - r.top) / r.height) * 2.6]; wake.current(); };
  return <canvas ref={ref} aria-hidden onPointerMove={shine} onPointerLeave={() => { goal.current = [...REST]; wake.current(); }} className={className} />;
}
