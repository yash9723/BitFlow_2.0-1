"use client";
/** components/home/Painter.tsx — the picture the line's gates paint, filling its box in big square pixels. The first one is in the page itself. */
import { useEffect, useRef } from "react";
import { useLine } from "@/components/home/line";
import { FIRST_PICTURE } from "@/lib/home/first";
import { H, W } from "@/lib/home/line";
import { PIXELS } from "@/lib/home/palette";

export default function Painter({ again = false }: { /** The same picture is described somewhere else already. */ again?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null), { onPicture, watch } = useLine();
  useEffect(() => {
    const g = canvas.current!.getContext("2d")!, image = g.createImageData(W, H), pixels = new Uint32Array(image.data.buffer);
    return onPicture(({ picture }) => { for (let i = 0; i < pixels.length; i++) pixels[i] = PIXELS[picture[i] >> 4]; g.putImageData(image, 0, 0); });
  }, [onPicture]);
  useEffect(() => {
    let seen = false; const say = (on: boolean) => { if (on !== seen) { seen = on; watch(on); } };
    const io = new IntersectionObserver(([e]) => say(e.isIntersecting)); io.observe(canvas.current!); return () => { io.disconnect(); say(false); };
  }, [watch]);
  return <canvas ref={canvas} width={W} height={H} {...(again ? { "aria-hidden": true } : { role: "img", "aria-label": "A pattern of large coloured pixels, made by the line of Verilog on this page" })} style={{ backgroundImage: `url(${FIRST_PICTURE})`, backgroundSize: "cover", backgroundPosition: "center", imageRendering: "pixelated" }} className="h-full w-full object-cover" />;
}
