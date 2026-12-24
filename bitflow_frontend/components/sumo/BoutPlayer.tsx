"use client";
/**
 * components/sumo/BoutPlayer.tsx — watch two robots: the ring in 3D (or from above without a graphics card), the three bouts, play,
 * speed and a time line, and underneath what each robot saw and did, drawn like a logic analyser. Everything is worked out
 * here from the motor commands (lib/sumo/ring.ts replay).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { reducedMotion, softwareGl, webglOk } from "@/lib/3d/stage";
import { HZ, RIM, RING, STARTS, TOP, replay, type Ending } from "@/lib/sumo/ring";
import type { Film, Show } from "./ring3d";

export interface Side { name: string; owner: string; colour: string }
export interface Played { start: number; ending: Ending; tapes: [Uint8Array, Uint8Array] }

const AFTER = 90;   // ticks to look at the end before the next bout
const secs = (ticks: number) => (ticks / HZ).toFixed(1);
/** "Quicksilver pushes Bulldozer out after 4.2 s." */
export function told(b: Played, x: string, y: string): string {
  const t = secs(b.tapes[0].length);
  if (b.ending === "=") return b.tapes[0].length < 30 * HZ ? `Both go out together after ${t} s. Nobody scores.` : "Time. Neither is nearer the middle, so nobody scores.";
  const [w, l] = b.ending === "W" || b.ending === "w" ? [x, y] : [y, x];
  return b.ending === "W" || b.ending === "L" ? `${l} is out after ${t} s. 3 points to ${w}.` : `Time. ${w} is nearer the middle: 1 point.`;
}
const SHORT: Record<Ending, string> = { W: "3–0", w: "1–0", "=": "0–0", l: "0–1", L: "0–3" };

/** Room at the left for the names of the traces, and at the right under the speed button: the time line sits between them. */
const LABEL = 78, SPEED = 38, LANES = 4, LANE = 17, GAP = 9, HEAD = 15, TRACK = HEAD + LANES * LANE, SCOPE = 2 * TRACK + GAP;
/** What both robots saw and did over the whole bout. */
function drawScope(g: CanvasRenderingContext2D, w: number, film: Film, sides: [Side, Side]) {
  const n = film.frames.length, span = w - LABEL - SPEED, X = (t: number) => LABEL + (t / Math.max(1, n - 1)) * span;
  g.clearRect(0, 0, w, SCOPE); g.font = "10px ui-monospace, monospace"; g.textBaseline = "middle";
  sides.forEach((s, k) => {
    const y0 = k * (TRACK + GAP);
    g.fillStyle = s.colour; g.fillText(s.name, 0, y0 + 6);
    ["rim", "sees", "left wheel", "right wheel"].forEach((name, i) => {
      const y = y0 + HEAD + i * LANE; g.fillStyle = "rgba(255,255,255,.035)"; g.fillRect(LABEL, y, span, LANE - 3);
      if (i < 2) {
        // rim: any corner over the white. sees: brighter is closer, and higher is further left.
        for (let t = 0; t < n; t++) { const q = film.frames[t][k].senses, x = X(t), dx = Math.max(1, span / n + 0.5);
          if (i === 0) { if (q.rim) { g.fillStyle = "#ff6a4a"; g.fillRect(x, y + (q.rim & 12 ? 0 : 7), dx, 7); } }
          else [q.left, q.ahead, q.right].forEach((v, j) => { if (v) { g.fillStyle = `rgba(234,255,244,${0.2 + v * 0.11})`; g.fillRect(x, y + j * 4.7, dx, 4.2); } }); }
      } else {
        const mid = y + (LANE - 3) / 2; g.strokeStyle = "rgba(255,255,255,.12)"; g.lineWidth = 1; g.beginPath(); g.moveTo(LABEL, mid); g.lineTo(LABEL + span, mid); g.stroke();
        g.strokeStyle = s.colour; g.lineWidth = 1.3; g.beginPath(); let was = 0;
        for (let t = 0; t < n; t++) { const v = i === 2 ? film.frames[t][k].l : film.frames[t][k].r, yy = mid - (v / TOP) * 6.4, x = X(t); if (!t) g.moveTo(x, yy); else { if (v !== was) g.lineTo(x, mid - (was / TOP) * 6.4); g.lineTo(x, yy); } was = v; }
        g.stroke();
      }
      g.fillStyle = "rgba(220,235,228,.62)"; g.fillText(name, 0, y + (LANE - 3) / 2 + 0.5);
    });
  });
}

export default function BoutPlayer({ a, b, bouts, autoPlay = false, bare = false, onDone }: { a: Side; b: Side; bouts: Played[]; autoPlay?: boolean; /** Only the ring and Play, without the results, the time line and the traces. */ bare?: boolean; /** The last bout has been watched to its end. */ onDone?: () => void }) {
  const host = useRef<HTMLDivElement>(null), show = useRef<Show | null>(null), scope = useRef<HTMLCanvasElement>(null), head = useRef<HTMLDivElement>(null), clock = useRef<HTMLSpanElement>(null), slider = useRef<HTMLInputElement>(null);
  const [n, setN] = useState(0), [playing, setPlaying] = useState(false), [speed, setSpeed] = useState(1), [ended, setEnded] = useState(false), [flat, setFlat] = useState(false);
  const bout = bouts[Math.min(n, bouts.length - 1)];
  const film = useMemo<Film>(() => {
    const frames = replay(bout.start, bout.tapes[0], bout.tapes[1]), last = frames[frames.length - 1], gone = (i: 0 | 1) => Math.hypot(last[i].x, last[i].y) > RING;
    return { frames, out: [gone(0), gone(1)] };
  }, [bout]);
  const at = useRef({ t: 0, film, playing: false, speed: 1, n, bouts, seen: true, done: onDone }); Object.assign(at.current, { film, playing, speed, n, bouts, done: onDone });
  const sides = useMemo<[Side, Side]>(() => [a, b], [a, b]);

  const paint = useCallback(() => {
    const { t, film } = at.current, last = film.frames.length - 1, shown = Math.min(t, last);
    show.current?.at(film, t);
    if (head.current) head.current.style.transform = `translateX(${(shown / Math.max(1, last)) * 100}%)`;
    if (clock.current) clock.current.textContent = `${secs(shown)} s`;
    if (slider.current) { slider.current.value = String(Math.round(shown)); slider.current.setAttribute("aria-valuetext", `${secs(shown)} seconds`); }
  }, []);
  /** Time moves on; true while there is more to show. */
  const tick = useCallback((dt: number): boolean => {
    const s = at.current; if (!s.playing || !s.seen) return false;
    const last = s.film.frames.length - 1, was = s.t; s.t += dt * HZ * s.speed;
    if (was <= last && s.t > last) setEnded(true);
    if (s.t > last + AFTER) {
      if (s.n < s.bouts.length - 1) { s.t = 0; setN(s.n + 1); } else { s.t = last + AFTER; setPlaying(false); s.done?.(); }
    }
    paint(); return s.playing;
  }, [paint]);

  // The ring: once, whatever is shown in it.
  useEffect(() => {
    const el = host.current; if (!el) return;
    let dead = false, raf = 0, then = 0;
    const loop = (now: number) => { if (dead) return; tick(Math.min(0.1, then ? (now - then) / 1000 : 0.016)); then = now; raf = requestAnimationFrame(loop); };
    const plain = () => { void import("./flat").then((m) => { if (dead) return; show.current?.destroy(); show.current = m.makeFlat(el); show.current.colours(at.current.film ? colours.current[0] : "", colours.current[1]); setFlat(true); raf = requestAnimationFrame(loop); paint(); }); };
    if (!webglOk() || softwareGl()) plain();   // without a graphics card the 3D ring takes the whole page's time
    else void import("./ring3d").then((m) => { if (dead) return; const r = m.makeRing(el, { tick, onLost: plain }); show.current = r; go.current = r.play; r.colours(...colours.current); paint(); r.play(); }).catch(plain);
    const io = new IntersectionObserver(([e]) => { at.current.seen = e.isIntersecting; if (e.isIntersecting) go.current?.(); }); io.observe(el);
    return () => { dead = true; cancelAnimationFrame(raf); io.disconnect(); show.current?.destroy(); show.current = null; go.current = null; };
  }, [tick, paint]);
  const go = useRef<(() => void) | null>(null), colours = useRef<[string, string]>([a.colour, b.colour]);
  useEffect(() => { colours.current = [a.colour, b.colour]; show.current?.colours(a.colour, b.colour); }, [a.colour, b.colour]);

  // New robots: from the first bout. A new bout: from its start.
  useEffect(() => { at.current.t = 0; setN(0); setPlaying(autoPlay && !reducedMotion()); }, [bouts, autoPlay]);
  useEffect(() => { setEnded(false); at.current.t = 0; if (slider.current) slider.current.max = String(film.frames.length - 1); paint(); go.current?.(); }, [film, paint]);
  useEffect(() => { if (playing) go.current?.(); }, [playing, film]);
  useEffect(() => {
    const c = scope.current; if (!c) return;
    const draw = () => { const w = c.clientWidth, d = Math.min(2, window.devicePixelRatio || 1), g = c.getContext("2d"); if (!g || !w) return; c.width = w * d; c.height = SCOPE * d; g.setTransform(d, 0, 0, d, 0, 0); drawScope(g, w, film, sides); };
    draw(); const ro = new ResizeObserver(draw); ro.observe(c); return () => ro.disconnect();
  }, [film, sides]);

  const seek = (t: number) => { const last = film.frames.length - 1; at.current.t = Math.max(0, Math.min(last, t)); setEnded(at.current.t >= last); paint(); go.current?.(); };
  const press = () => { if (!playing && at.current.t >= film.frames.length - 1) { at.current.t = 0; setEnded(false); if (n === bouts.length - 1 && ended) setN(0); } setPlaying(!playing); };
  const btn = "rounded-md border border-rim px-3 py-1.5 text-[13px] text-pale transition-colors hover:border-ghost hover:text-bright focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor";
  const result = told(bout, a.name, b.name);

  return (
    <div className="overflow-hidden rounded-xl border border-rim bg-pit/40" data-testid="bout-player" data-flat={flat || undefined}>
      <div className="flex items-center justify-between gap-3 px-4 pt-3 text-[14px]">
        {sides.map((s, i) => <p key={i} className={`min-w-0 ${i ? "text-right" : ""}`}><span className="block truncate font-semibold" style={{ color: s.colour }}>{s.name}</span><span className="block truncate text-[12px] text-ghost">{s.owner}</span></p>)}
      </div>
      <div ref={host} className="relative h-[280px] sm:h-[370px]" role="img" aria-label={`${a.name} against ${b.name}, ${STARTS[bout.start].name.toLowerCase()}. ${result}`} />
      <p role="status" className="min-h-[1.5rem] px-4 text-center text-[14px] text-bright">{ended ? result : ""}</p>

      <div className="flex flex-wrap items-center gap-2 px-4 pt-2">
        <button type="button" className={`${btn} min-w-[4.5rem] border-phosphor/50 text-phosphor hover:border-phosphor hover:text-phosphor`} onClick={press}>{playing ? "Pause" : "Play"}</button>
        {!bare && <div role="group" aria-label="Bout" className="flex flex-wrap gap-1">
          {bouts.map((x, i) => <button key={i} type="button" aria-pressed={i === n} title={STARTS[x.start].name} onClick={() => { if (i === n) seek(0); else setN(i); }} className={`rounded-md border px-2.5 py-1.5 text-[13px] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor ${i === n ? "border-ghost bg-rim/40 text-bright" : "border-rim text-pale hover:border-ghost hover:text-bright"}`}>{STARTS[x.start].name}<span className="ml-1.5 tabular-nums text-ghost">{SHORT[x.ending]}</span></button>)}
        </div>}
      </div>

      {bare ? <div className="pb-4" /> : <div className="px-4 pb-4 pt-3">
        <div className="flex items-center">
          <span ref={clock} style={{ width: LABEL }} className="shrink-0 font-mono text-[13px] tabular-nums text-pale">0.0 s</span>
          <input ref={slider} type="range" min={0} max={film.frames.length - 1} defaultValue={0} aria-label="Time in this bout" onChange={(e) => { setPlaying(false); seek(+e.target.value); }} className="block min-w-0 flex-1 accent-phosphor" />
          <button type="button" className="-mr-1.5 ml-2 min-h-7 min-w-9 rounded-md text-[13px] tabular-nums text-pale hover:text-bright focus-visible:outline focus-visible:outline-2 focus-visible:outline-phosphor" onClick={() => setSpeed(speed === 1 ? 0.25 : speed === 0.25 ? 2 : 1)} aria-label={`Speed ${speed} times. Change it`}>{speed === 0.25 ? "¼×" : `${speed}×`}</button>
        </div>
        <div className="relative mt-2">
          <canvas ref={scope} style={{ height: SCOPE }} className="block w-full" role="img" aria-label="What each robot saw and did: rim sensors, the other robot, and both wheels" />
          <div className="absolute inset-y-0 cursor-pointer" style={{ left: LABEL, right: SPEED }} onPointerDown={(e) => { const r = e.currentTarget.getBoundingClientRect(); setPlaying(false); seek(((e.clientX - r.left) / r.width) * (film.frames.length - 1)); }}>
            <div ref={head} className="pointer-events-none h-full"><span className="block h-full w-px bg-bright/70" /></div>
          </div>
        </div>
      </div>}
    </div>
  );
}
