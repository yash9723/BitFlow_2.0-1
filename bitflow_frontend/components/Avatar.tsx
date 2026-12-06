/**
 * components/Avatar.tsx — draws a pixel avatar (lib/avatar.ts) as a crisp SVG. Takes the stored string;
 * a missing or malformed one draws the default for `seed`. A two-frame avatar (a2) swaps frames only with
 * `animate` (the profile header), and never under reduced motion (globals.css .av-f2); lists show frame 1. Server-safe.
 */
import { SIZE, decodeAvatar, defaultAvatar, type Avatar as AvatarData } from "@/lib/avatar";

/** One rect per horizontal run of equal non-zero cells in a w×h grid, so a 12×12 avatar is ~40 rects, not 144. */
export function cellRuns(cells: number[], w: number, h: number) {
  const rects: { x: number; y: number; w: number; v: number }[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; ) {
      const v = cells[y * w + x];
      let n = 1;
      while (x + n < w && cells[y * w + x + n] === v) n++;
      if (v) rects.push({ x, y, w: n, v });
      x += n;
    }
  }
  return rects;
}
export const avatarRects = (a: AvatarData) => cellRuns(a.cells, SIZE, SIZE);

const frame = (cells: number[], palette: string[]) =>
  cellRuns(cells, SIZE, SIZE).map((r) => <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={r.w} height={1} fill={palette[r.v]} />);

export default function Avatar({ value, seed, size = 32, className = "", label, animate = false }: {
  value?: string | null; seed: string; size?: number; className?: string; label?: string; animate?: boolean;
}) {
  const a = decodeAvatar(value) ?? defaultAvatar(seed);
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} width={size} height={size} shapeRendering="crispEdges"
         role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}
         className={`rounded-[3px] shrink-0 ${className}`}>
      <rect width={SIZE} height={SIZE} fill={a.palette[0]} />
      {frame(a.cells, a.palette)}
      {animate && a.frame2 && (
        <g className="av-f2">
          <rect width={SIZE} height={SIZE} fill={a.palette[0]} />
          {frame(a.frame2, a.palette)}
        </g>
      )}
    </svg>
  );
}
