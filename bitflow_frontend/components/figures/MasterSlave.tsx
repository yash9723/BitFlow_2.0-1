"use client";
/**
 * components/figures/MasterSlave.tsx — the Academy's master-slave flip-flop figure (lib/figures/lock-rig.ts): a canal
 * lock whose river is D, whose big chamber is the master latch and whose narrow well is the slave (Q). One rocker
 * beam is the clock: low lifts the river gate, high lifts the well gate, never both. stepLock moves the water.
 * Idle tour: D changes while the clock is low (the master follows, Q holds), the clock rises (Q copies), D changes
 * while it's high (nothing passes), and round again. Stops offscreen; reduced motion settles each change at once.
 */
import { useEffect, useMemo, useRef } from "react";
import "@/components/iso/iso.css";
import "./figures.css";
import * as k from "@/components/iso/iso-kit";
import { HEIGHT, HIGH, LABEL, LOW, WIDTH, bit, layers, stepLock, type Lock } from "@/lib/figures/lock-rig";

/** The tour: [what changes, the value, seconds to wait after]. */
const TOUR: ["d" | "clk", number, number][] = [
  ["d", 1, 1.6], ["clk", 1, 2.0], ["d", 0, 2.0], ["clk", 0, 2.0], ["d", 1, 1.4], ["d", 0, 1.6], ["clk", 1, 2.0], ["clk", 0, 1.6],
];
const START: Lock = { d: 0, clk: 0, swing: -1, river: LOW, master: LOW, slave: LOW };
const fmt = (s: Lock, edges: number) => `clock ${s.clk} · D ${s.d} · master ${bit(s.master)} · Q ${bit(s.slave)} · ${edges} edges`;

export default function MasterSlave() {
  const host = useRef<HTMLDivElement>(null);
  const html = useMemo(() => {
    const body = layers({ river: LOW, master: LOW, slave: LOW, swing: -1, lever: 0 }).map((l) => `<g data-layer="${l.id}">${l.svg}</g>`);
    const svg = k.figureSvg({ width: WIDTH, height: HEIGHT, label: LABEL, body });
    const buttons = `<button type="button" data-input="clk" aria-pressed="false">Clock: low</button><button type="button" data-input="d" aria-pressed="false">D = 0</button>`;
    return k.plateHtml({
      fig: "Fig 13.1", title: "A master-slave flip-flop", hint: "Rock the beam, or press Space", readout: fmt(START, 0),
      keys: [
        { mark: "lit", label: "Water is the signal: the river is D, the big chamber the master latch, the narrow well the slave. The well's float raises the Q flag" },
        { mark: "raised", label: "The rocker beam is the clock. Low lifts the river gate, high lifts the well gate; halfway over, both are shut" },
      ],
      caption: "While the clock is low the master follows D and the slave holds; when it rises, the master shuts off from D and the slave copies it. So Q changes only at the rising edge, and there is never an open path from D to Q: change D while the clock is high and nothing reaches the well. The well is a tenth of the chamber's area, so filling it barely moves the chamber.",
      body: `<div class="iso-stage" data-toggle tabindex="0" role="group" aria-label="Master-slave flip-flop. Press Space to toggle the clock, 1 or 0 to set D.">${svg}</div><div class="bf-fig-inputs">${buttons}</div>`,
    });
  }, []);

  useEffect(() => {
    const root = host.current;
    if (!root) return;
    root.innerHTML = html;
    const stage = root.querySelector<HTMLElement>(".iso-stage")!;
    const readout = root.querySelector<HTMLElement>("[data-readout]")!;
    const slots = new Map([...root.querySelectorAll<SVGGElement>("[data-layer]")].map((g) => [g.dataset.layer!, g]));
    const clkBtn = root.querySelector<HTMLButtonElement>("[data-input=clk]")!, dBtn = root.querySelector<HTMLButtonElement>("[data-input=d]")!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");

    let s: Lock = { ...START }, lever = 0, edges = 0;
    let touring = !still.matches, tourAt = 0, wait = 1.2;
    let frame = 0, then = 0, visible = false, idle = 0;

    const draw = () => {
      for (const l of layers({ river: s.river, master: s.master, slave: s.slave, swing: s.swing, lever })) if (l.live) { const g = slots.get(l.id); if (g) g.innerHTML = l.svg; }
      const text = fmt(s, edges);
      if (readout.textContent !== text) readout.textContent = text;
      clkBtn.setAttribute("aria-pressed", String(s.clk === 1)); clkBtn.textContent = `Clock: ${s.clk ? "high" : "low"}`;
      dBtn.setAttribute("aria-pressed", String(s.d === 1)); dBtn.textContent = `D = ${s.d}`;
    };
    /** Reduced motion: let the water settle at once, in small steps so the beam passes through "both shut". */
    const settle = () => { for (let i = 0; i < 240; i++) s = stepLock(s, 1 / 30); lever = s.d; };
    const set = (what: "d" | "clk", v: number) => {
      if (what === "clk" && v && !s.clk) edges++;
      s = { ...s, [what]: v };
      if (still.matches) { settle(); draw(); }
    };
    const tick = (now: number) => {
      const dt = then ? Math.min((now - then) / 1000, 1 / 20) : 1 / 60;
      then = now;
      if (touring) {
        wait -= dt;
        if (wait <= 0) { const [what, v, w] = TOUR[tourAt % TOUR.length]; set(what, v); wait = w; tourAt++; }
      }
      s = stepLock(s, dt);
      lever += (s.d - lever) * (1 - Math.exp(-dt / 0.12));
      draw();
      frame = visible ? requestAnimationFrame(tick) : 0;
    };
    const run = () => { if (!frame && visible && !still.matches) { then = 0; frame = requestAnimationFrame(tick); } };
    const hold = () => { touring = false; clearTimeout(idle); idle = window.setTimeout(() => { touring = !still.matches; tourAt = 0; wait = 0.6; run(); }, 8000); };
    const toggle = (what: "d" | "clk") => { hold(); set(what, what === "d" ? s.d ^ 1 : s.clk ^ 1); run(); };
    const io = new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" });
    io.observe(stage);
    const click = (e: MouseEvent) => {
      const id = (e.target as Element).closest<SVGGElement>("[data-layer]")?.dataset.layer;
      if (id === "beam") toggle("clk");
      if (id === "lever") toggle("d");
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); toggle("clk"); }
      else if (e.key === "1" || e.key === "0") { e.preventDefault(); if (s.d !== Number(e.key)) toggle("d"); else hold(); }
    };
    const pressClk = () => toggle("clk"), pressD = () => toggle("d");
    stage.addEventListener("click", click);
    stage.addEventListener("keydown", key);
    clkBtn.addEventListener("click", pressClk);
    dBtn.addEventListener("click", pressD);
    if (still.matches) { s = { ...s, d: 1, river: HIGH }; settle(); }
    draw();
    return () => {
      cancelAnimationFrame(frame); clearTimeout(idle); io.disconnect();
      stage.removeEventListener("click", click); stage.removeEventListener("keydown", key);
      clkBtn.removeEventListener("click", pressClk); dBtn.removeEventListener("click", pressD);
    };
  }, [html]);

  return <div ref={host} className="iso bf-figure" />;
}
