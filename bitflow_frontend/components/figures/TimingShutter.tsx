"use client";
/**
 * components/figures/TimingShutter.tsx — the Academy's setup/hold figure (lib/figures/shutter-rig.ts): a photo-finish
 * rail. The cursor runs along the time rail, D's tab pops up as it passes the carriage, the shutter drops at the clock
 * edge, and the Q flag shows what was captured. Earlier/Later (or ← →) move when D changes; idle, the tour tries a
 * change before, inside and after the window. Stops offscreen; reduced motion shows each result settled.
 */
import { useEffect, useMemo, useRef } from "react";
import "@/components/iso/iso.css";
import "./figures.css";
import * as k from "@/components/iso/iso-kit";
import { CLK_Q, HEIGHT, LABEL, SETTLE, SPAN, WIDTH, dAt, layers, qTarget, readoutOf, resultOf, type Pose } from "@/lib/figures/shutter-rig";

const TOUR = [-3, -1, 0.5, 2.5], RATE = 2, HOLD_S = 1.6, START = -SPAN - 0.5, END = SPAN + 0.5, MIN = -4.5, MAX = 4.5;
const settled = (edge: number): Pose => ({ edge, tau: END, d: 1, shut: 1, q: qTarget(edge, END), shake: 0 });

export default function TimingShutter() {
  const host = useRef<HTMLDivElement>(null);
  const html = useMemo(() => {
    const p = settled(TOUR[0]);
    const body = layers(p).map((l) => `<g data-layer="${l.id}">${l.svg}</g>`);
    const svg = k.figureSvg({ width: WIDTH, height: HEIGHT, label: LABEL, body });
    const btn = (id: string, text: string) => `<button type="button" data-input="${id}">${text}</button>`;
    return k.plateHtml({
      fig: "Fig 17.1", title: "A photo finish", hint: "Move D: buttons or ← →", readout: readoutOf(p.edge),
      keys: [
        { mark: "lit", label: "The Q flag: what the flip-flop captured. Up is the new value, down the old one; halfway and trembling is metastable" },
        { mark: "red", label: "The window: setup (1.5 ns) before the edge and hold (1 ns) after it. D must not change inside it" },
      ],
      caption: "The rail is time, with the clock edge at zero (green). The trolley's cursor (amber) runs along it; D's carriage (blue) marks when D changes from 0 to 1, and its tab pops up as the cursor passes. At zero the shutter drops: the edge. Change D before the window and Q rises 0.8 ns after the edge. Change it after the window and Q keeps the old 0 until the next edge. Change it inside and the flip-flop can hang halfway before falling either way: metastability. How long it hangs here is illustrative.",
      body: `<div class="iso-stage" tabindex="0" role="group" aria-label="Setup and hold rail. Left and right arrows move when D changes.">${svg}</div><div class="bf-fig-inputs">${btn("earlier", "Earlier")}${btn("later", "Later")}</div>`,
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

    const pose: Pose = still.matches ? settled(TOUR[0]) : { edge: TOUR[0], tau: START, d: 0, shut: 0, q: 0, shake: 0 };
    let target = pose.edge, stop = 0, phase: "run" | "hold" | "reset" = "run", touring = !still.matches, stopIndex = 0;
    let frame = 0, then = 0, visible = false, idle = 0, clock = 0;

    const draw = () => {
      for (const l of layers(pose)) if (l.live) { const g = slots.get(l.id); if (g) g.innerHTML = l.svg; }
      const text = readoutOf(target);
      if (readout.textContent !== text) readout.textContent = text;
    };
    const ease = (v: number, to: number, f: number) => (Math.abs(to - v) < 0.003 ? to : v + (to - v) * f);
    const tick = (now: number) => {
      const dt = then ? Math.min((now - then) / 1000, 1 / 20) : 1 / 60;
      then = now; clock += dt;
      const f = (tau: number) => 1 - Math.exp(-dt / tau);
      if (phase === "run") {
        pose.tau += dt * RATE;
        if (pose.tau >= END) { pose.tau = END; phase = "hold"; stop = HOLD_S; }
      } else if (phase === "hold") {
        stop -= dt;
        if (stop <= 0) {
          phase = "reset";
          if (touring) { stopIndex = (stopIndex + 1) % TOUR.length; target = TOUR[stopIndex]; }
        }
      } else {
        pose.tau = ease(pose.tau, START, f(0.18));
        if (pose.tau === START && Math.abs(pose.edge - target) < 0.01 && pose.q < 0.02) { pose.edge = target; phase = "run"; }
      }
      pose.edge = ease(pose.edge, target, f(0.15));
      const resetting = phase === "reset";
      pose.d = ease(pose.d, resetting ? 0 : dAt(pose.edge, pose.tau), f(0.05));
      pose.shut = ease(pose.shut, resetting || pose.tau < 0 ? 0 : 1, f(resetting ? 0.2 : 0.04));
      pose.q = ease(pose.q, resetting ? 0 : qTarget(target, pose.tau), f(0.07));
      const hanging = !resetting && resultOf(target) === "metastable" && pose.tau >= CLK_Q && pose.tau < SETTLE;
      pose.shake = hanging ? Math.sin(clock * 47) * 0.9 : 0;
      draw();
      frame = visible ? requestAnimationFrame(tick) : 0;
    };
    const run = () => { if (!frame && visible && !still.matches) { then = 0; frame = requestAnimationFrame(tick); } };
    const move = (by: number) => {
      touring = false; clearTimeout(idle);
      idle = window.setTimeout(() => { touring = !still.matches; run(); }, 8000);
      target = Math.round(Math.max(MIN, Math.min(MAX, target + by)) * 10) / 10;
      if (still.matches) { Object.assign(pose, settled(target)); draw(); return; }
      phase = "reset";
      run();
    };
    const press = (e: MouseEvent) => move((e.currentTarget as HTMLElement).dataset.input === "earlier" ? -0.5 : 0.5);
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); move(e.key === "ArrowLeft" ? -0.5 : 0.5); }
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
