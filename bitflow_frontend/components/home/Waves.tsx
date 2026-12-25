"use client";
/**
 * components/home/Waves.tsx — the line as a waveform: sixteen clock ticks along one row of the picture, from the pixel that's picked.
 * Point at the picture, or use the arrow keys, to pick another. `out` is a register, so a pixel's colour comes one tick after its x.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import Painter from "@/components/home/Painter";
import { useLine, useStill } from "@/components/home/line";
import { H, W } from "@/lib/home/line";
import { BANDS, LIGHT } from "@/lib/home/palette";

const TICKS = 16, LEFT = 44, ROW = 44, PAD = 8, TOP = 8;
const clamp = (v: number, hi: number) => Math.max(0, Math.min(hi, Math.round(v)));

/** The picture with the picked pixel marked. */
export function Picker() {
  const { pick, setPick } = useLine(), box = useRef<HTMLDivElement>(null);
  const point = (e: PointerEvent) => { if (e.type === "pointermove" && e.pointerType !== "mouse" && !e.buttons) return; const r = box.current!.getBoundingClientRect(); setPick({ x: clamp((e.clientX - r.left) / r.width * W - 0.5, W - 1), y: clamp((e.clientY - r.top) / r.height * H - 0.5, H - 1) }); };
  const key = (e: KeyboardEvent) => { const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!by) return; e.preventDefault(); const k = e.shiftKey ? 8 : 1; setPick({ x: clamp(pick.x + by[0] * k, W - 1), y: clamp(pick.y + by[1] * k, H - 1) }); };
  return (
    <div>
      <div ref={box} tabIndex={0} role="group" aria-label="Pick a pixel with the arrow keys" onPointerDown={point} onPointerMove={point} onKeyDown={key} className="relative aspect-video w-full cursor-crosshair touch-pan-y overflow-hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor">
        <Painter again />
        <span aria-hidden className="pointer-events-none absolute border-2 border-bright shadow-[0_0_0_2px_#07080a]" style={{ left: `calc(${(pick.x + 0.5) / W * 100}% - 7px)`, top: `calc(${(pick.y + 0.5) / H * 100}% - 7px)`, width: 14, height: 14 }} />
      </div>
      <p role="status" className="mt-3 text-small text-ghost">Pixel <span className="font-mono text-pale">x {pick.x}, y {pick.y}</span>. Point at another one.</p>
    </div>
  );
}

export default function Waves() {
  const { pick } = useLine(), still = useStill(), box = useRef<HTMLDivElement>(null), [w, setW] = useState(680);
  useEffect(() => { const el = box.current!, ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); setW(el.clientWidth); return () => ro.disconnect(); }, []);
  // The row's first pixel shows what was left from the row before, so the window starts at x = 1 or later.
  const ticks = w < 520 ? 8 : TICKS, from = Math.max(1, Math.min(W - ticks, pick.x)), cell = (w - LEFT - 2) / ticks, X = (k: number) => LEFT + k * cell;
  const at = (k: number) => still?.picture[pick.y * W + from + k] ?? 0, lanes: { name: string; values: number[]; colour: string }[] = [
    { name: "x", values: Array.from({ length: ticks }, (_, k) => from + k), colour: "rgb(var(--bf-info))" }, { name: "y", values: Array(ticks).fill(pick.y), colour: "rgb(var(--bf-info))" },
    { name: "t", values: Array(ticks).fill(still?.t ?? 0), colour: "rgb(var(--bf-info))" }, { name: "out", values: Array.from({ length: ticks }, (_, k) => at(k - 1)), colour: "rgb(var(--bf-phosphor))" }];
  const height = TOP + (lanes.length + 1) * ROW + 4;
  return (
    <div ref={box} className="font-mono text-bright">
      <svg width="100%" height={height} role="img" aria-label={`${ticks} clock ticks from x ${from}. ${lanes.map((l) => `${l.name}: ${l.values.join(" ")}`).join(". ")}.`}>
        {Array.from({ length: ticks + 1 }, (_, k) => <line key={k} x1={X(k)} x2={X(k)} y1={TOP} y2={height - 4} stroke="rgb(var(--bf-rim) / .8)" strokeWidth={0.8} />)}
        <text x={0} y={TOP + ROW / 2 + 4} fontSize={14} className="fill-ghost">clk</text>
        <path d={Array.from({ length: ticks }, (_, k) => `${k ? "L" : "M"}${X(k)} ${TOP + ROW - PAD}V${TOP + PAD}H${X(k + 0.5)}V${TOP + ROW - PAD}H${X(k + 1)}`).join("")} stroke="rgb(var(--bf-ghost))" strokeWidth={1.4} fill="none" />
        {lanes.map((l, i) => {
          const y0 = TOP + (i + 1) * ROW, hi = y0 + PAD, lo = y0 + ROW - PAD, mid = (hi + lo) / 2, s = Math.min(5, cell / 5), out = l.name === "out";
          const runs: { from: number; to: number; v: number }[] = []; l.values.forEach((v, k) => { const r = runs[runs.length - 1]; if (r && r.v === v && !out) r.to = k + 1; else runs.push({ from: k, to: k + 1, v }); });
          return (
            <g key={l.name}>
              <text x={0} y={mid + 5} fontSize={14} fill={l.colour}>{l.name}</text>
              {runs.map((r) => { const band = r.v >> 4; return (
                <g key={r.from}>
                  <path d={`M${X(r.from)} ${mid}L${X(r.from) + s} ${hi}H${X(r.to) - s}L${X(r.to)} ${mid}L${X(r.to) - s} ${lo}H${X(r.from) + s}Z`} stroke={l.colour} strokeWidth={out ? 1.2 : 1.7} fill={out ? `rgb(${BANDS[band].join()})` : "none"} />
                  <text x={(X(r.from) + X(r.to)) / 2} y={mid + 4.5} textAnchor="middle" fontSize={cell < 34 ? 11 : 13} fill={out && LIGHT[band] > 0.2 ? "#07080a" : "currentColor"}>{r.v}</text>
                </g>); })}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
