"use client";
import { useCallback, useEffect, useRef } from "react";

export const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
export const BUTTON = `rounded-md border border-rim px-3 py-1.5 text-small text-pale transition-colors hover:border-ghost hover:text-bright disabled:opacity-40 aria-pressed:border-phosphor aria-pressed:text-bright ${FOCUS}`;
/** A flat canvas that's as sharp as the screen, and calls back whenever its size changes. */
export function useCanvas(draw: (g: CanvasRenderingContext2D, b: { x: number; y: number; w: number; h: number }) => void) {
  const ref = useRef<HTMLCanvasElement>(null), latest = useRef(draw); latest.current = draw;
  const paint = useCallback(() => { const el = ref.current; if (!el || !el.clientWidth) return; const d = Math.min(2, window.devicePixelRatio || 1), w = Math.round(el.clientWidth * d), h = Math.round(el.clientHeight * d); if (el.width !== w || el.height !== h) { el.width = w; el.height = h; } latest.current(el.getContext("2d")!, { x: 0, y: 0, w, h }); }, []);
  useEffect(() => { const ro = new ResizeObserver(paint); if (ref.current) ro.observe(ref.current); return () => ro.disconnect(); }, [paint]);
  return [ref, paint] as const;
}
