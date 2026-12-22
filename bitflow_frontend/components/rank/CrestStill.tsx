/**
 * components/rank/CrestStill.tsx — a league tier's crest as a flat drawing: the engraved wafer that lib/3d/crest.ts turns
 * in 3D. Used small (the tier ladder, the dashboard) and wherever 3D isn't shown. Decorative: the tier's name is always
 * written beside it. `off` draws a tier not reached yet. Server-safe.
 */
import { useId } from "react";
import { materialOf } from "@/lib/rank/materials";

// A 100 x 100 wafer with its notch at the bottom.
const EDGE = "M50 2a48 48 0 0 1 3.2 95.9l-3.2-3.6-3.2 3.6A48 48 0 0 1 50 2Z";
const LINES = Array.from({ length: 10 }, (_, i) => 5 + i * 10).map((n) => `M${n} 0V100M0 ${n}H100`).join("");
const HEX = Array.from({ length: 9 }, (_, r) => Array.from({ length: 9 }, (_, c) => {
  const x = (c + (r % 2 ? 0.5 : 0)) * 12.99, y = r * 11.25, s = 7.5;
  return `M${(x - 6.5).toFixed(1)} ${(y - 3.75).toFixed(1)}L${x.toFixed(1)} ${y - s}L${(x + 6.5).toFixed(1)} ${(y - 3.75).toFixed(1)}V${(y + 3.75).toFixed(1)}`;
}).join("")).join("");

export default function CrestStill({ tier, size, className = "", off = false }: { tier: number; size?: number; className?: string; off?: boolean }) {
  const id = useId().replace(/:/g, "");
  const m = materialOf(tier), small = size !== undefined && size < 44;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" focusable="false" className={`shrink-0 ${className}`}>
      <defs>
        <linearGradient id={`${id}f`} x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0" stopColor={m.mid} /><stop offset="0.24" stopColor={m.hi} /><stop offset="0.42" stopColor={m.mid} />
          <stop offset="0.66" stopColor={m.lo} /><stop offset="0.82" stopColor={m.mid} /><stop offset="1" stopColor={m.lo} />
        </linearGradient>
        <linearGradient id={`${id}r`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={m.hi} /><stop offset="1" stopColor={m.lo} /></linearGradient>
        <clipPath id={`${id}c`}><path d={EDGE} /></clipPath>
      </defs>
      {off ? (
        <>
          <path d={EDGE} fill="none" stroke="rgb(var(--bf-muted))" strokeWidth="2.5" />
          <text x="50" y={m.symbol.length > 1 ? 64 : 65} textAnchor="middle" fontSize="40" fontWeight="600" fill="rgb(var(--bf-dim))" fontFamily="var(--font-display)">{m.symbol}</text>
        </>
      ) : (
        <>
          <path d={EDGE} fill={`url(#${id}f)`} />
          {!small && <path d={m.grid === "hex" ? HEX : LINES} clipPath={`url(#${id}c)`} fill="none" stroke={m.grid === "hex" ? m.hi : m.lo} strokeWidth="0.6" opacity="0.55" />}
          <circle cx="50" cy="50" r={small ? 40 : 31} fill={m.grid === "hex" ? m.lo : m.mid} opacity={small ? 0.55 : 0.92} />
          {!small && <circle cx="50" cy="50" r="31" fill="none" stroke={m.ink} strokeWidth="0.8" opacity="0.7" />}
          <path d={EDGE} fill="none" stroke={`url(#${id}r)`} strokeWidth="2" />
          <text x="50" y={small ? 65 : 62.5} textAnchor="middle" fontSize={small ? 44 : 36} fontWeight="700" fill={m.ink} fontFamily="var(--font-display)">{m.symbol}</text>
          {!small && <text x="50" y="74" textAnchor="middle" fontSize="6.4" fontWeight="600" fill={m.ink} fontFamily="var(--font-display)">{m.number}</text>}
        </>
      )}
    </svg>
  );
}
