"use client";
/**
 * components/figures/RtlGantry.tsx — the Academy's RTL-to-GDS figure (lib/figures/gantry-rig.ts): a gantry plotter
 * runs the back half of the flow on a 2-bit counter, from floorplan through placement, clock tree and routing to
 * signoff. It plays on a loop; the stage buttons and arrow keys jump to a stage. Stops offscreen; reduced motion shows
 * each stage finished instead of moving.
 */
import { useEffect, useMemo, useRef } from "react";
import "@/components/iso/iso.css";
import "./figures.css";
import * as k from "@/components/iso/iso-kit";
import { DURATION, HEIGHT, LABEL, STAGES, WIDTH, layers, readoutOf, stageStart, stateAt } from "@/lib/figures/gantry-rig";

const HOLD = 2.5;   // seconds parked at the end before the run starts again
/** Where a stage is finished: the start of the next one, or the end of the run. */
const stageDone = (i: number) => (i + 1 < STAGES.length ? stageStart(STAGES[i + 1]) - 0.01 : DURATION);

export default function RtlGantry() {
  const host = useRef<HTMLDivElement>(null);
  const html = useMemo(() => {
    const st = stateAt(DURATION);
    const body = layers(st).map((l) => `<g data-layer="${l.id}">${l.svg}</g>`);
    const svg = k.figureSvg({ width: WIDTH, height: HEIGHT, label: LABEL, body });
    const btns = STAGES.map((s, i) => `<button type="button" data-input="${i}">${s}</button>`).join("");
    return k.plateHtml({
      fig: "Fig 25.1", title: "A layout, plotted", hint: "Pick a stage, or ← →", readout: readoutOf(st),
      keys: [
        { mark: "lit", label: "The cell in the head's grip: a standard cell lifted from the library tray on its way to a row slot" },
        { mark: "raised", label: "The wires: metal 1 (blue) along the rows, metal 2 (amber) across them, a via (dot) wherever they meet; the clock is green" },
      ],
      caption: "The back half of the flow on the chapter's 2-bit counter, in SkyWater 130 nm cells. Floorplan: the head rules the core and the power rails between its three rows. Placement: it sets two flip-flops, an inverter and an XOR into legal row slots, 61% of the core. Clock tree: it adds a clock buffer and draws the clock to both flip-flops. Routing: the four other nets, 34 µm of wire (49 µm with the clock). Signoff: the checks find no design-rule violations and the layout matches the netlist.",
      body: `<div class="iso-stage" tabindex="0" role="group" aria-label="Gantry plotter building a layout. Left and right arrows step between the flow's stages.">${svg}</div><div class="bf-fig-inputs">${btns}</div>`,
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

    let t = still.matches ? DURATION : 0, frame = 0, then = 0, visible = false;
    const draw = () => {
      const st = stateAt(Math.min(t, DURATION));
      for (const l of layers(st)) if (l.live) { const g = slots.get(l.id); if (g) g.innerHTML = l.svg; }
      const text = readoutOf(st);
      if (readout.textContent !== text) readout.textContent = text;
      const on = STAGES.indexOf(st.stage);
      buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(i === on)));
    };
    const tick = (now: number) => {
      const dt = then ? Math.min((now - then) / 1000, 1 / 20) : 1 / 60;
      then = now;
      t += dt;
      if (t > DURATION + HOLD) t = 0;
      draw();
      frame = visible ? requestAnimationFrame(tick) : 0;
    };
    const run = () => { if (!frame && visible && !still.matches) { then = 0; frame = requestAnimationFrame(tick); } };
    const go = (i: number) => {
      i = Math.max(0, Math.min(STAGES.length - 1, i));
      t = still.matches ? stageDone(i) : stageStart(STAGES[i]);
      draw();
      run();
    };
    const current = () => STAGES.indexOf(stateAt(Math.min(t, DURATION)).stage);
    const press = (e: MouseEvent) => go(Number((e.currentTarget as HTMLElement).dataset.input));
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); go(current() + (e.key === "ArrowRight" ? 1 : -1)); }
    };
    const io = new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" });
    io.observe(stage);
    stage.addEventListener("keydown", key);
    for (const b of buttons) b.addEventListener("click", press);
    draw();
    return () => {
      cancelAnimationFrame(frame); io.disconnect();
      stage.removeEventListener("keydown", key);
      for (const b of buttons) b.removeEventListener("click", press);
    };
  }, [html]);

  return <div ref={host} className="iso bf-figure" />;
}
