"use client";
/** components/academy/anim/transistors.tsx — chapter 22 (CMOS at transistor level): a transistor's current curves, and the transistor lab. */

import { useState } from "react";
import { ivCurve } from "@/lib/academy/anim";
import { SKY130_TEACH } from "@/lib/analog/mos";
import TransistorLab from "@/components/studio/TransistorLab";
import { AnimCard, BUS, Caption, INK, LINE, ON, WARN } from "./Player";

const VGS = [0.6, 0.9, 1.2, 1.5, 1.8];

export function MosIv() {
  const [vgs, setVgs] = useState(1.2);
  const t = SKY130_TEACH, vov = vgs - t.vtn;
  const max = Math.max(...ivCurve(t.vdd).map((p) => p.ua)) * 1.08;
  const X = (v: number) => 44 + (v / t.vdd) * 250, Y = (ua: number) => 196 - (ua / max) * 178;
  const line = (pts: { vds: number; ua: number }[]) => pts.map((p) => `${X(p.vds)},${Y(p.ua)}`).join(" ");
  const curve = ivCurve(vgs), end = curve[curve.length - 1];
  // the edge of saturation: V_DS = V_GS − V_T, where I = (k/2)(W/L)V_DS²
  const edge = Array.from({ length: 31 }, (_, i) => { const v = (i / 30) * (t.vdd - t.vtn); return { vds: v, ua: (t.kn / 2) * (0.42 / 0.15) * v * v * 1e6 }; });
  return (
    <AnimCard title="How much current a transistor lets through" hint="Raise the gate voltage and the channel opens wider. Past the dashed line, more drain voltage hardly adds current: the transistor is saturated.">
      <svg viewBox="0 0 310 226" className="mx-auto h-auto w-full max-w-[460px]" role="img" aria-label={`NMOS at V_GS ${vgs.toFixed(1)} V carries ${end.ua.toFixed(0)} microamps at full drain voltage`}>
        <line x1={X(0)} y1={Y(0)} x2={X(t.vdd)} y2={Y(0)} stroke={LINE} /><line x1={X(0)} y1={Y(0)} x2={X(0)} y2={Y(max)} stroke={LINE} />
        {[0, 0.6, 1.2, 1.8].map((v) => <text key={v} x={X(v)} y={Y(0) + 12} textAnchor="middle" fontSize={9} fill={INK}>{v}</text>)}
        <text x={X(t.vdd / 2)} y={222} textAnchor="middle" fontSize={10} fill={INK}>drain voltage V_DS (V)</text>
        <text x={12} y={Y(max / 2)} textAnchor="middle" fontSize={10} fill={INK} transform={`rotate(-90 12 ${Y(max / 2)})`}>current (µA)</text>
        {VGS.filter((v) => Math.abs(v - vgs) > 1e-9).map((v) => <polyline key={v} points={line(ivCurve(v))} fill="none" stroke={LINE} strokeWidth={1} opacity={0.6} />)}
        <polyline points={line(edge)} fill="none" stroke={WARN} strokeDasharray="4 3" strokeWidth={1.2} />
        <polyline points={line(curve)} fill="none" stroke={vov > 0 ? ON : LINE} strokeWidth={2.4} />
        <text x={X(t.vdd) - 2} y={Y(end.ua) - 6} textAnchor="end" fontSize={9} fill={ON}>{end.ua.toFixed(0)} µA</text>
        <text x={X(0.15)} y={Y(max) + 10} fontSize={9} fill={WARN}>edge of saturation</text>
      </svg>
      <label className="flex flex-wrap items-center gap-3 text-[13px] text-ghost">
        Gate voltage V_GS
        <input type="range" min={0} max={1.8} step={0.05} value={vgs} onChange={(e) => setVgs(+e.target.value)} className="w-40 accent-[#00e87a]" />
        <span className="tabular-nums text-pale">{vgs.toFixed(2)} V</span>
        <span className="text-dim" style={{ color: vov > 0 ? BUS : undefined }}>{vov > 0 ? `overdrive ${vov.toFixed(2)} V` : "below threshold: off"}</span>
      </label>
      <Caption>
        {vov <= 0 ? `Below the ${t.vtn} V threshold there's no channel, so no current flows whatever the drain does. That's the transistor as an open switch.`
          : `Saturation current grows with the square of the overdrive (V_GS − V_T). Double the overdrive and you get four times the current: that's why a gate's supply voltage matters so much for its speed.`}
      </Caption>
    </AnimCard>
  );
}

export function MosSizing() {
  return (
    <AnimCard title="Size a gate yourself" hint="The same simulator as the Studio's transistor lab. Try equal widths first, then make the PMOS 2.5 times wider.">
      <TransistorLab compact />
    </AnimCard>
  );
}
