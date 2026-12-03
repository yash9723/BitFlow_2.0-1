"use client";
/**
 * components/figures/RippleCounter.tsx — the Academy's ripple counter figure (lib/figures/odometer-rig.ts): a binary
 * odometer whose wheels are flip-flops. A clock turns bit 0's wheel; each wheel that rolls from 1 to 0 kicks the next,
 * so a change walks along the row (stepOdo). Each half-turn is one flip-flop's delay, slowed to HALF_S seconds.
 * Idle: it counts up from 5, so the tour passes 7 to 8 (three wrong readings) and 15 to 0 (four). Stops offscreen;
 * reduced motion settles each count at once.
 */
import { useEffect, useMemo, useRef } from "react";
import "@/components/iso/iso.css";
import "./figures.css";
import * as k from "@/components/iso/iso-kit";
import { HEIGHT, LABEL, N, WIDTH, bitsOf, clockOdo, layers, stepOdo, valueOf, type Odo } from "@/lib/figures/odometer-rig";

const HALF_S = 0.45, GAP_S = 1.4, START = 5;
const bin = (v: number) => v.toString(2).padStart(N, "0");
function fmt(o: Odo) {
  const v = valueOf(o.bits);
  if (o.turning >= 0) return `reads ${bin(v)} = ${v} · settling`;
  const wrong = o.passed.slice(0, -1);
  return `reads ${bin(v)} = ${v}${wrong.length ? ` · passed ${wrong.join(", ")}` : ""}`;
}

export default function RippleCounter() {
  const host = useRef<HTMLDivElement>(null);
  const html = useMemo(() => {
    const o: Odo = { bits: bitsOf(START), turning: -1, t: 0, passed: [] };
    const body = layers({ odo: o }).map((l) => `<g data-layer="${l.id}">${l.svg}</g>`);
    const svg = k.figureSvg({ width: WIDTH, height: HEIGHT, label: LABEL, body });
    const buttons = `<button type="button" data-input="clock">Clock</button><button type="button" data-input="seven">Back to 7</button>`;
    return k.plateHtml({
      fig: "Fig 15.1", title: "A ripple counter", hint: "Press the plunger, or Space", readout: fmt(o),
      keys: [
        { mark: "lit", label: "Each wheel is a flip-flop, read at the pointer above it: the bright half up is a 1. The most significant bit is on the left" },
        { mark: "raised", label: "The rockers between the wheels are the carries: one tips when the wheel beside it rolls from 1 to 0" },
      ],
      caption: `Only bit 0 sees the clock. Every other wheel is turned by the one before it falling from 1 to 0, so a change walks along the row, one flip-flop delay per wheel (slowed here to ${HALF_S} s). On the way the reading passes through wrong values: from 7 to 8 it reads 6, 4 and 0 first. Anything decoding the outputs could act on those, which is why most counters in chips are synchronous.`,
      body: `<div class="iso-stage" data-toggle tabindex="0" role="group" aria-label="Ripple counter. Press Space to clock it.">${svg}</div><div class="bf-fig-inputs">${buttons}</div>`,
    });
  }, []);

  useEffect(() => {
    const root = host.current;
    if (!root) return;
    root.innerHTML = html;
    const stage = root.querySelector<HTMLElement>(".iso-stage")!;
    const readout = root.querySelector<HTMLElement>("[data-readout]")!;
    const slots = new Map([...root.querySelectorAll<SVGGElement>("[data-layer]")].map((g) => [g.dataset.layer!, g]));
    const clockBtn = root.querySelector<HTMLButtonElement>("[data-input=clock]")!, sevenBtn = root.querySelector<HTMLButtonElement>("[data-input=seven]")!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");

    let o: Odo = { bits: bitsOf(START), turning: -1, t: 0, passed: [] };
    let touring = !still.matches, gap = GAP_S, queued = 0;
    let frame = 0, then = 0, visible = false, idle = 0;

    const draw = () => {
      for (const l of layers({ odo: o })) if (l.live) { const g = slots.get(l.id); if (g) g.innerHTML = l.svg; }
      const text = fmt(o);
      if (readout.textContent !== text) readout.textContent = text;
    };
    const settle = () => { while (o.turning >= 0) o = stepOdo(o, 1); };
    const tick = (now: number) => {
      const dt = then ? Math.min((now - then) / 1000, 1 / 20) : 1 / 60;
      then = now;
      if (o.turning >= 0) {
        o = stepOdo(o, dt / HALF_S);
        if (o.turning < 0) gap = GAP_S;
      } else if (queued > 0) { queued--; o = clockOdo(o); }
      else if (touring) { gap -= dt; if (gap <= 0) o = clockOdo(o); }
      draw();
      frame = visible && (touring || o.turning >= 0 || queued > 0) ? requestAnimationFrame(tick) : 0;
    };
    const run = () => { if (!frame && visible && !still.matches) { then = 0; frame = requestAnimationFrame(tick); } };
    const hold = () => { touring = false; clearTimeout(idle); idle = window.setTimeout(() => { touring = !still.matches; gap = 0.6; run(); }, 8000); };
    const clock = () => {
      hold();
      if (still.matches) { o = clockOdo(o); settle(); draw(); return; }
      if (o.turning >= 0) queued = Math.min(queued + 1, 2); else o = clockOdo(o);
      run();
    };
    const seven = () => { hold(); queued = 0; o = { bits: bitsOf(7), turning: -1, t: 0, passed: [] }; draw(); };
    const io = new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" });
    io.observe(stage);
    const click = (e: MouseEvent) => { const id = (e.target as Element).closest<SVGGElement>("[data-layer]")?.dataset.layer; if (id === "plunger") clock(); };
    const key = (e: KeyboardEvent) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); clock(); } };
    stage.addEventListener("click", click);
    stage.addEventListener("keydown", key);
    clockBtn.addEventListener("click", clock);
    sevenBtn.addEventListener("click", seven);
    draw();
    return () => {
      cancelAnimationFrame(frame); clearTimeout(idle); io.disconnect();
      stage.removeEventListener("click", click); stage.removeEventListener("keydown", key);
      clockBtn.removeEventListener("click", clock); sevenBtn.removeEventListener("click", seven);
    };
  }, [html]);

  return <div ref={host} className="iso bf-figure" />;
}
