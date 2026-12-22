"use client";
/**
 * components/core/Screen.tsx — the 32 x 32 LED screen of /core. Pictures arrive from the worker 20 times a second and go
 * straight to the canvas through `draw`, without rendering React; only the LEDs that changed are painted.
 */
import { forwardRef, useImperativeHandle, useRef } from "react";
import { SIDE } from "@/lib/core/machine";

export interface ScreenHandle { draw(pixels: Uint8Array, colours: string[]): void }
const LED = 20, GAP = 3, SIZE = SIDE * LED + GAP;

export default forwardRef<ScreenHandle, { label: string }>(function Screen({ label }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null), shown = useRef<{ pixels: Uint8Array; colours: string[] } | null>(null);
  useImperativeHandle(ref, () => ({
    draw(pixels, colours) {
      const g = canvas.current?.getContext("2d");
      if (!g) return;
      const old = shown.current?.colours === colours ? shown.current.pixels : null;
      if (!old) { g.fillStyle = "#050608"; g.fillRect(0, 0, SIZE, SIZE); }
      for (let i = 0; i < pixels.length; i++) {
        if (old && old[i] === pixels[i]) continue;
        g.fillStyle = pixels[i] ? colours[pixels[i]] : "#11151a";
        g.fillRect((i % SIDE) * LED + GAP, Math.floor(i / SIDE) * LED + GAP, LED - GAP, LED - GAP);
      }
      shown.current = { pixels, colours };
    },
  }), []);
  return <canvas ref={canvas} width={SIZE} height={SIZE} role="img" aria-label={label} className="block aspect-square w-full rounded-[4px] bg-[#050608]" />;
});
