"use client";
/**
 * components/fab/MakeIt.tsx — the first part of /fab: a slice of a real chip, made step by step (lib/fab/recipe.ts). Drag the line on the picture from above and the slice there
 * is made again at once. It opens on the finished chip and only moves when told to.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MATTER, STAGE, drawAbove, drawSlice, frameOf, matterAt, place, viewFor, type Box, type Frame, type View } from "@/lib/fab/draw";
import { fabFilm } from "@/lib/fab/film";
import { FLOOR, SURFACE, type Matter } from "@/lib/fab/grow";
import { keptPieces } from "@/lib/fab/carry";
import { masksAlong, type Piece } from "@/lib/fab/piece";
import { RECIPE, make, type Part } from "@/lib/fab/recipe";
import { H, W } from "@/lib/reveal/draw";
import { record, videoKind } from "@/lib/reveal/record";

const FOCUS = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor";
const BUTTON = `rounded-md border border-rim px-3 py-1.5 text-small text-pale transition-colors hover:border-ghost hover:text-bright disabled:opacity-40 ${FOCUS}`;
const LAST = RECIPE.length, PART: Record<Part, string> = { transistors: "The transistors, made once", contacts: "Contacts and the first wires", wiring: "The metals, one after another", finish: "Finished" };
const PACE: Record<Part, number> = { transistors: 2600, contacts: 1700, wiring: 620, finish: 1000 };
type Cut = { axis: "h" | "v"; at: number };
/** A line on our own piece that meets every layer. */
const BEST: Cut = { axis: "v", at: 7.12 }, /** Both kinds of transistor are near this place on it. */ BOTH = 4.45;

/** A canvas that's as sharp as the screen, and calls back whenever its size changes. */
function useCanvas(draw: (g: CanvasRenderingContext2D, b: Box) => void) {
  const ref = useRef<HTMLCanvasElement>(null), latest = useRef(draw); latest.current = draw;
  const paint = useCallback(() => { const el = ref.current; if (!el || !el.clientWidth) return; const d = Math.min(2, window.devicePixelRatio || 1), w = Math.round(el.clientWidth * d), h = Math.round(el.clientHeight * d); if (el.width !== w || el.height !== h) { el.width = w; el.height = h; } latest.current(el.getContext("2d")!, { x: 0, y: 0, w, h }); }, []);
  useEffect(() => { const ro = new ResizeObserver(paint); if (ref.current) ro.observe(ref.current); return () => ro.disconnect(); }, [paint]);
  return [ref, paint] as const;
}

export default function MakeIt({ piece: first }: { piece: Piece }) {
  const [piece, setPiece] = useState(first), [cut, setCut] = useState<Cut>(BEST), [n, setN] = useState(LAST), [playing, setPlaying] = useState(false), [over, setOver] = useState<{ x: number; y: number; name: string; thick: number } | null>(null), [mine, setMine] = useState<Piece[]>([]), [which, setWhich] = useState(-1), told = useRef(false);
  const wide = cut.axis === "h" ? piece.w : piece.h, deep = cut.axis === "h" ? piece.h : piece.w, mid = piece === first && cut.axis === "v" ? BOTH : wide / 2;
  // Every step of this slice at once: it takes a few milliseconds.
  const frames = useMemo(() => { const list: Frame[] = []; const w = make(masksAlong(piece, cut.axis, cut.at), 0, wide, RECIPE, (_, w) => list.push(frameOf(w.x, w.copy()))); list.unshift(frameOf([0, wide], [[{ m: "si", lo: FLOOR, hi: SURFACE }]])); void w; return list; }, [piece, cut, wide]);

  // A chip somebody brought along from their own layout (lib/fab/carry.ts).
  const swap = (p: Piece, i: number) => { cam.current = null; setPiece(p); setWhich(i); setCut(p === first ? BEST : { axis: "h", at: p.h / 2 }); };
  useEffect(() => { const l = keptPieces(); setMine(l); if (l.length && window.location.hash === "#mine") swap(l[0], 0); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (!playing) return; if (n >= LAST) { setPlaying(false); return; } const go = setTimeout(() => setN((v) => Math.min(LAST, v + 1)), n ? PACE[RECIPE[n - 1].part] : 900); return () => clearTimeout(go); }, [playing, n]);
  // Counted once, when someone has gone from the start to the end (a number a day, nothing else).
  const began = useRef(false); useEffect(() => { if (n <= 1) began.current = true; if (n === LAST && began.current && !told.current) { told.current = true; navigator.sendBeacon?.("/api/core/event?name=fab-made"); } }, [n]);

  // ── The slice ──
  const cam = useRef<View | null>(null), from = useRef({ frame: frames[n], at: 0, n }), raf = useRef(0), boxOf = useRef<Box>({ x: 0, y: 0, w: 1, h: 1 });
  const [stage, paint] = useCanvas((g, b) => {
    const want = viewFor(frames[n].top, wide, b, mid); if (boxOf.current.w / boxOf.current.h !== b.w / b.h) cam.current = want; boxOf.current = b; const v = cam.current ?? want, k = Math.min(1, (performance.now() - from.current.at) / 220); cam.current = v;
    g.fillStyle = STAGE; g.fillRect(0, 0, b.w, b.h); if (k < 1) drawSlice(g, from.current.frame, v, b); drawSlice(g, frames[n], v, b, k);
    const px = place(v, b).k, d = b.w / (stage.current?.clientWidth || 1), len = v.wide > 6 ? 1 : 0.5; g.fillStyle = "rgba(5,8,11,.72)"; g.fillRect(b.w - len * px - 84 * d, b.h - 34 * d, len * px + 72 * d, 24 * d); g.fillStyle = "#e8eaf6"; g.fillRect(b.w - len * px - 20 * d, b.h - 23 * d, len * px, 2 * d); g.font = `${12 * d}px ui-monospace, Consolas, monospace`; g.textBaseline = "middle"; g.textAlign = "right"; g.fillText(`${len} µm`, b.w - len * px - 28 * d, b.h - 21 * d); g.textAlign = "left";
  });
  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches, moved = from.current.n !== n; const old = moved ? frames[from.current.n] : frames[n]; from.current = { frame: old, at: moved && !calm ? performance.now() : -1e9, n }; let last = performance.now();
    const go = (now: number) => {
      const want = viewFor(frames[n].top, wide, boxOf.current, mid), v = cam.current, k = calm || !v ? 1 : 1 - Math.exp(-(now - last) / 110); last = now; cam.current = v ? { mid: v.mid + (want.mid - v.mid) * k, wide: v.wide + (want.wide - v.wide) * k, low: v.low + (want.low - v.low) * k } : want; paint();
      if (now - from.current.at < 240 || Math.abs(cam.current.wide - want.wide) > 0.002 || Math.abs(cam.current.low - want.low) > 0.001) raf.current = requestAnimationFrame(go);
    };
    raf.current = requestAnimationFrame(go); return () => cancelAnimationFrame(raf.current);
  }, [frames, n, wide, mid, paint, stage]);
  const look = (e: React.PointerEvent) => { const el = stage.current, v = cam.current; if (!el || !v) return; const r = el.getBoundingClientRect(), d = el.width / r.width, s = matterAt(frames[n], v, boxOf.current, (e.clientX - r.left) * d, (e.clientY - r.top) * d); setOver(s && { x: e.clientX - r.left, y: e.clientY - r.top, name: MATTER[s.m].name, thick: s.hi - s.lo }); };

  // ── From above ──
  const [above, paintAbove] = useCanvas((g, b) => {
    drawAbove(g, piece, b); const d = b.w / (above.current?.clientWidth || 1), p = cut.at / deep; g.fillStyle = "#ffffff"; if (cut.axis === "h") g.fillRect(0, b.h * (1 - p) - d, b.w, 2 * d); else g.fillRect(b.w * p - d, 0, 2 * d, b.h);
  });
  useEffect(paintAbove, [piece, cut, paintAbove]);
  const drag = (e: React.PointerEvent) => { if (e.type === "pointermove" && !(e.buttons & 1)) return; const r = e.currentTarget.getBoundingClientRect(); if (e.type === "pointerdown") e.currentTarget.setPointerCapture(e.pointerId); const p = cut.axis === "h" ? 1 - (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width; setCut({ ...cut, at: Math.min(deep - 0.05, Math.max(0.05, p * deep)) }); };
  const turn = (axis: Cut["axis"]) => { if (axis !== cut.axis) { cam.current = null; setCut({ axis, at: Math.min(cut.at, (axis === "h" ? piece.h : piece.w) - 0.05) }); } };

  // ── A video ──
  const film = useRef<HTMLCanvasElement>(null), stop = useRef<AbortController | null>(null), [t, setT] = useState<number | null>(null), [file, setFile] = useState<{ url: string; ext: string } | null>(null), [failed, setFailed] = useState<string | null>(null);
  useEffect(() => () => stop.current?.abort(), []); useEffect(() => () => { if (file) URL.revokeObjectURL(file.url); }, [file]);
  const video = async () => {
    const ac = new AbortController(); stop.current?.abort(); stop.current = ac; setFailed(null); setFile(null); setT(0); setPlaying(false);
    try { if (!videoKind()) throw new Error("This browser can't save video. Chrome, Edge, Firefox and Safari can."); const css = getComputedStyle(document.body); await document.fonts?.ready; const f = fabFilm({ frames, wide, mid, name: piece.name, fonts: { sans: css.getPropertyValue("--font-inter").trim() || "Inter, sans-serif", mono: "ui-monospace, Consolas, monospace" } }), { blob, ext } = await record(film.current!, f, setT, ac.signal); setFile({ url: URL.createObjectURL(blob), ext }); }
    catch (e) { if (!ac.signal.aborted) setFailed(e instanceof Error ? e.message : String(e)); } finally { if (!ac.signal.aborted) setT(null); }
  };

  const s = n ? RECIPE[n - 1] : null, here = useMemo(() => { const seen = new Set<Matter>(); for (const p of frames[n].cols) for (const q of p) seen.add(q.m); return (Object.keys(MATTER) as Matter[]).filter((m) => seen.has(m)); }, [frames, n]);
  const go = (to: number) => { setPlaying(false); setN(Math.min(LAST, Math.max(0, to))); };
  return (
    <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,8fr)_minmax(0,4fr)]">
      <div className="min-w-0">
        <div className="relative overflow-hidden rounded-xl border border-rim" style={{ background: STAGE }}>
          <canvas ref={stage} role="img" aria-label={`A slice through ${piece.name} after step ${n} of ${LAST}: ${s?.title ?? "a bare wafer"}`} onPointerMove={look} onPointerLeave={() => setOver(null)} className="block aspect-[14/9] w-full" />
          {over && <p aria-hidden className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md border border-rim bg-pit px-2 py-1 text-small text-bright" style={{ left: Math.max(90, over.x), top: Math.max(36, over.y - 10) }}>{over.name}{over.thick < 1.1 && <span className="ml-2 font-mono text-ghost">{over.thick < 0.02 ? `${Math.round(over.thick * 1000)} nm` : `${over.thick.toFixed(2)} µm`}</span>}</p>}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => { if (n >= LAST) setN(0); setPlaying(!playing); }} className={`rounded-md bg-phosphor px-4 py-1.5 text-body font-semibold text-void transition-colors hover:bg-phosphor-glow ${FOCUS}`}>{playing ? "Stop" : n >= LAST ? "Start from a bare wafer" : "Go on"}</button>
          <button type="button" className={BUTTON} disabled={n === 0} onClick={() => go(n - 1)}>One step back</button>
          <button type="button" className={BUTTON} disabled={n === LAST} onClick={() => go(n + 1)}>One step on</button>
          <button type="button" className={BUTTON} disabled={t !== null} onClick={video}>{t !== null ? "Recording…" : "Make a video"}</button>
          {file && <a href={file.url} download={`fab.${file.ext}`} className={`text-small text-pale underline decoration-rim underline-offset-4 hover:text-bright ${FOCUS}`}>Download the video</a>}
          {failed && <p role="alert" className="basis-full text-small text-danger">{failed}</p>}
        </div>
        <label className="mt-4 block text-small text-ghost">Step {n} of {LAST}<input type="range" min={0} max={LAST} value={n} onChange={(e) => go(Number(e.target.value))} aria-valuetext={`Step ${n}: ${s?.title ?? "a bare wafer"}`} className={`mt-2 block w-full accent-[rgb(var(--bf-phosphor))] ${FOCUS}`} /></label>
        <div className={t === null ? "hidden" : "mt-4"}><canvas ref={film} width={W} height={H} role="img" aria-label="The video being recorded" className="aspect-video w-full max-w-[560px] rounded-lg border border-rim" /><p className="mt-2 text-small text-ghost">About twenty seconds. Keep this tab in view.</p></div>
      </div>

      <div className="min-w-0 space-y-8">
        <div aria-live={playing ? "off" : "polite"} className="lg:min-h-[215px]">
          <p className="text-small text-phosphor">{s ? PART[s.part] : "The start"}</p>
          <h3 className="mt-2 text-lead font-semibold text-balance text-bright">{s?.title ?? "A bare silicon wafer"}</h3>
          <p className="mt-3 max-w-[60ch] text-body text-pretty text-pale">{s?.say ?? "Pure silicon, polished like a mirror. Nothing on it yet."}</p>
          {s?.mask && <p className="mt-3 text-small text-ghost">Mask <span className="font-mono text-pale">{s.mask}</span> in SkyWater&apos;s list</p>}
        </div>
        <div>
          <h3 className="text-body font-semibold text-bright">Where to cut</h3>
          <p className="mt-1 text-small text-pretty text-ghost">A piece of {piece.name} from above. Drag the white line, and the slice there gets made.</p>
          <canvas ref={above} onPointerDown={drag} onPointerMove={drag} role="img" aria-label={`${piece.name} from above, with a line where it's cut`} className="mt-3 block w-full cursor-crosshair touch-none rounded-lg border border-rim" style={{ aspectRatio: `${piece.w} / ${piece.h}` }} />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" aria-pressed={cut.axis === "h"} className={`${BUTTON} aria-pressed:border-phosphor aria-pressed:text-bright`} onClick={() => turn("h")}>Across</button>
            <button type="button" aria-pressed={cut.axis === "v"} className={`${BUTTON} aria-pressed:border-phosphor aria-pressed:text-bright`} onClick={() => turn("v")}>Up and down</button>
            {mine.length > 0 && <><button type="button" className={BUTTON} onClick={() => swap(mine[(which + 1) % mine.length], (which + 1) % mine.length)}>{which < 0 ? "Use your own chip" : "Another place"}</button>{which >= 0 && <button type="button" className={BUTTON} onClick={() => swap(first, -1)}>Use ours</button>}</>}
            <input type="range" min={0.05} max={deep - 0.05} step={0.01} value={cut.at} onChange={(e) => setCut({ ...cut, at: Number(e.target.value) })} aria-label="Where the line is" aria-valuetext={`${cut.at.toFixed(2)} µm from the edge`} className={`min-w-[120px] flex-1 accent-[rgb(var(--bf-phosphor))] ${FOCUS}`} />
          </div>
        </div>
        <ul aria-label="Materials in this slice" className="flex flex-wrap gap-x-5 gap-y-2 text-small text-pale">{here.map((m) => <li key={m} className="flex items-center gap-2"><span aria-hidden className="h-3 w-3 rounded-sm border border-rim" style={{ background: MATTER[m].colour }} />{MATTER[m].name}</li>)}</ul>
      </div>
    </div>
  );
}
