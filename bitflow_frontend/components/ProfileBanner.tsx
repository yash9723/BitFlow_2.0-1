/**
 * components/ProfileBanner.tsx — a profile's 48×12 pixel banner (lib/look.ts) as a crisp SVG across its box. Server-safe.
 */
import { cellRuns } from "@/components/Avatar";
import { BANNER_H, BANNER_W, type Banner } from "@/lib/look";

export default function ProfileBanner({ banner, className = "", label }: { banner: Banner; className?: string; label?: string }) {
  return (
    <svg viewBox={`0 0 ${BANNER_W} ${BANNER_H}`} preserveAspectRatio="none" shapeRendering="crispEdges"
         role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}
         className={`block w-full aspect-[4/1] ${className}`}>
      <rect width={BANNER_W} height={BANNER_H} fill={banner.palette[0]} />
      {cellRuns(banner.cells, BANNER_W, BANNER_H).map((r) => (
        <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={r.w} height={1} fill={banner.palette[r.v]} />
      ))}
    </svg>
  );
}
