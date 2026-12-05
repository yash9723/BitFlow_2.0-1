/**
 * components/Avatar.tsx — draws a pixel avatar (lib/avatar.ts) as a crisp SVG. Takes the stored string;
 * a missing or malformed one draws the default for `seed`. Server-safe.
 */
import { SIZE, decodeAvatar, defaultAvatar, type Avatar as AvatarData } from "@/lib/avatar";

export function avatarRects(a: AvatarData) {
  const rects: { x: number; y: number; w: number; v: number }[] = [];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; ) {          // one rect per run of equal cells, so ~40 rects instead of 144
      const v = a.cells[y * SIZE + x];
      let w = 1;
      while (x + w < SIZE && a.cells[y * SIZE + x + w] === v) w++;
      if (v) rects.push({ x, y, w, v });
      x += w;
    }
  }
  return rects;
}

export default function Avatar({ value, seed, size = 32, className = "", label }: {
  value?: string | null; seed: string; size?: number; className?: string; label?: string;
}) {
  const a = decodeAvatar(value) ?? defaultAvatar(seed);
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} width={size} height={size} shapeRendering="crispEdges"
         role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}
         className={`rounded-[3px] shrink-0 ${className}`}>
      <rect width={SIZE} height={SIZE} fill={a.palette[0]} />
      {avatarRects(a).map((r) => <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={r.w} height={1} fill={a.palette[r.v]} />)}
    </svg>
  );
}
