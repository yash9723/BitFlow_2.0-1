"use client";
/**
 * components/core/CorePreview.tsx — Snake playing itself on the software CPU of /core, for the landing page. The worker
 * starts when the screen scrolls into view and stops when it leaves; with reduced motion it waits for the button.
 */
import { useEffect, useRef, useState } from "react";
import Screen, { type ScreenHandle } from "@/components/core/Screen";
import { PROGRAMS } from "@/lib/core/programs";
import type { FromWorker } from "@/lib/core/worker";

export default function CorePreview() {
  const box = useRef<HTMLDivElement>(null), screen = useRef<ScreenHandle>(null);
  const [near, setNear] = useState(false), [on, setOn] = useState(true);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setOn(false);
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting));
    if (box.current) io.observe(box.current);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!near || !on) return;
    const w = new Worker(new URL("../../lib/core/worker.ts", import.meta.url), { type: "module" });
    w.onmessage = ({ data: m }: MessageEvent<FromWorker>) => { if (m.t === "frame") screen.current?.draw(m.screen, PROGRAMS[0].colours); };
    return () => w.terminate();
  }, [near, on]);
  return (
    <div ref={box} data-theme="dark" className="rounded-xl bg-[#14171c] p-3 shadow-[0_18px_40px_-20px_rgba(0,0,0,.8)]">
      <Screen ref={screen} label="Snake, playing itself on a 32 by 32 pixel screen" />
      <button type="button" onClick={() => setOn(!on)} className="mt-2 rounded px-2 py-1 text-[13px] text-[#a3a9b8] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor">{on ? "Pause" : "Play"}</button>
    </div>
  );
}
