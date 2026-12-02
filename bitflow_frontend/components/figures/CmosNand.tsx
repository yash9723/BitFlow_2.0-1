"use client";
/**
 * components/figures/CmosNand.tsx — the Academy's CMOS NAND figure (lib/figures/nand-rig.ts): the inverter's valve
 * stack with two PMOS valves in parallel and two NMOS valves in series, worked by two levers on one shaft. Inputs are
 * logic levels, so each lever is a toggle: click it (or any part it drives), press A or B, or use the buttons under the
 * drawing. Each lever eases to its new position while the transistors are stepped in slowed time
 * (lib/figures/cmos.ts), and only the moving parts are redrawn. Idle: it walks the truth table. Stops offscreen; with
 * reduced motion it jumps straight to the settled state.
 */
import { useEffect, useMemo, useRef } from "react";
import "@/components/iso/iso.css";
import "./figures.css";
import * as k from "@/components/iso/iso-kit";
import { HEIGHT, LABEL, WIDTH, layers } from "@/lib/figures/nand-rig";
import { SLOW_PS, TECH, settleNand, stepNand, type NandState } from "@/lib/figures/cmos";

const TOUR: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]];   // the truth table, one row at a time
const HOLD_S = 2.6;
const fmt = (s: NandState, a: number, b: number) =>
  `A ${a.toFixed(2)} V · B ${b.toFixed(2)} V · out ${s.vout.toFixed(2)} V · ${(s.idd * 1e3).toFixed(2)} mA from VDD`;

export default function CmosNand() {
  const host = useRef<HTMLDivElement>(null);
  const start = useMemo(() => ({ s: settleNand(0, 0) }), []);
  const html = useMemo(() => {
    const body = layers({ a: 0, b: 0, vout: start.s.vout, idd: start.s.idd }).map((l) => `<g data-layer="${l.id}">${l.svg}</g>`);
    const svg = k.figureSvg({ width: WIDTH, height: HEIGHT, label: LABEL, body });
    const buttons = (["a", "b"] as const).map((i) => `<button type="button" data-input="${i}" aria-pressed="false">Input ${i.toUpperCase()} = 0</button>`).join("");
    return k.plateHtml({
      fig: "Fig 9.1", title: "CMOS NAND", hint: "Click a lever, or press A or B", readout: fmt(start.s, 0, 0),
      keys: [
        { mark: "lit", label: "The output: the chamber's level is the output voltage. A lever's grip lights while its input is high" },
        { mark: "raised", label: "Upper valves: the two PMOS, side by side. Lower valves: the two NMOS, one above the other" },
      ],
      caption: `Lever A sits behind lever B on one shaft. Each shuts its upper valve and opens its lower one as it rises. Either upper valve alone fills the chamber, but it drains only through both lower valves at once, so the output is low only when A and B are both high: NAND. Square-law transistors at 1.8 V driving 20 fF; the lower pair is twice as wide so the two in series drain as fast as one upper valve fills. Slowed so one second shows ${SLOW_PS} ps.`,
      body: `<div class="iso-stage" data-toggle tabindex="0" role="group" aria-label="NAND gate. Press A or B to flip an input.">${svg}</div><div class="bf-fig-inputs">${buttons}</div>`,
    });
  }, [start]);

  useEffect(() => {
    const root = host.current;
    if (!root) return;
    root.innerHTML = html;            // the effect owns this markup, so the nodes it binds to are the ones on screen
    const stage = root.querySelector<HTMLElement>(".iso-stage")!;
    const readout = root.querySelector<HTMLElement>("[data-readout]")!;
    const slots = new Map([...root.querySelectorAll<SVGGElement>("[data-layer]")].map((g) => [g.dataset.layer!, g]));
    const buttons = [...root.querySelectorAll<HTMLButtonElement>("[data-input]")];
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let a = 0, b = 0, ta = 0, tb = 0, s = start.s, touring = !still.matches, clock = 0;
    let frame = 0, last = 0, visible = false, idle = 0;

    const draw = () => {
      for (const l of layers({ a, b, vout: s.vout, idd: s.idd })) if (l.live) { const g = slots.get(l.id); if (g) g.innerHTML = l.svg; }
      const text = fmt(s, a, b);
      if (readout.textContent !== text) readout.textContent = text;
      for (const btn of buttons) {
        const on = (btn.dataset.input === "a" ? ta : tb) > 0;
        btn.setAttribute("aria-pressed", String(on));
        btn.textContent = `Input ${btn.dataset.input!.toUpperCase()} = ${on ? 1 : 0}`;
      }
    };
    const ease = (v: number, target: number, dt: number) => {
      const n = v + (target - v) * (1 - Math.exp(-dt / 0.35));
      return Math.abs(target - n) < 1e-3 ? target : n;
    };
    const tick = (now: number) => {
      const dt = last ? Math.min((now - last) / 1000, 1 / 20) : 1 / 60;
      last = now;
      if (touring) { clock += dt; const [ia, ib] = TOUR[Math.floor(clock / HOLD_S) % TOUR.length]; ta = ia * TECH.vdd; tb = ib * TECH.vdd; }
      if (still.matches) { a = ta; b = tb; s = settleNand(a, b); }
      else { a = ease(a, ta, dt); b = ease(b, tb, dt); s = stepNand(s, a, b, dt * SLOW_PS); }
      draw();
      const settled = !touring && a === ta && b === tb && Math.abs(stepNand(s, a, b, 2).vout - s.vout) < 1e-4;
      frame = visible && !settled ? requestAnimationFrame(tick) : 0;
    };
    const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
    const flip = (input: string) => {
      if (input !== "a" && input !== "b") return;
      touring = false;
      if (input === "a") ta = ta > 0 ? 0 : TECH.vdd; else tb = tb > 0 ? 0 : TECH.vdd;
      clearTimeout(idle); idle = window.setTimeout(() => { touring = !still.matches; clock = 0; run(); }, 6000);
      draw(); run();
    };
    const io = new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" });
    io.observe(stage);
    // a lever, or any gate or link it drives: lever-a, gate-na, link-pb, …
    const click = (e: MouseEvent) => { const id = (e.target as Element).closest<SVGGElement>("[data-layer]")?.dataset.layer; const m = id?.match(/^(?:lever|gate|link|quad)-[np]?([ab])$/); if (m) flip(m[1]); };
    const key = (e: KeyboardEvent) => { const i = e.key.toLowerCase(); if (i === "a" || i === "b") { e.preventDefault(); flip(i); } };
    const press = (e: MouseEvent) => flip((e.currentTarget as HTMLElement).dataset.input!);
    stage.addEventListener("click", click);
    stage.addEventListener("keydown", key);
    for (const btn of buttons) btn.addEventListener("click", press);
    return () => {
      cancelAnimationFrame(frame); clearTimeout(idle); io.disconnect();
      stage.removeEventListener("click", click); stage.removeEventListener("keydown", key);
      for (const btn of buttons) btn.removeEventListener("click", press);
    };
  }, [start, html]);

  return <div ref={host} className="iso bf-figure" />;
}
