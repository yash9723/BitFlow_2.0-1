"use client";
/**
 * components/figures/DramCell.tsx — the Academy's DRAM cell figure (lib/figures/dram-rig.ts): a drum (the cell) that
 * drips away, behind a gate valve (the access transistor) on a tank ten times its size (the bit line). Between
 * operations the leak clock runs, slowed so one second shows MS_PER_S ms. A read or refresh runs in stages: open the
 * valve, let the levels meet (charge sharing), let the pump (the sense amplifier) drive the tank full or empty, which
 * refills or empties the drum too, close the valve, settle the tank back at half. A write drives the tank first. The
 * leak clock pauses while an operation runs, since real ones take nanoseconds. Idle: it writes a 1, refreshes it
 * twice, then stops refreshing and reads the 1 back too late. Stops offscreen; reduced motion applies each operation
 * at once.
 */
import { useEffect, useMemo, useRef } from "react";
import "@/components/iso/iso.css";
import "./figures.css";
import * as k from "@/components/iso/iso-kit";
import { HEIGHT, LABEL, WIDTH, layers } from "@/lib/figures/dram-rig";
import { CBL_FF, CS_FF, REFRESH_MS, VDD, holdMs, leakOver, read, shared } from "@/lib/figures/dram";

const MS_PER_S = 16;
type Op = { kind: "read" | "refresh" } | { kind: "write"; bit: number };
type Stage = "open" | "share" | "sense" | "close" | "precharge";
const STAGES: [Stage, number][] = [["open", 0.5], ["share", 1], ["sense", 1], ["close", 0.5], ["precharge", 0.6]];
const fmt = (cell: number, line: number, ms: number, last: string) =>
  `cell ${(cell * VDD).toFixed(2)} V · bit line ${(line - 0.5) * VDD * 1000 >= 0 ? "+" : "−"}${Math.abs((line - 0.5) * VDD * 1000).toFixed(1)} mV · ${Math.round(ms)} ms${last}`;

export default function DramCell() {
  const host = useRef<HTMLDivElement>(null);
  const html = useMemo(() => {
    const body = layers({ cell: 0, line: 0.5, open: 0, drive: 0, drip: -1 }).map((l) => `<g data-layer="${l.id}">${l.svg}</g>`);
    const svg = k.figureSvg({ width: WIDTH, height: HEIGHT, label: LABEL, body });
    const buttons = [["w1", "Write 1"], ["w0", "Write 0"], ["read", "Read"], ["auto", "Auto refresh: on"]]
      .map(([id, text]) => `<button type="button" data-input="${id}"${id === "auto" ? ' aria-pressed="true"' : ""}>${text}</button>`).join("");
    return k.plateHtml({
      fig: "Fig 18.1", title: "A DRAM cell", hint: "Write, read, or turn refresh off", readout: fmt(0, 0.5, 0, ""),
      keys: [
        { mark: "lit", label: "Charge: the drum's glass is the cell, the tank's glass the bit line, on one scale. The lever's grip lights while the word line is on" },
        { mark: "raised", label: "The dial and the readout give the bit line's swing from half (the dial ±60 mV); the readout's ms count from the last refresh. The pump at the far end is the sense amplifier" },
      ],
      caption: `The bit line is ${CBL_FF / CS_FF} times the cell (${CS_FF} fF against ${CBL_FF} fF), so opening the valve moves it only a little: a full 1 lifts it ${read(1).swingMv.toFixed(1)} mV above half. The sense amplifier turns that into a full 1, which also refills the cell, so every read is a write-back. The cell leaks 4% every 4 ms, the rate of the refresh animation above, so a 1 reads as 0 after ${holdMs.toFixed(0)} ms unless a refresh comes first, every ${REFRESH_MS} ms. Leaking is slowed so one second shows ${MS_PER_S} ms; reads and writes take nanoseconds, so the leak clock waits while one runs.`,
      body: `<div class="iso-stage" data-toggle tabindex="0" role="group" aria-label="DRAM cell. Press 1 or 0 to write, R to read, F to switch refresh.">${svg}</div><div class="bf-fig-inputs">${buttons}</div>`,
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

    let cell = 0, line = 0.5, open = 0, drive = 0, age = 0, sinceRefresh = 0, drip = -1, auto = true, last = "";
    let op: Op | null = null, queue: Op[] = [], stageAt = 0, stageT = 0, bit = 0, refreshes = 0;
    let touring = !still.matches, tourStep = 0, tourWait = 0;
    let frame = 0, then = 0, visible = false, idle = 0;

    const draw = () => {
      for (const l of layers({ cell, line, open, drive, drip })) if (l.live) { const g = slots.get(l.id); if (g) g.innerHTML = l.svg; }
      const text = fmt(cell, line, sinceRefresh, last);
      if (readout.textContent !== text) readout.textContent = text;
      const a = buttons.find((b) => b.dataset.input === "auto")!;
      a.setAttribute("aria-pressed", String(auto)); a.textContent = `Auto refresh: ${auto ? "on" : "off"}`;
    };
    const ease = (v: number, target: number, dt: number, tau = 0.22) => { const n = v + (target - v) * (1 - Math.exp(-dt / tau)); return Math.abs(target - n) < 1e-4 ? target : n; };

    /** Finish an operation's effect at once (reduced motion), with the same rules the stages follow. */
    const apply = (o: Op) => {
      if (o.kind === "write") { cell = o.bit; age = 0; sinceRefresh = 0; last = ` · wrote ${o.bit}`; return; }
      const r = read(cell); cell = r.bit; sinceRefresh = 0;
      if (o.kind === "read") last = ` · read ${r.bit}`; else refreshes++;
    };
    const begin = (o: Op) => {
      if (still.matches) { apply(o); line = 0.5; draw(); return; }
      op = o; stageAt = 0; stageT = 0;
      if (o.kind !== "write") bit = read(cell).bit;
    };
    const step = (dt: number) => {
      if (!op) {
        if (queue.length) { begin(queue.shift()!); return; }
        line = ease(line, 0.5, dt);
        const ms = dt * MS_PER_S;
        cell = leakOver(cell, ms); age += ms; sinceRefresh += ms;
        drip = cell > 0.03 ? ((drip < 0 ? 0 : drip) + dt * (0.5 + cell)) % 1 : -1;
        if (auto && sinceRefresh >= REFRESH_MS && cell > 0) queue.push({ kind: "refresh" });
        return;
      }
      const [name, dur] = STAGES[stageAt];
      stageT += dt;
      const target = op.kind === "write" ? op.bit : bit;
      if (name === "open") { open = ease(open, 1, dt, 0.12); if (op.kind === "write") { drive = target ? 1 : -1; line = ease(line, target, dt, 0.18); } }
      if (name === "share") {
        if (op.kind === "write") { line = ease(line, target, dt, 0.15); cell = ease(cell, line, dt, 0.12); }
        else { const m = shared(cell, line); cell = ease(cell, m, dt, 0.2); line = ease(line, m, dt, 0.2); }   // both meet at the weighted mean
      }
      if (name === "sense") { drive = target ? 1 : -1; line = ease(line, target, dt, 0.18); cell = ease(cell, line, dt, 0.1); }
      if (name === "close") { open = ease(open, 0, dt, 0.12); drive = 0; }
      if (name === "precharge") line = ease(line, 0.5, dt, 0.18);
      if (stageT >= dur) {
        stageT = 0; stageAt++;
        if (name === "sense") cell = target;
        if (stageAt === STAGES.length) {
          open = 0; drive = 0; line = 0.5;
          if (op.kind === "write") { age = 0; last = ` · wrote ${op.bit}`; }
          else if (op.kind === "read") last = ` · read ${bit}`;
          else refreshes++;
          sinceRefresh = 0;
          op = null;
        }
      }
    };
    // the idle tour: write a 1, keep it through two refreshes, stop refreshing, read it back too late, start again
    const tour = (dt: number) => {
      if (op || queue.length) return;
      tourWait -= dt;
      if (tourWait > 0) return;
      if (tourStep === 0) { auto = true; refreshes = 0; last = ""; queue.push({ kind: "write", bit: 1 }); tourStep = 1; }
      else if (tourStep === 1) { if (refreshes >= 2) { auto = false; tourStep = 2; } }
      else if (tourStep === 2) { if (age >= holdMs + 8) { queue.push({ kind: "read" }); tourStep = 3; } }
      else { tourWait = 3; tourStep = 0; }
    };
    const tick = (now: number) => {
      const dt = then ? Math.min((now - then) / 1000, 1 / 20) : 1 / 60;
      then = now;
      if (touring) tour(dt);
      step(dt);
      draw();
      frame = visible ? requestAnimationFrame(tick) : 0;
    };
    const run = () => { if (!frame && visible && !still.matches) { then = 0; frame = requestAnimationFrame(tick); } };
    const act = (input: string) => {
      const o: Op | null = input === "w1" ? { kind: "write", bit: 1 } : input === "w0" ? { kind: "write", bit: 0 } : input === "read" ? { kind: "read" } : null;
      if (!o && input !== "auto") return;
      touring = false; queue = [];
      if (o) { if (still.matches) begin(o); else queue.push(o); } else auto = !auto;
      clearTimeout(idle); idle = window.setTimeout(() => { touring = !still.matches; tourStep = 0; tourWait = 0; run(); }, 8000);
      draw(); run();
    };
    const io = new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" });
    io.observe(stage);
    const click = (e: MouseEvent) => { const id = (e.target as Element).closest<SVGGElement>("[data-layer]")?.dataset.layer; if (id === "lever" || id === "stem") act("read"); };
    const key = (e: KeyboardEvent) => { const m: Record<string, string> = { "1": "w1", "0": "w0", r: "read", f: "auto" }; const i = m[e.key.toLowerCase()]; if (i) { e.preventDefault(); act(i); } };
    const press = (e: MouseEvent) => act((e.currentTarget as HTMLElement).dataset.input!);
    stage.addEventListener("click", click);
    stage.addEventListener("keydown", key);
    for (const b of buttons) b.addEventListener("click", press);
    if (still.matches) { apply({ kind: "write", bit: 1 }); draw(); }
    return () => {
      cancelAnimationFrame(frame); clearTimeout(idle); io.disconnect();
      stage.removeEventListener("click", click); stage.removeEventListener("keydown", key);
      for (const b of buttons) b.removeEventListener("click", press);
    };
  }, [html]);

  return <div ref={host} className="iso bf-figure" />;
}
