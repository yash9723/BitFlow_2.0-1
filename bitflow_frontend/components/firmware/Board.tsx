"use client";
/**
 * components/firmware/Board.tsx — the ULX3S of /firmware as a photograph that lights up (tools/board): the board with its LEDs off, and over it what each LED adds, as strong as the program
 * makes it. Its six buttons can be pressed in the picture; for the keyboard and for thumbs there are bigger ones below it (FirmwareLab.tsx).
 */
import Image from "next/image";
import { useEffect, useRef, type MutableRefObject } from "react";
import photo from "@/lib/firmware/photo.json";

export interface BoardHandle { /** How bright each LED is, 0 to 1. */ light(levels: number[]): void }
const [X, Y, W, H] = photo.glow, pc = (v: number) => `${(v * 100).toFixed(3)}%`, CAP = photo.cap / photo.w;

export default function Board({ handle, held, press }: { handle: MutableRefObject<BoardHandle | null>; held: number; press: (i: number, down: boolean) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = canvas.current!.getContext("2d"), sheet = new window.Image(); let ready = false, now: number[] = [], drawn = "";
    const draw = () => { if (!ready || !g) return; const key = now.map((v) => Math.round(v * 200)).join(); if (key === drawn) return; drawn = key; g.globalCompositeOperation = "copy"; g.globalAlpha = 0; g.fillRect(0, 0, 1, 1); g.globalCompositeOperation = "lighter"; now.forEach((v, i) => { if (v > 0.004) { g.globalAlpha = Math.min(1, v); g.drawImage(sheet, (i % 2) * W, (i >> 1) * H, W, H, 0, 0, W, H); } }); };
    sheet.onload = () => { ready = true; draw(); }; sheet.src = "/firmware/glow.webp"; handle.current = { light: (l) => { now = l; draw(); } }; return () => { sheet.onload = null; handle.current = null; };
  }, [handle]);
  return (
    <div className="relative isolate w-full select-none overflow-hidden" style={{ aspectRatio: `${photo.w} / ${photo.h}` }}>
      <Image src="/firmware/board.webp" alt="" fill priority unoptimized draggable={false} className="object-cover" />
      <canvas ref={canvas} width={W} height={H} aria-hidden className="pointer-events-none absolute mix-blend-screen supports-[mix-blend-mode:plus-lighter]:mix-blend-plus-lighter" style={{ left: pc(X / photo.w), top: pc(Y / photo.h), width: pc(W / photo.w), height: pc(H / photo.h) }} />
      {photo.buttons.map(([x, y], i) => { const down = !!(held & (1 << i)); return <button key={i} type="button" tabIndex={-1} aria-hidden onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); press(i, true); }} onPointerUp={() => press(i, false)} onPointerCancel={() => press(i, false)} className="absolute aspect-square -translate-x-1/2 -translate-y-1/2 cursor-pointer touch-none rounded-full after:absolute after:inset-[12%] after:rounded-full after:ring-1 after:ring-white/0 after:transition-shadow hover:after:ring-white/50" style={{ left: pc(x), top: pc(y), width: pc(CAP), backgroundImage: down ? "url(/firmware/pressed.webp)" : undefined, backgroundSize: "600% 100%", backgroundPosition: `${i * 20}% 0` }} />; })}
      <span aria-hidden className="absolute h-0 w-0 overflow-hidden bg-[url(/firmware/pressed.webp)]" />
    </div>
  );
}
