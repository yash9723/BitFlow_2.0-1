/**
 * components/SocialLinks.tsx — BitFlow's accounts (lib/socials.ts) as a row of round icons ("icons") or as cards with
 * what you get there ("cards"). Server-safe; every link opens in a new tab.
 */
import { SOCIALS, type Social } from "@/lib/socials";

export function SocialIcon({ s, size = 15 }: { s: Social; size?: number }) {
  return "rect" in s.icon ? (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  ) : (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d={s.icon.d} /></svg>
  );
}

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-phosphor/60";

export default function SocialLinks({ variant = "icons", className = "" }: { variant?: "icons" | "cards"; className?: string }) {
  if (variant === "cards") {
    return (
      <ul className={`grid gap-3 sm:grid-cols-3 ${className}`}>
        {SOCIALS.map((s) => (
          <li key={s.id}>
            <a href={s.href} target="_blank" rel="noopener noreferrer"
               className={`group flex h-full flex-col gap-3 rounded-xl border border-rim bg-pit/40 p-5 transition-colors hover:border-phosphor/50 ${FOCUS}`}>
              <span className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-full border border-rim text-bright transition-colors group-hover:border-phosphor/60 group-hover:text-phosphor">
                  <SocialIcon s={s} size={18} />
                </span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold text-bright">{s.name}</span>
                  <span className="block truncate font-mono text-[12px] text-ghost">{s.handle}</span>
                </span>
              </span>
              <span className="text-[13.5px] leading-relaxed text-pale">{s.blurb}</span>
              <span className="mt-auto text-[12.5px] text-phosphor">Open {s.name} <span aria-hidden>↗</span></span>
            </a>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className={`flex items-center gap-2 ${className}`} aria-label="BitFlow on social media">
      {SOCIALS.map((s) => (
        <li key={s.id}>
          <a href={s.href} target="_blank" rel="noopener noreferrer" aria-label={`BitFlow on ${s.name}`} title={s.name}
             className={`grid h-8 w-8 place-items-center rounded-full border border-rim text-bright transition-colors hover:border-phosphor/50 hover:text-phosphor ${FOCUS}`}>
            <SocialIcon s={s} />
          </a>
        </li>
      ))}
    </ul>
  );
}
