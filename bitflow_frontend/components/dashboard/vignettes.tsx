/**
 * components/dashboard/vignettes.tsx — the small pixel-art scene on each Workspaces card (components/dashboard/
 * WorkspaceCard.tsx): what the tool does, drawn on a 4 px grid in the card's accent colour. Every scene's resting
 * frame is complete and meaningful; the `.ws-*` animations (app/globals.css) run only while its card is live
 * (hovered with a mouse, or focused from the keyboard) and never under prefers-reduced-motion.
 */
import type { WorkspaceId } from "@/lib/dashboard";

const DIM = "#80839d";   // tokens: dim
const RIM = "#2b2d3a";   // a step above rim, so it reads on the card

/** A rectangle on the 4 px grid. */
function P({ x, y, w = 1, h = 1, fill = "currentColor", o, className, style }: {
  x: number; y: number; w?: number; h?: number; fill?: string; o?: number; className?: string; style?: React.CSSProperties;
}) {
  return <rect x={x * 4} y={y * 4} width={w * 4} height={h * 4} fill={fill} opacity={o} className={className} style={style} />;
}

const Frame = ({ children }: { children: React.ReactNode }) => (
  <svg viewBox="0 0 160 64" className="w-full h-full" shapeRendering="crispEdges" aria-hidden focusable="false">{children}</svg>
);

/** Lines of code; the last one types in, then the cursor blinks. */
function Sandbox() {
  return (
    <Frame>
      <P x={2} y={2} w={4} fill={DIM} /><P x={7} y={2} w={9} o={0.8} /><P x={17} y={2} w={6} fill={DIM} />
      <P x={4} y={5} w={5} fill={DIM} /><P x={10} y={5} w={12} o={0.55} />
      <P x={4} y={8} w={7} o={0.8} /><P x={12} y={8} w={3} fill={DIM} /><P x={16} y={8} w={9} o={0.55} />
      <g className="ws-a ws-type"><P x={4} y={11} w={10} fill={DIM} /><P x={15} y={11} w={8} o={0.8} /></g>
      <P x={24} y={11} h={1} className="ws-a ws-blink" />
      <P x={30} y={2} w={8} h={11} fill={RIM} o={0.6} />
      <P x={31} y={3} w={6} o={0.35} /><P x={31} y={5} w={4} o={0.35} /><P x={31} y={7} w={5} o={0.35} />
    </Frame>
  );
}

/** Two gates; the wire between them draws in. */
function Studio() {
  return (
    <Frame>
      <P x={4} y={3} w={6} h={6} fill={RIM} /><P x={5} y={4} w={4} h={4} o={0.5} />
      <P x={26} y={6} w={6} h={6} fill={RIM} /><P x={27} y={7} w={4} h={4} o={0.5} />
      <path d="M40 24 H72 V36 H104" fill="none" stroke="currentColor" strokeWidth={4} pathLength={1} className="ws-a ws-draw" strokeDasharray="1" />
      <P x={1} y={4} w={3} fill={DIM} /><P x={1} y={7} w={3} fill={DIM} /><P x={32} y={9} w={4} />
    </Frame>
  );
}

/** Design points; the Pareto front draws through the best ones. */
function Storm() {
  const pts = [[5, 12], [9, 8], [14, 6], [22, 4], [33, 3], [12, 11], [19, 9], [27, 8], [25, 12], [31, 10]];
  const front = new Set([0, 1, 2, 3, 4]);
  return (
    <Frame>
      <P x={2} y={2} h={13} fill={RIM} /><P x={2} y={14} w={36} fill={RIM} />
      <polyline points={pts.slice(0, 5).map(([x, y]) => `${x * 4 + 2},${y * 4 + 2}`).join(" ")} fill="none" stroke="currentColor" strokeWidth={2}
                strokeDasharray="1" pathLength={1} className="ws-a ws-draw" opacity={0.7} shapeRendering="auto" />
      {pts.map(([x, y], i) => <P key={i} x={x} y={y} fill={front.has(i) ? "currentColor" : DIM} o={front.has(i) ? 1 : 0.6} />)}
    </Frame>
  );
}

/** A dotted route of topics; the marker walks it. */
function Path() {
  return (
    <Frame>
      {Array.from({ length: 9 }, (_, i) => <P key={i} x={3 + i * 4} y={8} w={2} fill={i < 4 ? "currentColor" : RIM} o={i < 4 ? 0.7 : 1} />)}
      {[3, 15, 27, 35].map((x, i) => <P key={x} x={x} y={6} w={2} h={1} fill={i < 2 ? "currentColor" : DIM} o={0.5} />)}
      <g className="ws-a ws-walk"><P x={18} y={5} w={2} h={2} /><P x={18} y={7} w={2} fill="#e8eaf6" /></g>
    </Frame>
  );
}

/** A D flip-flop: the clock scrolls past and Q toggles. */
function Academy() {
  return (
    <Frame>
      <P x={14} y={2} w={10} h={12} fill={RIM} />
      <P x={15} y={4} w={2} o={0.6} /><P x={21} y={4} w={2} o={0.6} />
      <P x={11} y={4} w={3} fill={DIM} /><P x={24} y={4} w={4} />
      <svg x={0} y={40} width={56} height={16} viewBox="0 0 56 16" overflow="hidden">
        <polyline points="0,14 8,14 8,2 16,2 16,14 24,14 24,2 32,2 32,14 40,14 40,2 48,2 48,14 56,14 56,2 64,2 64,14 72,14" fill="none"
                  stroke={DIM} strokeWidth={2} className="ws-a ws-scroll" />
      </svg>
      <P x={29} y={4} w={6} className="ws-a ws-blink-slow" />
      <P x={29} y={7} w={6} fill={DIM} o={0.4} />
    </Frame>
  );
}

/** Four LEDs counting in binary. */
function Lab() {
  return (
    <Frame>
      <P x={3} y={3} w={34} h={10} fill={RIM} o={0.7} />
      {[0, 1, 2, 3].map((bit) => (
        <g key={bit}>
          <P x={6 + (3 - bit) * 8} y={6} w={4} h={4} fill={RIM} />
          <P x={6 + (3 - bit) * 8} y={6} w={4} h={4} className="ws-a ws-count" o={bit === 0 || bit === 2 ? 1 : 0.15}
             style={{ animationDuration: `${0.5 * 2 ** (bit + 1)}s` }} />
        </g>
      ))}
    </Frame>
  );
}

/** An answer's lines, then its citations pop in. */
function Ask() {
  return (
    <Frame>
      <P x={2} y={2} w={22} fill={DIM} o={0.7} /><P x={2} y={5} w={26} fill={DIM} o={0.7} /><P x={2} y={8} w={17} fill={DIM} o={0.7} />
      {[0, 1].map((i) => (
        <g key={i} className="ws-a ws-pop" style={{ animationDelay: `${0.25 + i * 0.25}s` }}>
          <P x={20 + i * 6} y={7} w={5} h={3} o={0.25} /><P x={21 + i * 6} y={8} w={3} />
        </g>
      ))}
      <P x={2} y={12} w={14} fill={RIM} />
    </Frame>
  );
}

/** Segments lit to the solved ratio, lighting up in turn. */
function Arena({ progress }: { progress: number | null }) {
  const lit = Math.round((progress ?? 0.35) * 12);
  return (
    <Frame>
      {Array.from({ length: 12 }, (_, i) => (
        <P key={i} x={3 + i * 3} y={6} w={2} h={4} fill={i < lit ? "currentColor" : RIM}
           className={i < lit ? "ws-a ws-fill" : undefined} style={i < lit ? { animationDelay: `${i * 0.06}s` } : undefined} />
      ))}
      <P x={3} y={12} w={8} fill={DIM} o={0.6} />
    </Frame>
  );
}

/** A badge; a shine sweeps across it. */
function Skills() {
  return (
    <Frame>
      <clipPath id="ws-badge"><path d="M60 8 H100 V36 L80 52 L60 36 Z" /></clipPath>
      <path d="M60 8 H100 V36 L80 52 L60 36 Z" fill={RIM} />
      <path d="M66 14 H94 V34 L80 45 L66 34 Z" fill="currentColor" opacity={0.35} />
      <P x={18} y={6} w={4} h={3} />
      <g clipPath="url(#ws-badge)"><rect x={40} y={0} width={10} height={64} fill="#fff" className="ws-a ws-shine" transform="skewX(-20)" /></g>
    </Frame>
  );
}

/** Blocks stacking into a library. */
function Ip() {
  return (
    <Frame>
      <P x={8} y={13} w={24} fill={RIM} />
      {[[10, 9, 9], [20, 9, 9], [14, 5, 11]].map(([x, y, w], i) => (
        <g key={i} className="ws-a ws-drop" style={{ animationDelay: `${i * 0.15}s` }}>
          <P x={x} y={y} w={w} h={4} fill={RIM} /><P x={x + 1} y={y + 1} w={w - 2} h={2} o={0.55 + i * 0.15} />
        </g>
      ))}
    </Frame>
  );
}

/** A check run: each step ticks green in turn. */
function Checks() {
  return (
    <Frame>
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <P x={10} y={3 + i * 4} w={[16, 12, 20][i]} fill={DIM} o={0.6} />
          <g className="ws-a ws-pop" style={{ animationDelay: `${0.15 + i * 0.25}s` }}>
            <P x={4} y={4 + i * 4} /><P x={5} y={5 + i * 4} /><P x={6} y={3 + i * 4} h={2} />
          </g>
        </g>
      ))}
    </Frame>
  );
}

export function Vignette({ id, progress }: { id: WorkspaceId; progress: number | null }) {
  switch (id) {
    case "sandbox": return <Sandbox />;
    case "studio": return <Studio />;
    case "storm": return <Storm />;
    case "path": return <Path />;
    case "academy": return <Academy />;
    case "lab": return <Lab />;
    case "ask": return <Ask />;
    case "arena": return <Arena progress={progress} />;
    case "skills": return <Skills />;
    case "ip": return <Ip />;
    case "checks": return <Checks />;
  }
}
