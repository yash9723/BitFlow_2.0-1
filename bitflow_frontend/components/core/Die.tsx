"use client";
/**
 * components/core/Die.tsx — the processor of /core as a chip seen from above: one block per part. A software block is
 * hatched and empty. A block running a learner's hardware shows its real standard cells, one mark per gate and
 * flip-flop of the synthesised netlist, laid in rows, and glows with how much it's working. Each block is a switch.
 */
import { useEffect, useRef } from "react";
import type { BoardNetlist } from "@/lib/gate-sim";
import type { Hardware } from "@/lib/core/worker";
import { PARTS } from "@/lib/core/machine";

/** Width of a cell in row heights, and its colour: registers amber, multiplexers blue, XORs pink, the rest green. */
const cellOf = (type: string): [width: number, colour: string] =>
  /DFF/.test(type) ? [2.6, "#ffb547"] : /MUX/.test(type) ? [1.7, "#4db8ff"] : /XN?OR/.test(type) ? [1.7, "#ff6bcb"] : /NOT|BUF/.test(type) ? [0.7, "#0fae63"] : [1.1, "#00e87a"];

function Cells({ net }: { net: BoardNetlist }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current, g = el?.getContext("2d");
    if (!el || !g) return;
    let raf = 0;
    const paint = () => {
      const { width: W, height: H } = el.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      if (!W || !H) return;
      el.width = Math.round(W * dpr); el.height = Math.round(H * dpr);
      g.scale(dpr, dpr);
      // The row height at which every cell just fits: rows * width = the cells' total length.
      const cells = net.cells.map((c) => cellOf(c.type)), total = cells.reduce((n, [w]) => n + w, 0);
      const h = Math.sqrt((W * H * 0.94) / total), still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let i = 0, x = 0, y = 0;
      const t0 = performance.now(), ms = 900;
      const step = (now: number) => {                      // placed row by row, like a placer would
        const upto = still ? cells.length : Math.ceil(cells.length * (1 - (1 - Math.min(1, (now - t0) / ms)) ** 3));
        for (; i < upto; i++) {
          const [w, colour] = cells[i];
          if (x + w * h > W) { x = 0; y += h; }
          g.globalAlpha = 0.4 + ((i * 7919) % 97) / 240;
          g.fillStyle = colour;
          g.fillRect(x, y, Math.max(0.6, w * h - 0.7), Math.max(0.6, h - 0.9));
          x += w * h;
        }
        if (i < cells.length) raf = requestAnimationFrame(step);
      };
      step(t0);
    };
    paint();
    const size = new ResizeObserver(() => { cancelAnimationFrame(raf); paint(); });
    size.observe(el);
    return () => { cancelAnimationFrame(raf); size.disconnect(); };
  }, [net]);
  return <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 h-full w-full" />;
}

const PLACE: Record<Hardware, string> = {
  regfile: "col-span-6 row-span-6", alu: "col-span-6 row-span-4",
  branch: "col-span-6 row-span-1 sm:col-span-3 sm:row-span-2", immgen: "col-span-6 row-span-1 sm:col-span-3 sm:row-span-2", cpu: "col-span-12 row-span-8",
};
const HATCH = "bg-[repeating-linear-gradient(135deg,rgba(255,255,255,.045)_0_1px,transparent_1px_7px)]";

export default function Die({ nets, using, mine, glow, onToggle, busyPart }: {
  nets: Partial<Record<Hardware, BoardNetlist>>; using: Hardware[]; mine: Hardware[]; busyPart: Hardware | null;
  /** Written 20 times a second by the page: how much each block works, 0 to 1. */
  glow: React.MutableRefObject<Partial<Record<Hardware, HTMLElement | null>>>;
  onToggle: (part: Hardware) => void;
}) {
  const whole = using.includes("cpu");
  const block = (part: Hardware, label: string) => {
    const on = using.includes(part), have = mine.includes(part), net = nets[part];
    return (
      <button key={part} type="button" disabled={!have} aria-pressed={on} onClick={() => onToggle(part)}
              className={`group relative min-h-0 overflow-hidden rounded-[3px] border text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor ${PLACE[part]}
                ${on ? "border-white/25 bg-[#080b0a]" : have ? `border-phosphor/60 ${HATCH}` : `border-white/15 ${HATCH}`}`}>
        {on && net && <Cells net={net} />}
        <span ref={(el) => { glow.current[part] = el; }} aria-hidden="true" className="absolute inset-0 bg-white opacity-0" />
        <span className={`absolute left-1 top-1 rounded-[2px] px-1.5 text-[12px] sm:left-1.5 sm:top-1.5 sm:py-0.5 leading-tight sm:text-[13px] ${on ? "bg-[#080b0a]/90" : ""}`}>
          <span className="block font-semibold text-white">{label}</span>
          <span className={`block text-[11px] sm:text-[12px] ${on || have ? "text-[#00e87a]" : "text-[#a3a9b8]"}`}>
            {busyPart === part ? "building…" : on && net ? `yours, ${net.cells.length.toLocaleString("en-US")} cells` : have ? "yours is ready" : "software"}
          </span>
        </span>
      </button>
    );
  };
  return (
    <div data-theme="dark" className="rounded-xl bg-[#14171c] p-3 shadow-[0_18px_40px_-20px_rgba(0,0,0,.8)] sm:p-4">
      <div className="relative rounded-[4px] bg-[#0b0d10] p-3.5">
        {/* bond pads round the edge */}
        {["left-3 right-3 top-1 h-1.5 flex-row", "left-3 right-3 bottom-1 h-1.5 flex-row", "top-3 bottom-3 left-1 w-1.5 flex-col", "top-3 bottom-3 right-1 w-1.5 flex-col"].map((side) => (
          <span key={side} aria-hidden="true" className={`absolute flex justify-between ${side}`}>
            {Array.from({ length: 16 }, (_, i) => <i key={i} className="block h-1.5 w-1.5 rounded-[1px] bg-[#b98a3a]" />)}
          </span>
        ))}
        <div className="grid h-[340px] grid-cols-12 grid-rows-8 gap-1.5 sm:h-[400px]">
          {whole ? block("cpu", "Your CPU") : (
            <>
              {block("regfile", "Registers")}
              {block("alu", "ALU")}
              {PARTS.filter((p) => p.name === "branch" || p.name === "immgen").map((p) => block(p.name, p.label))}
              <div className={`relative col-span-12 row-span-2 rounded-[3px] border border-white/15 ${HATCH}`}>
                <span className="absolute left-1.5 top-1.5 px-1.5 py-0.5 text-[12px] leading-tight sm:text-[13px]">
                  <span className="block font-semibold text-white">Control and program counter</span>
                  <span className="block text-[11px] text-[#a3a9b8] sm:text-[12px]">software until you finish step 6</span>
                </span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
