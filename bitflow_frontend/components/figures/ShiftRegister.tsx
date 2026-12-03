"use client";
/**
 * components/figures/ShiftRegister.tsx — the Academy's shift register figure (lib/figures/shift-rig.ts): a bead
 * escapement whose four pockets are four flip-flops. Each clock turns the crank once; every puck hops one pocket right
 * together, the hopper's puck (the serial input) drops in and the last falls into the tray. The state after each turn
 * is shiftStep (lib/academy/anim.ts). Idle: it shifts in 1011, then zeros to flush it out. Stops offscreen; reduced
 * motion applies each clock at once.
 */
import { useEffect, useMemo, useRef } from "react";
import "@/components/iso/iso.css";
import "./figures.css";
import * as k from "@/components/iso/iso-kit";
import { HEIGHT, LABEL, N, WIDTH, layers } from "@/lib/figures/shift-rig";
import { shiftStep } from "@/lib/academy/anim";

const STREAM = [1, 0, 1, 1, 0, 0, 0, 0];      // shift in 1011, then flush it out
const TURN_S = 0.9, GAP_S = 0.8;
const fmt = (input: number, bits: number[], out: number[], clocks: number) =>
  `in ${input} · holds ${bits.join("")} · out ${out.length ? out[out.length - 1] : "–"} · ${clocks} clocks`;

export default function ShiftRegister() {
  const host = useRef<HTMLDivElement>(null);
  const html = useMemo(() => {
    const zero = Array(N).fill(0);
    const body = layers({ bits: zero, input: 1, turn: 0, out: [] }).map((l) => `<g data-layer="${l.id}">${l.svg}</g>`);
    const svg = k.figureSvg({ width: WIDTH, height: HEIGHT, label: LABEL, body });
    const buttons = `<button type="button" data-input="clock">Clock</button><button type="button" data-input="bit" aria-pressed="true">Input = 1</button>`;
    return k.plateHtml({
      fig: "Fig 14.1", title: "A shift register", hint: "Turn the crank, or press Space", readout: fmt(1, zero, [], 0),
      keys: [
        { mark: "lit", label: "A bright puck is a 1, a dark one a 0. The flags behind the pockets are the four outputs, Q0 to Q3" },
        { mark: "raised", label: "The hopper on the left is the serial input; the tray on the right collects the serial output" },
      ],
      caption: "Each pocket is one flip-flop, and one turn of the crank is one clock edge. Every puck moves at once, so each flip-flop takes the bit its neighbour held just before the edge: that's why a shift register needs edge-triggered flip-flops, not latches. Four clocks bring a 4-bit word in one bit at a time (serial in, parallel out); four more push it out of the far end (serial out).",
      body: `<div class="iso-stage" data-toggle tabindex="0" role="group" aria-label="Shift register. Press Space to clock, 1 or 0 to set the input.">${svg}</div><div class="bf-fig-inputs">${buttons}</div>`,
    });
  }, []);

  useEffect(() => {
    const root = host.current;
    if (!root) return;
    root.innerHTML = html;
    const stage = root.querySelector<HTMLElement>(".iso-stage")!;
    const readout = root.querySelector<HTMLElement>("[data-readout]")!;
    const slots = new Map([...root.querySelectorAll<SVGGElement>("[data-layer]")].map((g) => [g.dataset.layer!, g]));
    const bitBtn = root.querySelector<HTMLButtonElement>("[data-input=bit]")!, clockBtn = root.querySelector<HTMLButtonElement>("[data-input=clock]")!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");

    let bits: number[] = Array(N).fill(0), out: number[] = [], input = 1, turn = 0, turning = false, clocks = 0, pending = 0;
    let touring = !still.matches, tourAt = 0, gap = GAP_S;
    let frame = 0, then = 0, visible = false, idle = 0;

    const draw = () => {
      for (const l of layers({ bits, input, turn, out })) if (l.live) { const g = slots.get(l.id); if (g) g.innerHTML = l.svg; }
      const text = fmt(input, bits, out, clocks);
      if (readout.textContent !== text) readout.textContent = text;
      bitBtn.setAttribute("aria-pressed", String(input === 1)); bitBtn.textContent = `Input = ${input}`;
    };
    const commit = () => {
      const r = shiftStep(bits, input, "right");
      bits = r.bits; out = [...out, r.out].slice(-8); clocks++; turn = 0; turning = false;
    };
    const ease = (f: number) => (f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2);
    let raw = 0;
    const tick = (now: number) => {
      const dt = then ? Math.min((now - then) / 1000, 1 / 20) : 1 / 60;
      then = now;
      if (!turning && pending > 0) { pending--; turning = true; raw = 0; }
      if (turning) {
        raw += dt / TURN_S; turn = ease(Math.min(1, raw));
        if (raw >= 1) { commit(); gap = GAP_S; }
      } else if (touring) {
        gap -= dt;
        if (gap <= 0) { input = STREAM[tourAt % STREAM.length]; tourAt++; pending++; }
      }
      draw();
      frame = visible && (turning || touring || pending > 0) ? requestAnimationFrame(tick) : 0;
    };
    const run = () => { if (!frame && visible && !still.matches) { then = 0; frame = requestAnimationFrame(tick); } };
    const hold = () => { touring = false; clearTimeout(idle); idle = window.setTimeout(() => { touring = !still.matches; tourAt = 0; gap = GAP_S; run(); }, 8000); };
    const clock = () => { hold(); if (still.matches) { commit(); draw(); } else { pending = Math.min(pending + 1, 3); run(); } };
    const setInput = (b: number) => { hold(); input = b; draw(); };
    const io = new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" });
    io.observe(stage);
    const click = (e: MouseEvent) => { const id = (e.target as Element).closest<SVGGElement>("[data-layer]")?.dataset.layer; if (id === "crank" || id === "comb") clock(); if (id === "hopper") setInput(input ^ 1); };
    const key = (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); clock(); }
      else if (e.key === "1" || e.key === "0") { e.preventDefault(); setInput(Number(e.key)); }
    };
    const pressClock = () => clock(), pressBit = () => setInput(input ^ 1);
    stage.addEventListener("click", click);
    stage.addEventListener("keydown", key);
    clockBtn.addEventListener("click", pressClock);
    bitBtn.addEventListener("click", pressBit);
    draw();
    return () => {
      cancelAnimationFrame(frame); clearTimeout(idle); io.disconnect();
      stage.removeEventListener("click", click); stage.removeEventListener("keydown", key);
      clockBtn.removeEventListener("click", pressClock); bitBtn.removeEventListener("click", pressBit);
    };
  }, [html]);

  return <div ref={host} className="iso bf-figure" />;
}
