"use client";
/**
 * components/rank/Countdown.tsx — time left, live: days, hours and minutes; minutes and seconds in the last hour. A digit
 * slides in when it changes. Not announced as it ticks (role="timer" is silent); the exact end is in the title.
 */
import { useEffect, useRef, useState } from "react";
import { EASE_OUT } from "@/lib/rank/motion";
import { timeLeft } from "@/lib/rank/standings";

function Part({ n, unit }: { n: number; unit: string }) {
  const el = useRef<HTMLSpanElement>(null), was = useRef(n);
  useEffect(() => {
    if (was.current === n) return;
    was.current = n;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.current?.animate([{ transform: "translateY(-45%)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 200, easing: EASE_OUT });
    }
  }, [n]);
  return <span className="inline-flex items-baseline"><span ref={el} className="inline-block tabular-nums text-bright">{n}</span><span className="ml-0.5 text-ghost">{unit}</span></span>;
}

export default function Countdown({ to, className = "" }: { to: string; className?: string }) {
  const [now, setNow] = useState<number | null>(null);      // the server's clock and yours differ: start in the browser
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      const n = Date.now(), left = Date.parse(to) - n;
      setNow(n);
      if (left > 0) t = setTimeout(tick, left > 3_600_000 ? 60_000 - (n % 60_000) + 20 : 1000 - (n % 1000) + 20);
    };
    tick();
    return () => clearTimeout(t);
  }, [to]);
  const l = now === null ? undefined : timeLeft(to, now);
  return (
    <span role="timer" title={`Ends ${new Date(to).toUTCString().slice(0, 22)} UTC`} className={`inline-flex items-baseline gap-2 ${className}`}>
      {l === undefined ? <span className="text-ghost">&nbsp;</span>
        : l === null ? "ending now"
        : l.d ? <><Part n={l.d} unit="d" /><Part n={l.h} unit="h" /><Part n={l.m} unit="m" /></>
        : l.h ? <><Part n={l.h} unit="h" /><Part n={l.m} unit="m" /></>
        : <><Part n={l.m} unit="m" /><Part n={l.s} unit="s" /></>}
    </span>
  );
}
