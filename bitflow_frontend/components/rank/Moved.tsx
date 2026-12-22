/** components/rank/Moved.tsx — places won or lost today: an arrow and a number, "new", or a quiet dash. Server-safe. */
import type { Movement } from "@/lib/rank/standings";

export default function Moved({ move, className = "w-9" }: { move: Movement | null; className?: string }) {
  if (move === null) return null;                    // the week began today: nothing to compare with
  if (move === "new") return <span className={`shrink-0 text-[12px] text-info ${className}`}>new<span className="sr-only"> today</span></span>;
  if (move === 0) return <span aria-hidden="true" className={`flex shrink-0 items-center ${className}`}><span className="h-px w-2.5 bg-muted" /></span>;
  const up = move > 0;
  return (
    <span className={`flex shrink-0 items-center gap-1 text-[12px] tabular-nums ${up ? "text-phosphor" : "text-danger"} ${className}`}>
      <svg viewBox="0 0 12 12" width="9" height="9" aria-hidden="true" fill="currentColor"><path d={up ? "M6 2 11 9H1z" : "M6 10 1 3h10z"} /></svg>
      <span className="sr-only">{up ? "up" : "down"} </span>{Math.abs(move)}<span className="sr-only"> today</span>
    </span>
  );
}
