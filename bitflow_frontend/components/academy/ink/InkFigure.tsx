"use client";
/**
 * components/academy/ink/InkFigure.tsx — an Inkworks 3D drawing in a chapter (lib/academy/ink.ts).
 *
 * Until the reader opens it, the chapter shows a flat schematic and every phase in words, so nothing
 * waits on WebGL or a 1.5 MB download. "Open the 3D drawing" mounts the drawing (public/ink, framed
 * same-site only, next.config.js): play, pause, step one phase, scrub the cycle, turn the model.
 * Scrolled out of view it pauses, and carries on when it comes back if it was running. If it can't
 * start (no WebGL, or nothing after 10 s), the words come back with a note saying so.
 * Paper is the kit's own look; Blueprint suits the dark page. The choice is remembered per browser.
 */
import { useEffect, useRef, useState } from "react";
import { AnimCard, btn, chip, INK, LINE, ON, BUS, WARN } from "../anim/Player";
import PixelLoader from "@/components/pixel/PixelLoader";
import { INK_FIGURES, inkSrc, type InkFigureData, type InkId } from "@/lib/academy/ink";

type Theme = "paper" | "blueprint";
const THEME_KEY = "bitflow_ink_theme";
const DEFAULT_THEME: Theme = "paper";

interface SheetHandle { state: { playing: boolean }; setPlaying: (p: boolean) => void }
function sheetOf(f: HTMLIFrameElement | null): SheetHandle | undefined {
  try { return (f?.contentWindow as (Window & { __sheet?: SheetHandle }) | null)?.__sheet; } catch { return undefined; }
}
function webglWorks(): boolean {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; }
}

export default function InkFigure({ id }: { id: InkId }) {
  const fig = INK_FIGURES[id];
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [theme, setTheme] = useState<Theme>(DEFAULT_THEME);
  const frame = useRef<HTMLIFrameElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const openBtn = useRef<HTMLButtonElement>(null);
  const reopenFocus = useRef(false);

  useEffect(() => {
    try { const t = localStorage.getItem(THEME_KEY); if (t === "paper" || t === "blueprint") setTheme(t); } catch { /* storage blocked: default look */ }
  }, []);

  // The drawing is ready when its page has built the model (window.__sheet); give up after 10 s.
  useEffect(() => {
    if (!open) return;
    setReady(false);
    const t0 = Date.now();
    const timer = window.setInterval(() => {
      if (sheetOf(frame.current)) { setReady(true); window.clearInterval(timer); }
      else if (Date.now() - t0 > 10_000) { window.clearInterval(timer); setFailed(true); setOpen(false); }
    }, 200);
    return () => window.clearInterval(timer);
  }, [open, theme]);

  // Out of view: pause. Back in view: carry on, if it was running when it left.
  useEffect(() => {
    if (!open || !ready || !wrap.current) return;
    let resume = false;
    const io = new IntersectionObserver(([e]) => {
      const s = sheetOf(frame.current);
      if (!s) return;
      if (!e.isIntersecting) { if (s.state.playing) { resume = true; s.setPlaying(false); } }
      else if (resume) { resume = false; s.setPlaying(true); }
    });
    io.observe(wrap.current);
    return () => io.disconnect();
  }, [open, ready]);

  useEffect(() => {
    if (!open && reopenFocus.current) { reopenFocus.current = false; openBtn.current?.focus(); }
  }, [open]);

  const start = () => {
    if (!webglWorks()) { setFailed(true); return; }
    setFailed(false);
    setOpen(true);
  };
  const close = () => { reopenFocus.current = true; setOpen(false); };
  const pick = (t: Theme) => {
    setTheme(t);
    try { localStorage.setItem(THEME_KEY, t); } catch { /* not remembered */ }
  };

  return (
    <AnimCard title={fig.title} hint={fig.hint}>
      <div data-ink={id} data-ink-state={open ? (ready ? "ready" : "loading") : failed ? "failed" : "closed"}>
        {open ? (
          <div ref={wrap} className="space-y-3">
            <div className="relative -mx-4 h-[740px] overflow-hidden border-y border-rim sm:mx-0 sm:h-[540px] sm:rounded-lg sm:border">
              <iframe
                ref={frame}
                key={theme}
                src={inkSrc(fig, theme)}
                title={fig.frameTitle}
                className="absolute inset-0 h-full w-full"
                onError={() => { setFailed(true); setOpen(false); }}
              />
              {!ready && (
                <div className="absolute inset-0 grid place-items-center bg-pit/85">
                  <PixelLoader label="Drawing the parts…" />
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div role="group" aria-label="Drawing style" className="flex gap-2">
                <button type="button" className={chip(theme === "paper")} aria-pressed={theme === "paper"} onClick={() => pick("paper")}>Paper</button>
                <button type="button" className={chip(theme === "blueprint")} aria-pressed={theme === "blueprint"} onClick={() => pick("blueprint")}>Blueprint</button>
              </div>
              <button type="button" className={btn} onClick={close}>Close the drawing</button>
            </div>
            <p className="text-[13px] text-ghost">
              In the drawing, Space plays or pauses and the arrow keys step one phase. Drag the model to turn it.
            </p>
            <details className="text-[14px] text-pale">
              <summary className="cursor-pointer text-ghost hover:text-bright">Every phase in words</summary>
              <PhaseList fig={fig} />
            </details>
          </div>
        ) : (
          <div className="space-y-4">
            <Diagram id={id} />
            <PhaseList fig={fig} />
            {failed && (
              <p role="status" className="text-[13px] text-warn">
                The 3D drawing couldn&apos;t start in this browser, so the steps above are in words instead.
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <button ref={openBtn} type="button" onClick={start}
                className="inline-flex min-h-[44px] items-center rounded-lg bg-phosphor px-5 text-[14px] font-semibold text-void hover:bg-phosphor-glow">
                {failed ? "Try the 3D drawing again" : "Open the 3D drawing"}
              </button>
              <span className="text-[13px] text-ghost">Play, pause, step through each phase, or drag through the cycle.</span>
            </div>
          </div>
        )}
      </div>
    </AnimCard>
  );
}

function PhaseList({ fig }: { fig: InkFigureData }) {
  return (
    <ol className="mt-2 space-y-2">
      {fig.phases.map((p, i) => (
        <li key={p.name} className="flex gap-3 text-[14px] leading-relaxed text-pale">
          <span className="shrink-0 font-mono text-[12px] leading-6 text-dim">{i + 1}</span>
          <span><span className="font-semibold text-bright">{p.name}.</span> {p.text}</span>
        </li>
      ))}
    </ol>
  );
}

/** A flat schematic of each mechanism: what the 3D drawing shows, without WebGL. */
function Diagram({ id }: { id: InkId }) {
  const t = { fill: INK, fontSize: 11, fontFamily: "inherit" } as const;
  const w = { stroke: LINE, strokeWidth: 2, fill: "none" } as const;
  if (id === "ink-cmos-inverter") {
    return (
      <svg viewBox="0 0 360 210" className="w-full max-w-md" role="img" aria-label="Schematic: a PMOS transistor from VDD to the output, an NMOS from the output to ground, both gates on the input, and a load on the output">
        <path d="M150 18h80M190 18v32M190 80v52M190 162v30M150 192h80" {...w} />
        <path d="M200 50v30M200 132v30M190 50h10M190 80h10M190 132h10M190 162h10" {...w} />
        <path d="M184 50v30M184 132v30" stroke={WARN} strokeWidth={2.5} />
        <circle cx={178} cy={65} r={4} {...w} />
        <path d="M60 106h60M120 65v82M120 65h54M120 147h64" {...w} />
        <path d="M190 106h100M290 106v24M276 130h28M276 138h28M290 138v24M280 162h20" {...w} />
        <text x={152} y={12} {...t}>VDD</text><text x={152} y={206} {...t}>GND</text>
        <text x={210} y={68} {...t}>PMOS</text><text x={210} y={150} {...t}>NMOS</text>
        <text x={30} y={110} {...t}>in</text><text x={240} y={100} {...t} fill={ON}>out</text><text x={310} y={138} {...t}>load</text>
      </svg>
    );
  }
  if (id === "ink-dram-cell") {
    return (
      <svg viewBox="0 0 360 210" className="w-full max-w-md" role="img" aria-label="Schematic: a bit line on the left, an access transistor whose gate is the word line, and a storage capacitor to ground; a sense amplifier at the bottom of the bit line">
        <path d="M60 20v150" stroke={BUS} strokeWidth={3} />
        <path d="M60 90h90M180 90h60M240 90v30M226 120h28M226 128h28M240 128v30M230 158h20" {...w} />
        <path d="M150 80v20M180 80v20M150 80h30" {...w} />
        <path d="M120 60h90" stroke={WARN} strokeWidth={2.5} /><path d="M165 60v20" stroke={WARN} strokeWidth={2.5} />
        <path d="M45 172h30l-15 22z" {...w} />
        <text x={70} y={30} {...t} fill={BUS}>bit line</text><text x={214} y={56} {...t} fill={WARN}>word line</text>
        <text x={262} y={128} {...t}>storage capacitor</text><text x={84} y={190} {...t}>sense amplifier</text>
      </svg>
    );
  }
  if (id === "ink-master-slave") {
    return (
      <svg viewBox="0 0 360 150" className="w-full max-w-md" role="img" aria-label="Schematic: D into a master latch, the master into a slave latch, the slave to Q; the slave is clocked directly and the master through an inverter">
        {[0, 1].map((i) => (
          <g key={i}>
            <rect x={90 + i * 110} y={34} width={60} height={56} rx={3} {...w} />
            <text x={96 + i * 110} y={58} {...t}>D</text><text x={134 + i * 110} y={58} {...t}>Q</text><text x={96 + i * 110} y={82} {...t}>EN</text>
          </g>
        ))}
        <path d="M30 54h60M150 54h50M260 54h60" {...w} />
        <path d="M120 90v18M230 90v28M60 118h170" stroke={WARN} strokeWidth={2} />
        <circle cx={120} cy={112} r={4} stroke={WARN} strokeWidth={2} fill="none" />
        <text x={14} y={58} {...t}>D</text><text x={326} y={58} {...t} fill={ON}>Q</text>
        <text x={98} y={28} {...t}>master</text><text x={212} y={28} {...t}>slave</text><text x={22} y={122} {...t} fill={WARN}>clock</text>
      </svg>
    );
  }
  if (id === "ink-ripple-counter") {
    return (
      <svg viewBox="0 0 360 150" className="w-full max-w-md" role="img" aria-label="Schematic: four toggle flip-flops in a row; the clock goes to the first only, and each Q goes to the next flip-flop's clock">
        {[0, 1, 2, 3].map((i) => (
          <g key={i}>
            <rect x={42 + i * 76} y={36} width={46} height={52} rx={3} {...w} />
            <text x={48 + i * 76} y={60} {...t}>T</text><text x={72 + i * 76} y={60} {...t}>Q</text>
            <text x={50 + i * 76} y={104} {...t} fill={ON}>Q{i}</text>
            {i < 3 && <path d={`M${88 + i * 76} 72h10v40h44v-24`} stroke={WARN} strokeWidth={2} fill="none" />}
          </g>
        ))}
        <path d="M14 112h51v-24" stroke={WARN} strokeWidth={2} fill="none" />
        <text x={6} y={128} {...t} fill={WARN}>clock</text><text x={40} y={22} {...t}>each toggles when the output before it falls</text>
      </svg>
    );
  }
  if (id === "ink-cmos-nand") {
    return (
      <svg viewBox="0 0 360 230" className="w-full max-w-md" role="img" aria-label="Schematic: two PMOS transistors side by side from VDD to the output, two NMOS in series from the output to ground, and a load capacitor on the output">
        <path d="M80 18h200M120 18v80M200 18v80M120 98h170M160 98v116M100 214h204M290 98v30M276 128h28M276 136h28M290 136v78" {...w} />
        <path d="M112 40v32M192 40v32M152 122v30M152 166v30" stroke={WARN} strokeWidth={2.5} />
        <circle cx={106} cy={56} r={4} {...w} /><circle cx={186} cy={56} r={4} {...w} />
        <text x={84} y={14} {...t}>VDD</text><text x={84} y={228} {...t}>GND</text>
        <text x={86} y={60} {...t}>A</text><text x={166} y={60} {...t}>B</text>
        <text x={138} y={141} {...t}>A</text><text x={138} y={185} {...t}>B</text>
        <text x={230} y={92} {...t} fill={ON}>out</text><text x={310} y={136} {...t}>load</text>
        <text x={172} y={164} {...t} fill={WARN}>in series</text><text x={214} y={60} {...t} fill={WARN}>side by side</text>
      </svg>
    );
  }
  // ink-shift-register
  return (
    <svg viewBox="0 0 360 150" className="w-full max-w-md" role="img" aria-label="Schematic: four D flip-flops in a row, each Q wired to the next D, all clocked by one line">
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <rect x={42 + i * 72} y={36} width={46} height={52} rx={3} {...w} />
          <text x={47 + i * 72} y={60} {...t}>D</text><text x={72 + i * 72} y={60} {...t}>Q</text>
          <path d={`M${65 + i * 72} 88v22`} stroke={WARN} strokeWidth={2} />
        </g>
      ))}
      <path d="M14 62h28M88 62h26M160 62h26M232 62h26M304 62h40" {...w} />
      <path d="M40 110h260" stroke={WARN} strokeWidth={2} />
      <text x={6} y={52} {...t}>in</text><text x={322} y={52} {...t}>out</text><text x={304} y={114} {...t} fill={WARN}>clock</text>
    </svg>
  );
}
