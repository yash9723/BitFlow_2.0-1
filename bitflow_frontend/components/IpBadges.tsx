/** An IP block's badges (lib/ip.ts badgesFrom): what its server check run showed. */
import type { Badge } from "@/lib/ip";

export default function IpBadges({ badges }: { badges: Badge[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {badges.map((b) => (
        <span key={b.id} className={`text-[11px] font-mono px-2 py-0.5 rounded-full border ${b.ok ? "border-phosphor/40 text-phosphor" : "border-danger/40 text-danger"}`}>
          {b.label}: {b.value}
        </span>
      ))}
    </div>
  );
}
