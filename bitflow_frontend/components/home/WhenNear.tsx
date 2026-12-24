"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";

/** Keeps its place, and mounts what's in it a little before it's seen. */
export default function WhenNear({ className, children }: { className: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), [near, setNear] = useState(false);
  useEffect(() => { const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: "300px" }); if (box.current) io.observe(box.current); return () => io.disconnect(); }, []);
  return <div ref={box} className={className}>{near && children}</div>;
}
