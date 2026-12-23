/** components/lab/FlatBench.tsx — the bench drawn flat: every part's state, for browsers without WebGL. The controls are the page's own buttons. */
import { useEffect, useRef } from "react";
import { BOXES, MAT, TRACK, type RobotView } from "@/lib/lab/parts/robot";
import type { ScreenView } from "@/lib/lab/parts/screen";
import { PARTS } from "@/lib/lab/parts";
import { KEY_FACES } from "@/lib/lab/peripherals";
import type { Placed } from "@/lib/lab/layout";

const SEG_PATHS = ["M8 4h20l-3 5H11z", "M30 6l-1 25-4 3 1-24z", "M29 37l-1 25-5-4 1-21z", "M7 66h20l-3-5H10z", "M6 36l-1 22 4 4 1-23z", "M7 6l4 4-1 21-4 3z", "M9 34l3-3h14l3 3-3 3H12z"];
const DARK = Array(8).fill(0);

function Screen({ v }: { v?: ScreenView }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = canvas.current?.getContext("2d");
    if (!g || !v?.pixels) return;
    const img = g.createImageData(v.w, v.h);
    v.pixels.forEach((p, i) => img.data.set([(p >> 4) * 85, ((p >> 2) & 3) * 85, (p & 3) * 85, 255], i * 4));
    g.putImageData(img, 0, 0);
  }, [v]);
  return (<div className="space-y-1">
    <canvas ref={canvas} width={v?.w ?? 320} height={v?.h ?? 240} className="w-64 max-w-full bg-black border border-rim" style={{ imageRendering: "pixelated" }} />
    {v?.note && <p className="font-mono text-[10px] text-warn max-w-64">{v.note}</p>}
  </div>);
}

function Part({ kind, view }: { kind: Placed["kind"]; view: unknown }) {
  switch (kind) {
    case "screen": return <Screen v={view as ScreenView | undefined} />;
    case "matrix": return <div className="grid grid-cols-8 gap-0.5 w-24">{((view as number[]) ?? Array(64).fill(0)).map((b, i) => <span key={i} className="aspect-square rounded-full bg-danger" style={{ opacity: 0.12 + b * 0.88 }} />)}</div>;
    case "sr": return <div className="flex gap-1">{[7, 6, 5, 4, 3, 2, 1, 0].map((i) => <span key={i} className="w-3 h-3 rounded-full bg-danger" style={{ opacity: ((view as number) >> i) & 1 ? 1 : 0.15 }} />)}</div>;
    case "keypad": return <div className="grid grid-cols-4 gap-1 font-mono text-[10px]">{KEY_FACES.map((f, i) => <span key={f} className={`w-5 h-5 grid place-items-center rounded border ${(view as boolean[])?.[i] ? "border-phosphor text-phosphor" : "border-rim text-ghost"}`}>{f}</span>)}</div>;
    case "servo": return <svg viewBox="-20 -22 40 26" className="w-24" aria-hidden><path d="M-18 0a18 18 0 0 1 36 0" fill="none" stroke="currentColor" opacity=".3" /><path d="M0 0V-17" stroke="currentColor" strokeWidth="3" transform={`rotate(${((view as number | null) ?? 90) - 90})`} /></svg>;
    case "robot": { const r = view as RobotView | undefined; return (
      <svg viewBox={`0 0 ${MAT.w} ${MAT.h}`} className="w-64 max-w-full bg-[#e8e6dd] rounded" aria-hidden>
        <polygon points={TRACK.map((p) => p.map(Math.round).join()).join(" ")} fill="none" stroke="#17181a" strokeWidth={MAT.line} />
        {BOXES.map((b, i) => <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} fill="#b78b52" />)}
        {r && <g transform={`translate(${r.x} ${r.y}) rotate(${(r.a * 180) / Math.PI})`}><circle r={70} fill="#123a2a" /><path d="M20 -30L70 0 20 30z" fill="#2bff88" /></g>}
      </svg>); }
    default: return <span className="font-mono text-[11px] text-ghost">{typeof view === "number" ? Math.round(view) : "on"}</span>;
  }
}

export default function FlatBench({ views, parts, colours }: { views: Record<string, unknown>; parts: Placed[]; colours: string[] }) {
  const leds = (views.leds as number[]) ?? DARK, digits = (views.digits as number[][]) ?? [DARK, DARK, DARK, DARK], rgb = (views.rgb as number[]) ?? [0, 0, 0];
  return (
    <div className="absolute inset-0 overflow-auto bg-[#0a2a1e] rounded p-4">
      <div className="min-h-full flex flex-wrap items-center justify-center content-center gap-5 text-pale">
        <div className="flex gap-2">{[3, 2, 1, 0].map((d) => (
          <svg key={d} viewBox="0 0 40 70" className="w-8 h-14 bg-black rounded" aria-label={`hex${d}`}>
            {SEG_PATHS.map((p, k) => <path key={k} d={p} fill="#ff3b2f" opacity={0.12 + digits[d][k] * 0.88} />)}
          </svg>
        ))}</div>
        <div className="flex items-center gap-3">
          <span className="w-5 h-5 rounded-full border border-rim" title="RGB" style={{ background: `rgb(${rgb.map((c) => Math.round(c * 255)).join(",")})` }} />
          {[5, 4, 3, 2, 1, 0].map((i) => <span key={i} className="w-4 h-4 rounded-full border border-rim" title={`LED${i}`} style={{ background: colours[i], opacity: 0.15 + leds[i] * 0.85 }} />)}
        </div>
        {parts.filter((p) => !PARTS[p.kind].onBoard).map((p) => (
          <figure key={p.id} className="space-y-1"><figcaption className="font-mono text-[10px] text-ghost">{PARTS[p.kind].name}</figcaption><Part kind={p.kind} view={views[p.id]} /></figure>
        ))}
      </div>
    </div>
  );
}
