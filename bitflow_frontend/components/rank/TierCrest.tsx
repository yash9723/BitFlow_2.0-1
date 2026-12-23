"use client";
/**
 * components/rank/TierCrest.tsx — the league crest as an object you can lean: a 3D wafer of the tier's material
 * (lib/3d/crest.ts) that takes over from the flat drawing once it's ready.
 *
 * The flat crest (CrestStill) is what loads, and what stays with reduced motion, data saver, little memory, no WebGL, no graphics card, or
 * after the browser takes the context away. The 3D one exists only while it's on screen and `live`, so a page never holds
 * two. It sways until paused (a moving picture must be stoppable), and leans towards a mouse.
 * `meltTo`: change this from null to a tier and the crest melts and is re-cast in that tier's material; `onCast` is called
 * when the new metal appears (at once where there's no 3D). `atOnce` skips to the end of that. Never swap in another crest instead: building
 * one can freeze a computer without a graphics card for many seconds.
 */
import { useEffect, useRef, useState } from "react";
import CrestStill from "@/components/rank/CrestStill";
import type { Crest } from "@/lib/3d/crest";

/** Whether this device and reader get the 3D crest. */
function wants3d(): boolean {
  const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches && !n.connection?.saveData && (n.deviceMemory ?? 8) >= 4;
}

export default function TierCrest({ tier, className = "", live = true, controls = true, meltTo = null, atOnce = false, onCast }: {
  tier: number; className?: string; live?: boolean; controls?: boolean; meltTo?: number | null; atOnce?: boolean; onCast?: () => void;
}) {
  const wrap = useRef<HTMLDivElement>(null), host = useRef<HTMLDivElement>(null), crest = useRef<Crest | null>(null);
  const [ready, setReady] = useState(false);
  const [near, setNear] = useState(false);
  const [off, setOff] = useState(false);          // 3D isn't possible here
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(paused); pausedRef.current = paused;
  const melt = useRef(meltTo); melt.current = meltTo;
  const hurry = useRef(atOnce); hurry.current = atOnce;
  const cast = useRef(onCast); cast.current = onCast;

  useEffect(() => {
    if (!wants3d()) { setOff(true); return; }
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: "80px" });
    if (wrap.current) io.observe(wrap.current);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (off || !near || !live) return;
    let gone = false;
    (async () => {
      const [{ makeCrest }, { softwareGl, webglOk }] = await Promise.all([import("@/lib/3d/crest"), import("@/lib/3d/stage")]);
      await document.fonts?.ready;                // the symbol is painted with the page's font
      if (gone || !host.current) return;
      if (!webglOk() || softwareGl()) { setOff(true); return; }
      crest.current = makeCrest(host.current, tier, { onLost: () => { setOff(true); setReady(false); } });
      crest.current.sway(!pausedRef.current);
      setReady(true);
      if (melt.current !== null) crest.current.melt(melt.current, () => cast.current?.(), hurry.current);
    })().catch(() => setOff(true));
    return () => { gone = true; crest.current?.destroy(); crest.current = null; setReady(false); };
  }, [off, near, live, tier]);

  useEffect(() => {
    if (meltTo === null) return;
    if (off) cast.current?.(); else crest.current?.melt(meltTo, () => cast.current?.(), atOnce);
  }, [meltTo, off, atOnce]);

  const show3d = ready && !off;
  return (
    <div ref={wrap} className={`relative aspect-square ${className}`}
         onPointerMove={(e) => {
           if (e.pointerType !== "mouse") return;
           const r = e.currentTarget.getBoundingClientRect();
           crest.current?.tilt(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
         }}
         onPointerLeave={() => crest.current?.tilt(0, 0)}>
      <CrestStill tier={(off || atOnce) && meltTo !== null ? meltTo : tier}
                  className={`absolute inset-[9%] w-[82%] h-[82%] transition-opacity duration-200 ${show3d ? "opacity-0" : "opacity-100"}`} />
      <div ref={host} className={`absolute inset-0 transition-opacity duration-300 ${show3d ? "opacity-100" : "opacity-0"}`} />
      {controls && show3d && (
        <button type="button" onClick={() => { crest.current?.sway(paused); setPaused(!paused); }}
                aria-label={paused ? "Let the crest move" : "Keep the crest still"} title={paused ? "Play" : "Pause"}
                className="absolute bottom-0 right-0 grid h-8 w-8 place-items-center rounded-md text-dim hover:text-bright focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor">
          <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" fill="currentColor">
            {paused ? <path d="M4 2.5v11l9-5.5z" /> : <path d="M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z" />}
          </svg>
        </button>
      )}
    </div>
  );
}
