"use client";
/**
 * components/home/Board.tsx — the picture on the Bench's little screen. The photo is the real Bench (/lab/bench) with its screen cut out
 * (public/home/board.webp, 1100 x 734), and the live picture stands behind the hole, turned to fit it.
 */
import { useEffect, useRef, useState } from "react";
import Painter from "@/components/home/Painter";

/** Puts a 320 x 240 box on the screen's four corners in the photo. */
const FIT = "matrix3d(0.9234375,0,0,0,0.16739262,0.90666969,0,0.00030248,0,0,1,0,317,72,0,1)";

export default function Board() {
  const box = useRef<HTMLDivElement>(null), [w, setW] = useState(1100);
  useEffect(() => { const el = box.current!, ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); setW(el.clientWidth); return () => ro.disconnect(); }, []);
  return (
    <div ref={box} className="relative aspect-[1100/734] w-full overflow-hidden sm:aspect-[1100/620]">
      <div className="absolute left-0 top-0 origin-top-left" style={{ width: 1100, height: 734, transform: `scale(${w / 1100})` }}>
        <div className="absolute left-0 top-0 h-[240px] w-[320px] origin-top-left" style={{ transform: FIT }}><Painter again /></div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/home/board.webp" width={1100} height={734} alt="A 3D FPGA board wired to a small screen, which shows the pattern the line draws" className="absolute inset-0 h-full w-full" />
      </div>
    </div>
  );
}
