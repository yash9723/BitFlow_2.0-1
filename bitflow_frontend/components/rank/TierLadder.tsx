/** components/rank/TierLadder.tsx — the ten league tiers, lowest first: lit up to your best, with yours marked. Server-safe. */
import CrestStill from "@/components/rank/CrestStill";
import { TIERS } from "@/lib/leagues";

export default function TierLadder({ tier, best }: { tier: number; best: number }) {
  const top = Math.max(tier, best);
  return (
    <ol className="grid grid-cols-5 gap-y-5 sm:grid-cols-10" aria-label="Tiers, lowest first">
      {TIERS.map((t, i) => (
        <li key={t} aria-current={i === tier ? "step" : undefined} className="flex flex-col items-center">
          <span aria-hidden="true" className="relative mb-3 h-0.5 w-full bg-rim">
            {i <= top && <span className="rank-lit absolute inset-0 bg-phosphor" style={{ animationDelay: `${i * 45}ms` }} />}
          </span>
          <CrestStill tier={i} size={38} off={i > top} />
          <span className={`mt-1.5 text-[11.5px] ${i === tier ? "font-semibold text-bright" : i <= top ? "text-pale" : "text-ghost"}`}>{t}</span>
          {i > top ? <span className="sr-only">not reached yet</span> : i === tier && <span className="text-[11px] text-phosphor">you</span>}
        </li>
      ))}
    </ol>
  );
}
