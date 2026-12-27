"use client";
/**
 * components/fab/MakeIt.tsx — the first part of /fab: a piece of a real chip, made step by step (lib/fab/recipe.ts) and cut open wherever you like. It's drawn as a solid with light
 * (components/fab/Chip3D.tsx), or as a flat slice until that's ready. It opens on the finished chip and only moves when told to.
 */
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BUTTON, FOCUS, useCanvas } from "@/components/fab/canvas";
import type { Hit } from "@/components/fab/Chip3D";
import Slice2D from "@/components/fab/Slice2D";
import { keptPieces } from "@/lib/fab/carry";
import { MATTER, STAGE, drawAbove, frameOf, type Frame } from "@/lib/fab/draw";
import { fabFilm, fabFilm3 } from "@/lib/fab/film";
import { FLOOR, SURFACE, type Matter } from "@/lib/fab/grow";
import { masksAlong, type Piece } from "@/lib/fab/piece";
import { RECIPE, make, type Part } from "@/lib/fab/recipe";
import type { Cut, Pose } from "@/lib/fab/scene";
import { unpacked } from "@/lib/fab/solid";
import { H, W } from "@/lib/reveal/draw";
import { record, videoKind } from "@/lib/reveal/record";

const Chip3D = dynamic(() => import("@/components/fab/Chip3D"), { ssr: false });
const LAST = RECIPE.length, PART: Record<Part, string> = { transistors: "The transistors, made once", contacts: "Contacts and the first wires", wiring: "The metals, one after another", finish: "Finished" };
const PACE: Record<Part, number> = { transistors: 2900, contacts: 2000, wiring: 900, finish: 1200 }, SWEEP: Record<Part, number> = { transistors: 1100, contacts: 950, wiring: 620, finish: 1100 };
/** A line on our own piece that meets every layer. */
const BEST: Cut = { axis: "v", at: 7.12 }, /** Both kinds of transistor are near this place on it. */ BOTH = 4.45;
const nameOf = (k: string) => (k === "hole" ? "A hole in the glass" : MATTER[k as Matter]?.name ?? "");
/** What a step is about, as a colour for the bar: the film it lays down, resist where it prints, and light where it etches. */
const TONE: [RegExp, string][] = [[/print|active/, MATTER.resist.colour], [/etch|trench/, "#8fe9ff"], [/^(pad|flat)/, MATTER.stop.colour], [/^fill/, MATTER.field.colour], [/nwell/, "#7a6ba6"], [/pwell/, "#5676ab"], [/gateox/, "#ffffff"], [/polyfilm/, MATTER.poly.colour], [/tips/, MATTER.ntip.colour], [/spacer/, MATTER.spacer.colour], [/pplus/, MATTER["p+"].colour], [/nplus/, MATTER["n+"].colour], [/glass|ild/, "#2f6475"], [/fill/, MATTER.tungsten.colour], [/lifilm/, MATTER.tin.colour], [/^film/, MATTER.metal.colour], [/seal/, MATTER.seal.colour]];
const tones = RECIPE.map((s) => TONE.find(([r]) => r.test(s.id))![1]), GROUPS = (["transistors", "contacts", "wiring"] as const).map((p) => ({ p, n: RECIPE.filter((s) => s.part === p).length }));

export default function MakeIt({ piece: first }: { piece: Piece }) {
  const [piece, setPiece] = useState(first), [cut, setCut] = useState<Cut>(BEST), [n, setN] = useState(LAST), [playing, setPlaying] = useState(false), [over, setOver] = useState<Hit | null>(null), [mine, setMine] = useState<Piece[]>([]), [which, setWhich] = useState(-1), told = useRef(false);
  const wide = cut.axis === "h" ? piece.w : piece.h, deep = cut.axis === "h" ? piece.h : piece.w, mid = piece === first && cut.axis === "v" ? BOTH : wide / 2;
  // Every step of this slice at once: it takes a few milliseconds.
  const frames = useMemo(() => { const list: Frame[] = []; make(masksAlong(piece, cut.axis, cut.at), 0, wide, RECIPE, (_, w) => list.push(frameOf(w.x, w.copy()))); list.unshift(frameOf([0, wide], [[{ m: "si", lo: FLOOR, hi: SURFACE }]])); return list; }, [piece, cut, wide]);

  // ── The solid: ours comes ready-made, and somebody's own is worked out in a worker ──
  const solids = useRef(new Map<Piece, Float32Array>()), [blocks, setBlocks] = useState<Float32Array | null>(null), [flat, setFlat] = useState(false), [ready, setReady] = useState(false), [front, setFront] = useState(false), [clear, setClear] = useState(true), [spin, setSpin] = useState(0);
  useEffect(() => {
    const have = solids.current.get(piece); if (have) { setBlocks(have); return; } setBlocks(null); let on = true, w: Worker | null = null; const got = (b: Float32Array) => { if (!on) return; solids.current.set(piece, b); setBlocks(b); };
    if (piece === first) fetch("/fab/piece.bin").then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((b) => got(unpacked(b))).catch(() => on && setFlat(true));
    else { w = new Worker(new URL("../../lib/fab/solid.worker.ts", import.meta.url), { type: "module" }); w.onmessage = (e: MessageEvent<Float32Array>) => got(e.data); w.onerror = () => on && setFlat(true); w.postMessage(piece); }
    return () => { on = false; w?.terminate(); };
  }, [piece, first]);
  /** Close to the transistors at first, and further back as the chip grows. On a wide stage the words are on the left and the map on the right. */
  const poseAt = useCallback((k: number, ratio: number, straight: boolean, turned: number): Pose => {
    const top = frames[k].top, g = Math.min(1, Math.max(0, (top - 0.6) / 4.6)), e = g * g * (3 - 2 * g), big = ratio > 1.7;
    if (straight) { const w = Math.max(3.4, top + 1.25) * ratio, all = wide * (big ? 1.98 : 1.06), see = Math.min(all, Math.max(w, big ? 5 : 3)), half = big ? see * 0.3 : see / 2; return { az: 0, el: 0, wide: see, at: [Math.min(Math.max(wide - half, half), Math.max(half, mid + (wide / 2 - mid) * e)) - (big ? see * 0.055 : 0), 0, see / ratio / 2 - (big ? 0.75 : 0.95) * Math.min(1, see / 9)] }; }
    const a = big ? 9.5 : 5.2, see = a * ((big ? 29.5 : 18.5) / a) ** e; return { az: -30 + turned, el: 27 - 3 * e, wide: see, at: [mid + (wide / 2 - mid) * e - (big ? see * 0.035 : 0), 0.9 + 2 * e, 0.45 + 2.45 * e] };
  }, [frames, wide, mid]);
  const pose = useCallback((ratio: number) => poseAt(n, ratio, front, spin), [poseAt, n, front, spin]);

  // A chip somebody brought along from their own layout (lib/fab/carry.ts).
  const swap = (p: Piece, i: number) => { setPiece(p); setWhich(i); setReady(false); setCut(p === first ? BEST : { axis: "h", at: p.h * 0.4 }); };
  useEffect(() => { const l = keptPieces(); setMine(l); if (l.length && window.location.hash === "#mine") swap(l[0], 0); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (!playing) return; if (n >= LAST) { setPlaying(false); return; } const go = setTimeout(() => setN((v) => Math.min(LAST, v + 1)), n ? PACE[RECIPE[n - 1].part] : 900); return () => clearTimeout(go); }, [playing, n]);
  // Counted once, when someone has gone from the start to the end (a number a day, nothing else).
  const began = useRef(false); useEffect(() => { if (n <= 1) began.current = true; if (n === LAST && began.current && !told.current) { told.current = true; navigator.sendBeacon?.("/api/core/event?name=fab-made"); } }, [n]);

  // ── From above ──
  const [above, paintAbove] = useCanvas((g, b) => {
    drawAbove(g, piece, b); const d = b.w / (above.current?.clientWidth || 1), p = cut.at / deep, x = b.w * p, y = b.h * (1 - p); g.fillStyle = "rgba(4,7,10,.66)"; if (cut.axis === "h") g.fillRect(0, y, b.w, b.h - y); else g.fillRect(x, 0, b.w - x, b.h);      // what's cut away
    g.shadowColor = "#00e87a"; g.shadowBlur = 10 * d; g.fillStyle = "#ffffff"; if (cut.axis === "h") g.fillRect(0, y - d, b.w, 2 * d); else g.fillRect(x - d, 0, 2 * d, b.h); g.shadowBlur = 0; g.beginPath(); g.arc(cut.axis === "h" ? b.w / 2 : x, cut.axis === "h" ? y : b.h / 2, 6 * d, 0, 7); g.fill();
  });
  useEffect(paintAbove, [piece, cut, paintAbove]);
  const drag = (e: React.PointerEvent) => { if (e.type === "pointermove" && !(e.buttons & 1)) return; const r = e.currentTarget.getBoundingClientRect(); if (e.type === "pointerdown") e.currentTarget.setPointerCapture(e.pointerId); const p = cut.axis === "h" ? 1 - (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width; setCut({ ...cut, at: Math.min(deep - 0.05, Math.max(0.05, p * deep)) }); };
  const turn = (axis: Cut["axis"]) => { if (axis !== cut.axis) setCut({ axis, at: axis === "h" ? piece.h * 0.42 : piece === first ? BEST.at : piece.w * 0.55 }); };

  // ── A video ──
  const film = useRef<HTMLCanvasElement>(null), stop = useRef<AbortController | null>(null), [t, setT] = useState<number | null>(null), [file, setFile] = useState<{ url: string; ext: string } | null>(null), [failed, setFailed] = useState<string | null>(null);
  useEffect(() => () => stop.current?.abort(), []); useEffect(() => () => { if (file) URL.revokeObjectURL(file.url); }, [file]);
  const video = async () => {
    const ac = new AbortController(); stop.current?.abort(); stop.current = ac; setFailed(null); setFile(null); setT(0); setPlaying(false); let free = () => {};
    try {
      if (!videoKind()) throw new Error("This browser can't save video. Chrome, Edge, Firefox and Safari can."); const css = getComputedStyle(document.body), fonts = { sans: css.getPropertyValue("--font-inter").trim() || "Inter, sans-serif", mono: "ui-monospace, Consolas, monospace" }; await document.fonts?.ready;
      let f = fabFilm({ frames, wide, mid, name: piece.name, fonts });
      if (blocks && !flat) { const { sceneOn } = await import("@/lib/fab/scene"), canvas = document.createElement("canvas"), scene = sceneOn(canvas); if (scene && !scene.slow) { scene.load(blocks, piece.w, piece.h); free = () => scene.free(); f = fabFilm3({ scene, canvas, pose: (k) => { const p = poseAt(k, 1.5, false, 0); return { ...p, wide: p.wide * 1.28 }; }, len: wide, name: piece.name, cut, fonts }); } else scene?.free(); }
      const { blob, ext } = await record(film.current!, f, setT, ac.signal); setFile({ url: URL.createObjectURL(blob), ext });
    } catch (e) { if (!ac.signal.aborted) setFailed(e instanceof Error ? e.message : String(e)); } finally { free(); if (!ac.signal.aborted) setT(null); }
  };

  const s = n ? RECIPE[n - 1] : null, here = useMemo(() => { const seen = new Set<Matter>(); for (const p of frames[n].cols) for (const q of p) seen.add(q.m); return (Object.keys(MATTER) as Matter[]).filter((m) => seen.has(m)); }, [frames, n]);
  const go = (to: number) => { setPlaying(false); setOver(null); setN(Math.min(LAST, Math.max(0, to))); }, solid = !flat && !!blocks && ready;
  return (
    <div>
      <div className="relative overflow-hidden rounded-2xl" style={{ background: STAGE }}>
        <div role="img" aria-label={`A slice through ${piece.name} after step ${n} of ${LAST}: ${s?.title ?? "a bare wafer"}`} className="relative aspect-[4/5] w-full sm:aspect-[4/3] lg:aspect-[2.12/1]">
          {!solid && <Slice2D frame={frames[n]} wide={wide} mid={mid} onHit={setOver} className="absolute inset-0 h-full w-full lg:left-[27%] lg:w-[55%]" />}
          {blocks && !flat && <Chip3D key={which} blocks={blocks} w={piece.w} h={piece.h} step={n} cut={cut} clear={clear} pose={pose} pace={s ? SWEEP[s.part] : 700} onHit={setOver} onReady={() => setReady(true)} onFail={() => setFlat(true)} className={`absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`} />}
          {over && nameOf(over.kind) && <p aria-hidden className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md bg-[#0b1116]/95 px-2.5 py-1.5 text-small text-[#eef1f8] shadow-[0_6px_20px_rgba(0,0,0,.5)]" style={{ left: Math.max(90, over.x), top: Math.max(40, over.y - 14) }}><span className="mr-2 inline-block h-2 w-2 rounded-full align-middle" style={{ background: MATTER[over.kind as Matter]?.colour ?? "#8fe9ff" }} />{nameOf(over.kind)}{over.thick < 1.4 && <span className="ml-2 font-mono text-[#9aa3b8]">{over.thick < 0.02 ? `${Math.round(over.thick * 1000)} nm` : `${over.thick.toFixed(2)} µm`}</span>}</p>}
        </div>
        <div aria-hidden className="pointer-events-none absolute inset-0 z-[5] hidden bg-[linear-gradient(90deg,rgba(7,11,14,.97)_0%,rgba(7,11,14,.88)_20%,rgba(7,11,14,0)_42%,rgba(7,11,14,0)_76%,rgba(7,11,14,.8)_92%)] lg:block" />
        <div className="pointer-events-none inset-y-0 left-0 z-10 flex w-full flex-col p-5 sm:p-7 lg:absolute lg:w-[27%] lg:min-w-[300px]">
          <div aria-live={playing ? "off" : "polite"} className="lg:drop-shadow-[0_1px_10px_#05080b]">
            <p className="text-small text-[#00e87a]">{s ? PART[s.part] : "The start"}</p>
            <h3 className="mt-2 text-lead font-semibold text-balance text-[#f2f4fb] sm:text-[1.35rem] sm:leading-snug">{s?.title ?? "A bare silicon wafer"}</h3>
            <p className="mt-3 max-w-[48ch] text-body text-pretty text-[#c0c6d8]">{s?.say ?? "Pure silicon, polished like a mirror. Nothing on it yet."}</p>
            {s?.mask && <p className="mt-3 text-small text-[#8d95ab]">Mask <span className="font-mono text-[#c0c6d8]">{s.mask}</span> in SkyWater&apos;s list</p>}
          </div>
        </div>
        <div className="z-10 border-t border-white/5 p-5 sm:p-7 lg:absolute lg:bottom-0 lg:right-0 lg:w-[250px] lg:border-0">
          <h3 className="text-small font-semibold text-[#f2f4fb]">Where to cut</h3>
          <canvas ref={above} onPointerDown={drag} onPointerMove={drag} role="img" aria-label={`${piece.name} from above, with a line where it's cut`} className="mt-2.5 block w-full max-w-[420px] cursor-crosshair touch-none rounded-lg shadow-[0_8px_30px_rgba(0,0,0,.45)]" style={{ aspectRatio: `${piece.w} / ${piece.h}` }} />
          <input type="range" min={0.05} max={deep - 0.05} step={0.01} value={cut.at} onChange={(e) => setCut({ ...cut, at: Number(e.target.value) })} aria-label="Where the line is" aria-valuetext={`${cut.at.toFixed(2)} µm from the edge`} className={`mt-3 block w-full max-w-[420px] accent-[#00e87a] ${FOCUS}`} />
          <div className="mt-2.5 flex flex-wrap gap-2 [&_button]:border-white/15 [&_button]:text-[#c0c6d8] [&_button:hover]:text-white">
            <button type="button" aria-pressed={cut.axis === "h"} className={`${BUTTON} aria-pressed:!border-[#00e87a] aria-pressed:!text-white`} onClick={() => turn("h")}>Across</button>
            <button type="button" aria-pressed={cut.axis === "v"} className={`${BUTTON} aria-pressed:!border-[#00e87a] aria-pressed:!text-white`} onClick={() => turn("v")}>Up and down</button>
          </div>
        </div>
      </div>

      <div className="mt-6">
        <p className="flex justify-between text-small tabular-nums text-ghost"><span>Step {n} of {LAST}</span>{!blocks && !flat && which >= 0 && <span role="status">Working out your chip in three dimensions…</span>}</p>
        <div className="relative mt-2 h-9 rounded-md has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-phosphor">
          <div aria-hidden className="flex h-full items-center gap-[2px] sm:gap-[3px]">{tones.map((c, i) => <span key={i} className={`flex-1 rounded-[2px] transition-[height,opacity] duration-200 ${i + 1 === n ? "h-9 opacity-100 ring-2 ring-bright" : i < n ? "h-5 opacity-90" : "h-5 opacity-25"} ${i && RECIPE[i - 1].part !== RECIPE[i].part ? "ml-1.5 sm:ml-3" : ""}`} style={{ background: c }} />)}</div>
          <input type="range" min={0} max={LAST} value={n} onChange={(e) => go(Number(e.target.value))} aria-label={`Step ${n} of ${LAST}`} aria-valuetext={`Step ${n}: ${s?.title ?? "a bare wafer"}`} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
        </div>
        <div aria-hidden className="mt-1.5 hidden text-small text-ghost sm:flex">{GROUPS.map(({ p, n: k }) => <span key={p} className="truncate pr-2" style={{ flex: k }}>{{ transistors: "Transistors", contacts: "Contacts", wiring: "Metals" }[p]}</span>)}<span className="w-3" /></div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => { if (n >= LAST) setN(0); setPlaying(!playing); }} className={`rounded-md bg-phosphor px-4 py-1.5 text-body font-semibold text-void transition-colors hover:bg-phosphor-glow ${FOCUS}`}>{playing ? "Stop" : n >= LAST ? "Start from a bare wafer" : "Go on"}</button>
        <button type="button" className={BUTTON} disabled={n === 0} onClick={() => go(n - 1)}>One step back</button>
        <button type="button" className={BUTTON} disabled={n === LAST} onClick={() => go(n + 1)}>One step on</button>
        {!flat && <span className="flex flex-wrap items-center gap-2 sm:ml-4"><button type="button" className={BUTTON} aria-pressed={front} onClick={() => { setFront(!front); setSpin(0); }}>Straight on</button><button type="button" className={BUTTON} aria-pressed={!clear} onClick={() => setClear(!clear)}>Solid glass</button><button type="button" aria-label="Turn it to the left" className={BUTTON} disabled={front} onClick={() => setSpin((v) => Math.max(-45, v - 25))}>←</button><button type="button" aria-label="Turn it to the right" className={BUTTON} disabled={front} onClick={() => setSpin((v) => Math.min(75, v + 25))}>→</button></span>}
        {mine.length > 0 && <span className="flex flex-wrap items-center gap-2 sm:ml-4"><button type="button" className={BUTTON} onClick={() => swap(mine[(which + 1) % mine.length], (which + 1) % mine.length)}>{which < 0 ? "Use your own chip" : "Another place"}</button>{which >= 0 && <button type="button" className={BUTTON} onClick={() => swap(first, -1)}>Use ours</button>}</span>}
        <span className="flex flex-wrap items-center gap-3 sm:ml-auto">{file && <a href={file.url} download={`fab.${file.ext}`} className={`text-small text-pale underline decoration-rim underline-offset-4 hover:text-bright ${FOCUS}`}>Download the video</a>}<button type="button" className={BUTTON} disabled={t !== null} onClick={video}>{t !== null ? "Recording…" : "Make a video"}</button></span>
        {failed && <p role="alert" className="basis-full text-small text-danger">{failed}</p>}
      </div>
      <div className={t === null ? "hidden" : "mt-5"}><canvas ref={film} width={W} height={H} role="img" aria-label="The video being recorded" className="aspect-video w-full max-w-[640px] rounded-xl" /><p className="mt-2 text-small text-ghost">About half a minute. Keep this tab in view.</p></div>
      <ul aria-label="Materials in this slice" className="mt-7 flex flex-wrap gap-x-6 gap-y-2.5 text-small text-pale">{here.map((m) => <li key={m} className="flex items-center gap-2"><span aria-hidden className="h-3.5 w-3.5 rounded-[4px] shadow-[inset_0_1px_0_rgba(255,255,255,.45),inset_0_-3px_5px_rgba(0,0,0,.35)] ring-1 ring-black/30" style={{ background: m === "glass" ? "#2f6475" : MATTER[m].colour }} />{MATTER[m].name}</li>)}</ul>
    </div>
  );
}
