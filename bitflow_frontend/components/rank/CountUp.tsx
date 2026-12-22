"use client";
/**
 * components/rank/CountUp.tsx — a number that counts from what you last saw to what it is now, over half a second (or `ms`).
 * Writes straight to the text (no re-render per frame); a screen reader only ever gets the real number. Without `from`,
 * with reduced motion, or before `go`, it simply shows `to` (or waits at `from`).
 */
import { useEffect, useLayoutEffect, useRef } from "react";

const fmt = (n: number) => n.toLocaleString("en-US");
const MS = 520;
const easeOut = (x: number) => 1 - (1 - x) ** 4;
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;   // before paint, so `to` never flashes

export default function CountUp({ to, from, go = true, delay = 0, ms = MS, format = fmt, ease = easeOut }: {
  to: number; from?: number; go?: boolean; delay?: number; ms?: number; format?: (n: number) => string; ease?: (x: number) => number;
}) {
  const el = useRef<HTMLSpanElement>(null);
  useIsoLayoutEffect(() => {
    const node = el.current;
    if (!node) return;
    if (from === undefined || from === to || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { node.textContent = format(to); return; }
    node.textContent = format(from);
    if (!go) return;
    let raf = 0;
    const t0 = performance.now() + delay;
    const step = (t: number) => {
      const x = Math.max(0, Math.min(1, (t - t0) / ms));
      node.textContent = format(x < 1 ? Math.round(from + (to - from) * ease(x)) : to);
      if (x < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); node.textContent = format(to); };
  }, [to, from, go, delay, ms, format, ease]);
  return (
    <span className="tabular-nums">
      <span ref={el} aria-hidden="true" suppressHydrationWarning>{format(to)}</span>
      <span className="sr-only">{format(to)}</span>
    </span>
  );
}
