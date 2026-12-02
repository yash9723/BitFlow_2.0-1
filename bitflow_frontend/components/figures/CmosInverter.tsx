"use client";
/**
 * components/figures/CmosInverter.tsx — the Academy's CMOS inverter figure (lib/figures/inverter-rig.ts): a valve stack
 * whose lever is the input voltage. The card and the static parts are rendered once as the kit's markup; each frame
 * the lever eases toward its target, the transistors are stepped in slowed time (lib/figures/cmos.ts), and only the
 * moving parts are redrawn. Idle: the lever tours 0 → 1.8 V and back. Drag up or down (or use the arrow keys) to set
 * the input. Stops offscreen; with reduced motion it jumps straight to the settled state.
 */
import { useEffect, useMemo, useRef } from "react";
import "@/components/iso/iso.css";
import "./figures.css";
import * as k from "@/components/iso/iso-kit";
import { HEIGHT, LABEL, WIDTH, layers } from "@/lib/figures/inverter-rig";
import { SLOW_PS, TECH, settleInverter, stepInverter, type InvState } from "@/lib/figures/cmos";

const TOUR = [0.2, 0.2, 1.6, 1.6, 0.9, 0.9];         // lever stops, held in turn
const HOLD_S = 2.6;
const fmt = (s: InvState, vin: number) => `in ${vin.toFixed(2)} V · out ${s.vout.toFixed(2)} V · ${(s.idd * 1e3).toFixed(2)} mA from VDD`;

export default function CmosInverter() {
  const host = useRef<HTMLDivElement>(null);
  const start = useMemo(() => ({ vin: TOUR[0], s: settleInverter(TOUR[0]) }), []);
  const html = useMemo(() => {
    const body = layers({ vin: start.vin, vout: start.s.vout, idd: start.s.idd }).map((l) => `<g data-layer="${l.id}">${l.svg}</g>`);
    const svg = k.figureSvg({ width: WIDTH, height: HEIGHT, label: LABEL, body });
    return k.plateHtml({
      fig: "Fig 5.1", title: "CMOS inverter", hint: "Drag up or down", readout: fmt(start.s, start.vin),
      keys: [
        { mark: "lit", label: "The output: the chamber's level is the output voltage, and the lever grip is the input" },
        { mark: "raised", label: "Upper valve: the PMOS, from the supply. Lower valve: the NMOS, to ground" },
      ],
      caption: `Lever up (input high) pulls the lower valve open and pushes the upper one shut, so the output drains to ground; lever down does the opposite and the output fills from the supply. Half way, both are partly open and current runs straight through: the flow meter under the tank. Each transistor is a square-law model at 1.8 V driving 20 fF, slowed so one second shows ${SLOW_PS} ps.`,
      body: `<div class="iso-stage" tabindex="0" role="slider" aria-label="Input voltage. Arrow keys change it." aria-valuemin="0" aria-valuemax="1.8" aria-valuenow="${start.vin}">${svg}</div>`,
    });
  }, [start]);

  useEffect(() => {
    const root = host.current;
    if (!root) return;
    root.innerHTML = html;            // the effect owns this markup, so the nodes it binds to are the ones on screen
    const stage = root.querySelector<HTMLElement>(".iso-stage")!;
    const readout = root.querySelector<HTMLElement>("[data-readout]")!;
    const slots = new Map([...root.querySelectorAll<SVGGElement>("[data-layer]")].map((g) => [g.dataset.layer!, g]));
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let vin = start.vin, target = start.vin, s = start.s, touring = !still.matches, clock = 0;
    let frame = 0, last = 0, visible = false, idle = 0, drag: { y: number; v: number } | null = null;

    const draw = () => {
      for (const l of layers({ vin, vout: s.vout, idd: s.idd })) if (l.live) { const g = slots.get(l.id); if (g) g.innerHTML = l.svg; }
      const text = fmt(s, vin);
      if (readout.textContent !== text) readout.textContent = text;
      stage.setAttribute("aria-valuenow", vin.toFixed(2));
      stage.setAttribute("aria-valuetext", text);
    };
    const tick = (now: number) => {
      const dt = last ? Math.min((now - last) / 1000, 1 / 20) : 1 / 60;
      last = now;
      if (touring) { clock += dt; target = TOUR[Math.floor(clock / HOLD_S) % TOUR.length]; }
      if (still.matches) { vin = target; s = settleInverter(vin); }
      else { vin += (target - vin) * (1 - Math.exp(-dt / 0.35)); if (Math.abs(target - vin) < 1e-3) vin = target; s = stepInverter(s, vin, dt * SLOW_PS); }
      draw();
      const settled = !touring && vin === target && Math.abs(stepInverter(s, vin, 2).vout - s.vout) < 1e-4;
      frame = visible && !settled ? requestAnimationFrame(tick) : 0;
    };
    const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
    const steer = (v: number) => {
      touring = false; target = Math.min(TECH.vdd, Math.max(0, v));
      clearTimeout(idle); idle = window.setTimeout(() => { touring = !still.matches; clock = 0; run(); }, 6000);
      run();
    };
    const io = new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" });
    io.observe(stage);
    const down = (e: PointerEvent) => { drag = { y: e.clientY, v: target }; stage.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => { if (drag) steer(drag.v + ((drag.y - e.clientY) / 160) * TECH.vdd); };
    const up = () => { drag = null; };
    const key = (e: KeyboardEvent) => {
      const step = ({ ArrowUp: 0.1, ArrowRight: 0.1, ArrowDown: -0.1, ArrowLeft: -0.1 } as Record<string, number>)[e.key];
      if (step !== undefined) { e.preventDefault(); steer(target + step); }
      else if (e.key === "Home") { e.preventDefault(); steer(0); }
      else if (e.key === "End") { e.preventDefault(); steer(TECH.vdd); }
    };
    stage.addEventListener("pointerdown", down);
    stage.addEventListener("pointermove", move);
    stage.addEventListener("pointerup", up);
    stage.addEventListener("pointercancel", up);
    stage.addEventListener("keydown", key);
    return () => {
      cancelAnimationFrame(frame); clearTimeout(idle); io.disconnect();
      stage.removeEventListener("pointerdown", down); stage.removeEventListener("pointermove", move);
      stage.removeEventListener("pointerup", up); stage.removeEventListener("pointercancel", up); stage.removeEventListener("keydown", key);
    };
  }, [start, html]);

  return <div ref={host} className="iso bf-figure" />;
}
