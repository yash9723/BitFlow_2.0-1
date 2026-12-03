"use client";
/**
 * components/figures/MosSluice.tsx — the Academy's MOSFET figure (lib/figures/sluice-rig.ts): a flume whose sill is the
 * channel. The gate wheel lowers the sill (V_GS), the drain wheel lowers the weir (V_DS), and the dial reads the drain
 * current from lib/analog's square law. Both wheels ease toward their settings; the surface markers move with the flow.
 * Idle: the tour sweeps V_DS through pinch-off at one gate voltage, then opens the gate further and closes it below
 * threshold. Stops offscreen; reduced motion jumps straight to each setting.
 */
import { useEffect, useMemo, useRef } from "react";
import "@/components/iso/iso.css";
import "./figures.css";
import * as k from "@/components/iso/iso-kit";
import { HEIGHT, I_FULL_UA, LABEL, VMAX, WIDTH, idOf, layers, type Pose } from "@/lib/figures/sluice-rig";

const STEP = 0.1, TAU = 0.3, LAP_S = 1.6;
const START: Pose = { vgs: 1.2, vds: 0, phase: 0 };
/** The idle tour: [V_GS, V_DS, seconds to hold]. Pinch-off is at V_DS = V_GS − 0.45 V. */
const TOUR: [number, number, number][] = [
  [1.2, 0.2, 2.4], [1.2, 0.5, 2.4], [1.2, 0.75, 2.8], [1.2, 1.2, 2.4], [1.2, 1.8, 2.8],
  [1.6, 1.8, 2.8], [1.6, 0.4, 2.4], [0.3, 0.4, 2.8], [1.2, 0, 2],
];
const REGION = { off: "off", linear: "linear", saturation: "saturated" } as const;
function fmt(p: Pose) {
  const r = idOf(p.vgs, p.vds);
  return `V_GS ${p.vgs.toFixed(2)} · V_DS ${p.vds.toFixed(2)} · ${Math.round(r.i * 1e6)} µA · ${REGION[r.region]}`;
}
const clamp = (v: number) => Math.round(Math.min(VMAX, Math.max(0, v)) * 100) / 100;

export default function MosSluice() {
  const host = useRef<HTMLDivElement>(null);
  const html = useMemo(() => {
    const body = layers(START).map((l) => `<g data-layer="${l.id}">${l.svg}</g>`);
    const svg = k.figureSvg({ width: WIDTH, height: HEIGHT, label: LABEL, body });
    const btn = (id: string, text: string) => `<button type="button" data-input="${id}">${text}</button>`;
    return k.plateHtml({
      fig: "Fig 22.1", title: "A transistor as a flume", hint: "Arrows turn the wheels", readout: fmt(START),
      keys: [
        { mark: "lit", label: "The water is the channel's charge. The gate wheel lowers the sill under it: the deeper the water at the source end, the larger V_GS − V_T" },
        { mark: "raised", label: "The weir on the right sets the drain's level, V_DS below the source. The dial reads the flow, the drain current" },
      ],
      caption: "With the drain level close to the source, the water runs over the sill like a resistor: lower the drain and more flows. Once the drain is more than V_GS − V_T below, the water thins to nothing at the sill's edge and spills over, and lowering the drain further hardly changes the flow: the transistor is saturated. The depth along the sill and the dial both come from the chapter's square law for a 0.42 × 0.15 µm NMOS.",
      body: `<div class="iso-stage" tabindex="0" role="group" aria-label="MOSFET flume. Up and down arrows change the gate voltage, left and right the drain voltage.">${svg}</div><div class="bf-fig-inputs">${btn("g-", "Gate −")}${btn("g+", "Gate +")}${btn("d-", "Drain −")}${btn("d+", "Drain +")}</div>`,
    });
  }, []);

  useEffect(() => {
    const root = host.current;
    if (!root) return;
    root.innerHTML = html;
    const stage = root.querySelector<HTMLElement>(".iso-stage")!;
    const readout = root.querySelector<HTMLElement>("[data-readout]")!;
    const slots = new Map([...root.querySelectorAll<SVGGElement>("[data-layer]")].map((g) => [g.dataset.layer!, g]));
    const buttons = [...root.querySelectorAll<HTMLButtonElement>("[data-input]")];
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");

    const pose: Pose = { ...START };
    const target = { vgs: START.vgs, vds: START.vds };
    let touring = !still.matches, stop = 0, hold = 1.2;
    let frame = 0, then = 0, visible = false, idle = 0;

    const draw = () => {
      for (const l of layers(pose)) if (l.live) { const g = slots.get(l.id); if (g) g.innerHTML = l.svg; }
      const text = fmt(pose);
      if (readout.textContent !== text) readout.textContent = text;
    };
    const tick = (now: number) => {
      const dt = then ? Math.min((now - then) / 1000, 1 / 20) : 1 / 60;
      then = now;
      if (touring) {
        hold -= dt;
        if (hold <= 0) { const [g, d, h] = TOUR[stop]; target.vgs = g; target.vds = d; hold = h; stop = (stop + 1) % TOUR.length; }
      }
      const f = 1 - Math.exp(-dt / TAU);
      pose.vgs += (target.vgs - pose.vgs) * f;
      pose.vds += (target.vds - pose.vds) * f;
      if (Math.abs(target.vgs - pose.vgs) < 0.002) pose.vgs = target.vgs;
      if (Math.abs(target.vds - pose.vds) < 0.002) pose.vds = target.vds;
      pose.phase = (pose.phase + (dt / LAP_S) * Math.min(1, (idOf(pose.vgs, pose.vds).i * 1e6) / (I_FULL_UA / 2))) % 1;
      draw();
      frame = visible ? requestAnimationFrame(tick) : 0;
    };
    const run = () => { if (!frame && visible && !still.matches) { then = 0; frame = requestAnimationFrame(tick); } };
    const set = (dg: number, dd: number) => {
      touring = false; clearTimeout(idle);
      idle = window.setTimeout(() => { touring = !still.matches; hold = 0.6; run(); }, 8000);
      target.vgs = clamp(target.vgs + dg); target.vds = clamp(target.vds + dd);
      if (still.matches) { pose.vgs = target.vgs; pose.vds = target.vds; draw(); } else run();
    };
    const press = (e: MouseEvent) => {
      const id = (e.currentTarget as HTMLElement).dataset.input;
      set(id === "g-" ? -STEP : id === "g+" ? STEP : 0, id === "d-" ? -STEP : id === "d+" ? STEP : 0);
    };
    const key = (e: KeyboardEvent) => {
      const m: Record<string, [number, number]> = { ArrowUp: [STEP, 0], ArrowDown: [-STEP, 0], ArrowRight: [0, STEP], ArrowLeft: [0, -STEP] };
      if (m[e.key]) { e.preventDefault(); set(...m[e.key]); }
    };
    const io = new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" });
    io.observe(stage);
    stage.addEventListener("keydown", key);
    for (const b of buttons) b.addEventListener("click", press);
    draw();
    return () => {
      cancelAnimationFrame(frame); clearTimeout(idle); io.disconnect();
      stage.removeEventListener("keydown", key);
      for (const b of buttons) b.removeEventListener("click", press);
    };
  }, [html]);

  return <div ref={host} className="iso bf-figure" />;
}
