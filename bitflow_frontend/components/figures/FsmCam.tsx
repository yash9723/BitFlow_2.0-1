"use client";
/**
 * components/figures/FsmCam.tsx — the Academy's FSM figure (lib/figures/cam-rig.ts): the Moore 101 detector as an
 * indexing turntable. The input lever moves the feeler between the two pin rings; a clock presses the plunger, the
 * feeler lifts clear, the table turns as many quarters as the pin under it was tall, and the feeler drops onto the new
 * state. Idle: the tour feeds an input stream with overlapping 101s. Stops offscreen; reduced motion lands at once.
 */
import { useEffect, useMemo, useRef } from "react";
import "@/components/iso/iso.css";
import "./figures.css";
import * as k from "@/components/iso/iso-kit";
import { HEIGHT, LABEL, STATES, WIDTH, clockCam, layers, outOf, restCam, stepCam, type Cam, type Pose } from "@/lib/figures/cam-rig";

const TAU = 0.12;
const STREAM = [1, 1, 0, 1, 0, 1, 1, 0, 0, 1, 0, 1];
const START: Pose = { cam: restCam(0, 1), finger: 1, lift: 0, lever: 1, press: 0 };
function fmt(c: Cam) {
  return `${STATES[c.state].name} · input ${c.input} · next ${STATES[STATES[c.state].next[c.input]].name} · out ${outOf(c)}`;
}

export default function FsmCam() {
  const host = useRef<HTMLDivElement>(null);
  const html = useMemo(() => {
    const body = layers(START).map((l) => `<g data-layer="${l.id}">${l.svg}</g>`);
    const svg = k.figureSvg({ width: WIDTH, height: HEIGHT, label: LABEL, body });
    const btn = (id: string, text: string) => `<button type="button" data-input="${id}">${text}</button>`;
    return k.plateHtml({
      fig: "Fig 16.1", title: "A state machine as a turntable", hint: "0 and 1 set the input, Space clocks", readout: fmt(START.cam),
      keys: [
        { mark: "lit", label: "The flag: the output. It rises only while the table rests on S101, so it depends on the state alone (Moore)" },
        { mark: "raised", label: "The pins: the next-state table. Each is as tall as the quarter turns its state and input call for; the dots on each sector count how many bits of 101 it has seen" },
      ],
      caption: "The table can stop in four places, the states S0, S1, S10 and S101. The input lever moves the feeler over the inner ring (input 0) or the outer ring (input 1). On a clock the feeler reads the pin under it, lifts clear, and the table turns that many quarter turns: from S10 with input 1 one quarter to S101, where the lobe raises the flag; from S101 with input 0 three quarters on to S10, so an overlapping 101 is caught again. The pins are the chapter's next-state table, cut into steel.",
      body: `<div class="iso-stage" tabindex="0" role="group" aria-label="Turntable state machine. Keys 0 and 1 set the input, Space or Enter clocks it.">${svg}</div><div class="bf-fig-inputs">${btn("0", "Input 0")}${btn("1", "Input 1")}${btn("clk", "Clock")}</div>`,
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

    const pose: Pose = { ...START, cam: { ...START.cam } };
    /** idle → lifting (plunger down, feeler rising) → turning → dropping → idle. */
    let phase: "idle" | "lifting" | "turning" | "dropping" = "idle";
    let touring = !still.matches, bit = 0, wait = 1.2, clocked = false;
    let frame = 0, then = 0, visible = false, idle = 0;

    const draw = () => {
      for (const l of layers(pose)) if (l.live) { const g = slots.get(l.id); if (g) g.innerHTML = l.svg; }
      const text = fmt(pose.cam);
      if (readout.textContent !== text) readout.textContent = text;
    };
    const setInput = (x: number) => { pose.cam = { ...pose.cam, input: x }; };
    const clock = () => {
      // A clock while the table turns is ignored; once it has landed (dropping), the next one counts.
      if (phase === "lifting" || phase === "turning") return;
      if (still.matches) { const c = pose.cam; pose.cam = restCam(STATES[c.state].next[c.input], c.input); return; }
      phase = "lifting";
    };
    const ease = (v: number, to: number, f: number) => (Math.abs(to - v) < 0.004 ? to : v + (to - v) * f);
    const tick = (now: number) => {
      const dt = then ? Math.min((now - then) / 1000, 1 / 20) : 1 / 60;
      then = now;
      if (touring && phase === "idle") {
        wait -= dt;
        if (wait <= 0) {
          if (!clocked) { setInput(STREAM[bit]); clocked = true; wait = 0.9; }
          else { clock(); bit = (bit + 1) % STREAM.length; clocked = false; wait = 0.9; }
        }
      }
      const f = 1 - Math.exp(-dt / TAU), x = pose.cam.input;
      const moving = Math.abs(pose.finger - x) > 0.02;
      pose.lever = ease(pose.lever, x, f);
      pose.press = ease(pose.press, phase === "lifting" || phase === "turning" ? 1 : 0, f * 1.6);
      // The feeler lifts for a clock, and also to step over the pins when the lever moves it to the other ring.
      pose.lift = ease(pose.lift, phase === "lifting" || phase === "turning" || moving ? 1 : 0, f);
      if (pose.lift > 0.9 || phase !== "idle") pose.finger = ease(pose.finger, x, f);
      if (phase === "lifting" && pose.lift > 0.97) { pose.cam = clockCam(pose.cam); phase = "turning"; }
      else if (phase === "turning") { pose.cam = stepCam(pose.cam, dt); if (pose.cam.target < 0) phase = "dropping"; }
      else if (phase === "dropping" && pose.lift === 0) phase = "idle";
      draw();
      frame = visible ? requestAnimationFrame(tick) : 0;
    };
    const run = () => { if (!frame && visible && !still.matches) { then = 0; frame = requestAnimationFrame(tick); } };
    const act = (id: string) => {
      touring = false; clearTimeout(idle);
      idle = window.setTimeout(() => { touring = !still.matches; wait = 0.6; clocked = false; run(); }, 8000);
      if (id === "clk") clock(); else setInput(Number(id));
      if (still.matches) { pose.finger = pose.lever = pose.cam.input; draw(); } else run();
    };
    const press = (e: MouseEvent) => act((e.currentTarget as HTMLElement).dataset.input!);
    const key = (e: KeyboardEvent) => {
      const id = e.key === "0" || e.key === "1" ? e.key : e.key === " " || e.key === "Enter" ? "clk" : "";
      if (id) { e.preventDefault(); act(id); }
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
