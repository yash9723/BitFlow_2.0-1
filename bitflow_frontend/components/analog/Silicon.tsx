"use client";
/**
 * components/analog/Silicon.tsx — a circuit of /analog as real silicon (lib/analog/silicon.ts, drawn by lib/fab/scene.ts), and the place where it's sized: the chosen transistor shows its
 * width and length as lines with a handle each, to pull at or to move with the arrow keys. Light runs along the wires where current flows, faster where there's more. In a ring, which has no
 * current at rest, the wires light up as their voltage rises, a few billion times slower than in reality.
 */
import { useEffect, useRef } from "react";
import { FOCUS } from "@/components/fab/canvas";
import type { Circuit, Knob, Result, Sizes } from "@/lib/analog/circuits";
import { gateIn, siliconOf, type Silicon as Piece, type Spot, type V3 } from "@/lib/analog/silicon";
import { FLOOR } from "@/lib/fab/grow";
import { mixPose, project, sceneOn, type Pose } from "@/lib/fab/scene";

/** Calmer ground than in the fab, so that the transistors stand out, and gold for the supply. */
const COLOURS = { field: "#16303b", tin: "#f0b35c", rail: "#5b6675", pwell: "#24344e", nwell: "#3a3057" } as const, GOOD = 160, HIGH = 1.62;
/** How long a ring takes for one turn on the page, in ms. The scope shows the same moment. */
export const TURN = 3600;
export const calm = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), clean = (k: Knob, v: number) => Math.round(clamp(v, k.lo, k.hi) * 100) / 100;
export const holds = (k: Knob, id: string) => k.of.some((o) => o === id || (o.length === 1 && id.startsWith(o)));
/** Which part of the stage the circuit may fill: from the left and the top, 0 to 1. */
export type Region = [x0: number, y0: number, x1: number, y1: number];

/** The camera that shows the whole piece in this part of the stage. */
function fit(s: Piece, az: number, el: number, ratio: number, r: Region, cut: number, /** Only this stretch along the front, for a close look. */ part: [number, number] = [0, s.w]): Pose {
  const deep = Math.min(s.h - cut, part[0] || part[1] < s.w ? 3 : s.h), a = (az * Math.PI) / 180, e = (el * Math.PI) / 180, right: V3 = [Math.cos(a), Math.sin(a), 0], up: V3 = [-Math.sin(a) * Math.sin(e), Math.cos(a) * Math.sin(e), Math.cos(e)]; let at: V3 = [(part[0] + part[1]) / 2, deep / 2, 0.2], wide = 20;
  for (let k = 0; k < 6; k++) {
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const u of part) for (const d of [0, deep]) for (const z of [FLOOR, HIGH]) { const [x, y] = project({ az, el, at, wide }, ratio, [u, d, z]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const mx = ((x0 + x1) / 2 - (r[0] + r[2]) / 2) * wide, my = (((y0 + y1) / 2 - (r[1] + r[3]) / 2) * wide) / ratio; at = [0, 1, 2].map((i) => at[i] + right[i] * mx - up[i] * my) as V3; wide *= Math.max((x1 - x0) / (r[2] - r[0]), (y1 - y0) / (r[3] - r[1]));
  }
  return { az, el, at, wide };
}

interface Props {
  circuit: Circuit; sizes: Sizes; result: Result | null; /** The chosen transistor. */ picked: string; onPick: (id: string) => void; onSize: (key: string, v: number) => void;
  /** Cut through the chosen transistor. */ open: boolean; region: (ratio: number) => Region; onReady?: () => void; onFail?: () => void; className?: string;
}
type G = CanvasRenderingContext2D;
const kl0 = (k: Knob[]) => k.find((x) => x.what === "l")?.key ?? "";
const poly = (g: G, p: number[][]) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); };

export default function Silicon(props: Props) {
  const box = useRef<HTMLDivElement>(null), over = useRef<HTMLCanvasElement>(null), now = useRef(props), wake = useRef(() => {}), turned = useRef({ az: 0, el: 0 }), tags = useRef(new Map<string, HTMLElement>()), axes = useRef(new Map<string, [number, number]>()); now.current = props;

  useEffect(() => {
    const el = document.createElement("canvas"); el.style.cssText = "display:block;width:100%;height:100%"; box.current!.prepend(el); let scene: ReturnType<typeof sceneOn> = null; try { scene = sceneOn(el, COLOURS); } catch { scene = null; } if (!scene) { el.remove(); now.current.onFail?.(); return; } const s = scene;
    let raf = 0, seen = true, before = 0, pose: Pose | null = null, piece: Piece | null = null, made = "", shown: Sizes = {}, cut = 0, lazy = 1, many = 1, good = 0, ready = false; const starts = new Map<string, number>();
    const lost = (e: Event) => { e.preventDefault(); cancelAnimationFrame(raf); seen = false; now.current.onFail?.(); };

    /** Everything that's light or a line over the solid. */
    const light = (t: number, dt: number, q: Piece, P: Pose, W: number, H: number) => {
      const c = over.current!, dpr = Math.min(window.devicePixelRatio || 1, 2), cw = Math.round(W * dpr), ch = Math.round(H * dpr); if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; } const g = c.getContext("2d")!, p = now.current; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      const on = (v: V3) => { const [x, y] = project(P, W / H, [v[0], v[1] - cut, v[2]]); return [x * W, y * H]; }, hidden = (v: V3) => v[1] < cut - 0.02, r = p.result, quiet = calm(); g.lineJoin = "round"; g.lineCap = "round";
      const size = clamp(W / 1100, 0.6, 1.25); g.globalCompositeOperation = "lighter";
      // a ring: each wire as bright as its voltage is high
      const sw = r?.swing; let nowIn = 0; const volt = (i: number, at: number) => { const { t: T, v } = sw!; let lo = 0, hi = T.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] > at) hi = m; else lo = m; } return v[i][lo] + ((v[i][hi] - v[i][lo]) * (at - T[lo])) / (T[hi] - T[lo]); };
      if (sw) { nowIn = sw.from + (quiet ? 0.3 : (t % TURN) / TURN) * sw.period; for (const w of q.traces) { const v = clamp(volt(Number(w.net.slice(1)), nowIn) / 1.8, 0, 1); if (v < 0.03 || w.pts.some(hidden)) continue; const l = w.pts.map(on); for (const [k, a] of [[15, 0.1], [8, 0.2], [3, 0.75]]) { poly(g, l); g.lineWidth = k * size; g.strokeStyle = `rgba(80,255,170,${a * v})`; g.stroke(); } } }
      for (const w of q.ways) {
        const whole = w.pts.filter((v) => !hidden(v)); if (whole.length < 2) continue; const l = whole.map(on), at = [0]; for (let i = 1; i < l.length; i++) at.push(at[i - 1] + Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1])); const long = at[at.length - 1]; let amps = 0, strong = 1;
        if (sw) { const i = (Number(w.key.slice(1)) + 1) % 5, d = sw.period / 60, dv = (volt(i, nowIn + d) - volt(i, nowIn - d)) / 1.8; strong = clamp((w.key[0] === "p" ? dv : -dv) * 3.4, 0, 1); amps = 20e-6; } else if (r) { const f = r.fets; amps = (w.key === "in" || w.key === "left" ? f.M1?.id : w.key === "out" || w.key === "right" ? f.M2?.id : w.key === "tail" ? f.M5?.id * 2 : f.M6?.id) ?? 0; }
        if (!amps || strong < 0.02) continue; const micro = amps * 1e6, pace = 16 + 40 * Math.log10(1 + micro), gap = 44 * size, tail = clamp(9 + 6 * Math.log10(1 + micro), 9, 24) * size; const s0 = ((starts.get(w.key) ?? 0) + (quiet ? 0 : pace * dt)) % gap; starts.set(w.key, s0);
        const place = (d: number) => { let i = 1; while (i < at.length - 1 && at[i] < d) i++; const k = (d - at[i - 1]) / (at[i] - at[i - 1] || 1); return [l[i - 1][0] + (l[i][0] - l[i - 1][0]) * k, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * k]; };
        for (let d = s0; d < long; d += gap) { const e = Math.min(1, d / 26, (long - d) / 26) * strong, n = 5, pts = Array.from({ length: n + 1 }, (_, i) => place(Math.max(0, d - (tail * i) / n))); if (e <= 0) continue; for (let i = 0; i < n; i++) { const a = e * (1 - i / n); g.beginPath(); g.moveTo(pts[i][0], pts[i][1]); g.lineTo(pts[i + 1][0], pts[i + 1][1]); g.lineWidth = 7 * size; g.strokeStyle = `rgba(255,170,60,${0.13 * a})`; g.stroke(); g.lineWidth = 2.4 * size; g.strokeStyle = `rgba(255,214,140,${0.85 * a})`; g.stroke(); } g.beginPath(); g.arc(pts[0][0], pts[0][1], 1.9 * size, 0, 7); g.fillStyle = `rgba(255,246,222,${e})`; g.fill(); }
      }
      g.globalCompositeOperation = "source-over";
      // the chosen transistor, those that share its sizes, and its two measures
      const k = p.circuit.knobs.filter((x) => holds(x, p.picked)), group = q.spots.filter((x) => k.some((y) => y.what !== "i" && holds(y, x.id)) || x.id === p.picked), main = q.spots.find((x) => x.id === p.picked);
      for (const x of group) { const [u0, d0, u1, d1] = x.box; if (d1 <= cut) continue; poly(g, ([[u0, d0], [u1, d0], [u1, d1], [u0, d1]] as [number, number][]).map(([u, d]) => on([u, Math.max(d, cut), 0.36]))); g.closePath(); g.fillStyle = `rgba(0,232,122,${x === main ? 0.1 : 0.04})`; g.fill(); g.lineWidth = x === main ? 1.8 : 1.2; g.strokeStyle = x === main ? "#00e87a" : "rgba(0,232,122,.5)"; g.setLineDash(x === main ? [] : [4, 4]); g.stroke(); g.setLineDash([]); }
      if (main) {
        const [u0, d0, u1, d1] = main.box, left = (u0 + u1) / 2 < q.w / 2, z = 1.45, ku = k.find((x) => x.what === "w"), kl = k.find((x) => x.what === "l"), measure = (a: V3, b: V3, from: V3[], key: string, out: [number, number]) => {
          const A = on(a), B = on(b), dx = B[0] - A[0], dy = B[1] - A[1], n = Math.hypot(dx, dy) || 1, m = [-dy / n, dx / n]; g.strokeStyle = "rgba(255,255,255,.34)"; g.lineWidth = 1; from.forEach((f, i) => { poly(g, [on(f), i ? B : A]); g.stroke(); });
          for (const [w, col] of [[4, "rgba(4,9,12,.7)"], [1.6, "#f2f4fb"]] as const) { g.lineWidth = w; g.strokeStyle = col; poly(g, [A, B]); g.stroke(); for (const E of [A, B]) { poly(g, [[E[0] - m[0] * 5, E[1] - m[1] * 5], [E[0] + m[0] * 5, E[1] + m[1] * 5]]); g.stroke(); } }
          axes.current.set(key, [dx / n, dy / n]); const h = tags.current.get(key); if (h) { g.strokeStyle = "rgba(242,244,251,.5)"; g.lineWidth = 1; poly(g, [[(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], [(A[0] + B[0]) / 2 + out[0], (A[1] + B[1]) / 2 + out[1]]]); g.stroke(); const half = h.offsetWidth / 2; h.style.transform = `translate(-50%,-50%) translate(${clamp((A[0] + B[0]) / 2 + out[0], half + 6, W - half - (W < 600 ? 30 : 6)).toFixed(1)}px,${clamp((A[1] + B[1]) / 2 + out[1], 22, H - 22).toFixed(1)}px)`; h.style.opacity = "1"; } };
        const side = left ? u0 - 0.55 : u1 + 0.55; if (ku) measure([side, Math.max(d0, cut), z], [side, d1, z], [[left ? u0 : u1, Math.max(d0, cut), 0.36], [left ? u0 : u1, d1, 0.36]], ku.key, [left ? -62 : 62, 0]);
        const [g0, g1] = gateIn(main, shown[kl?.key ?? ""] || 1), len = u1 - u0, far = Math.max(d0, cut) - 0.5; if (kl && p.open && cut > 0) measure([u0 + g0 * len, cut, 0.07], [u0 + g1 * len, cut, 0.07], [], kl.key, [0, 84]); else if (kl) measure([u0 + g0 * len, far, z], [u0 + g1 * len, far, z], [[u0 + g0 * len, Math.max(d0, cut), 0.52], [u0 + g1 * len, Math.max(d0, cut), 0.52]], kl.key, [left ? -46 : 46, 58]);
      }
      if (main && p.open && cut > 0) { const [u0, , u1] = main.box, [g0, g1] = gateIn(main, shown[kl0(k)] || 1), len = u1 - u0, words: [string, number, number, number][] = [["source", u0 + (g0 * len) / 2, 0.02, 20], ["channel", u0 + ((g0 + g1) / 2) * len, 0.16, 34], ["drain", u0 + g1 * len + (g0 * len) / 2, 0.02, 20], ["gate", u0 + ((g0 + g1) / 2) * len, 0.44, -26]]; g.font = `500 ${W < 600 ? 12 : 14}px Inter, system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; for (const [t, u, z, dy] of words) { const [x, y] = on([u, cut, z]); g.strokeStyle = "rgba(242,244,251,.55)"; g.lineWidth = 1; poly(g, [[x, y], [x, y + dy * 0.72]]); g.stroke(); g.lineWidth = 4; g.strokeStyle = "rgba(4,9,12,.85)"; g.strokeText(t, x, y + dy); g.fillStyle = "#f2f4fb"; g.fillText(t, x, y + dy); } }
      const bias = q.ends.find((x) => x.name === "bias"), h = tags.current.get("ib"); if (bias && h) h.style.visibility = hidden(bias.at) ? "hidden" : "visible"; if (bias && h && !hidden(bias.at)) { const [x, y] = on(bias.at); h.style.transform = `translate(-50%,-50%) translate(${Math.max(x - 26, h.offsetWidth / 2 + 6)}px,${y + 30}px)`; h.style.opacity = "1"; axes.current.set("ib", [0, -1]); }
      for (const x of q.spots) { const b = tags.current.get(x.id); if (!b) continue; const away = x.box[3] <= cut, [px, py] = on([(x.box[0] + x.box[2]) / 2, (x.box[1] + x.box[3]) / 2, 1.5]); if (!away) { g.strokeStyle = x.id === p.picked ? "rgba(0,232,122,.8)" : "rgba(223,229,240,.45)"; g.lineWidth = 1; poly(g, [[px, py - 26], [px, py]]); g.stroke(); g.beginPath(); g.arc(px, py, 2, 0, 7); g.fillStyle = g.strokeStyle; g.fill(); } b.style.transform = `translate(-50%,-50%) translate(${px.toFixed(1)}px,${(py - 38).toFixed(1)}px)`; b.style.visibility = away ? "hidden" : "visible"; }
      for (const x of q.ends) { const b = tags.current.get(`end ${x.name}`); if (!b) continue; const [px, py] = on(x.at), left = x.at[0] < q.w / 2; b.style.transform = `translate(${left ? "-100%" : "0"},-50%) translate(${(px + (left ? -20 : 16)).toFixed(1)}px,${(py - 13).toFixed(1)}px)`; b.style.visibility = hidden(x.at) ? "hidden" : "visible"; }
    };

    const frame = (t: number) => {
      raf = 0; const p = now.current, W = el.clientWidth, H = el.clientHeight; if (!seen || !W) return; const gap = t - before, dt = Math.min(0.1, gap / 1000 || 0.016), quiet = calm(); before = t; let growing = false;
      if (made !== p.circuit.id) { made = p.circuit.id; shown = { ...p.sizes }; piece = null; pose = null; cut = 0; starts.clear(); }
      for (const [k, to] of Object.entries(p.sizes)) { const d = Math.log(to / shown[k]); if (d === 0) continue; growing = true; shown[k] = quiet || Math.abs(d) < 0.0015 ? to : shown[k] * Math.exp(d * (1 - Math.exp(-dt * 14))); }
      if (growing || !piece) { piece = siliconOf(p.circuit.id, shown); s.load(piece.blocks, piece.w, piece.h); good = 0; } const q = piece;
      const main = q.spots.find((x) => x.id === p.picked), want = p.open && main ? main.box[1] + (main.box[3] - main.box[1]) * 0.5 : 0, was = cut; cut = quiet || Math.abs(want - cut) < 0.004 ? want : cut + (want - cut) * (1 - Math.exp(-dt * 8));
      const ratio = W / H, to = fit(q, clamp((p.open ? -22 : -33) + turned.current.az, -85, 85), clamp((p.open ? 24 : 42) + turned.current.el, 6, 82), ratio, p.region(ratio), cut, p.open && main ? [Math.max(0, main.box[0] - 1.5), Math.min(q.w, main.box[2] + 1.5)] : undefined), next = pose && !quiet ? mixPose(pose, to, 1 - Math.exp(-dt * 9)) : to;
      const near = Math.abs(next.az - to.az) + Math.abs(next.el - to.el) < 0.05 && Math.abs(next.wide / to.wide - 1) < 0.001 && Math.hypot(next.at[0] - to.at[0], next.at[1] - to.at[1], next.at[2] - to.at[2]) < 0.002 * to.wide; pose = near ? to : next; const moving = growing || !near || cut !== was; if (moving) good = 0;
      // a graphics card that can't keep up draws the moving pictures smaller, and the still one in full
      if (moving && gap < 400) { lazy = gap > 45 ? Math.min(2.4, lazy * 1.12) : gap < 24 ? Math.max(1, lazy * 0.97) : lazy; many = gap > 21 ? Math.max(1, many - 0.5) : lazy === 1 ? Math.min(4, many + 0.12) : many; }
      const enough = s.slow ? 4 : GOOD; if (moving || good < enough) { const dpr = Math.min(window.devicePixelRatio || 1, 1.75), most = s.slow ? 0.26e6 : 2.2e6, small = Math.min(1, Math.sqrt(most / (W * H * dpr * dpr))) * dpr / (moving && !s.slow ? lazy : 1); s.size(Math.round(W * small), Math.round(H * small)); good = s.draw({ step: 1, cut: { axis: "h", at: cut }, pose, clear: true }, !moving, s.slow ? 1 : moving ? Math.floor(many) : gap < 30 ? 3 : 1); }
      light(t, dt, q, pose, W, H); if (!ready) { ready = true; p.onReady?.(); } const still = !moving && good >= enough; if (still) delete el.dataset.settling; else el.dataset.settling = ""; if (!still || (!quiet && p.result && !document.hidden)) raf = requestAnimationFrame(frame);
    };
    wake.current = () => { if (!raf && seen) { before = performance.now(); raf = requestAnimationFrame(frame); } };
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) wake.current(); }, { rootMargin: "60px" }), ro = new ResizeObserver(() => { good = 0; wake.current(); }), back = () => wake.current(); io.observe(el); ro.observe(el); document.addEventListener("visibilitychange", back); el.addEventListener("webglcontextlost", lost); wake.current();
    return () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); document.removeEventListener("visibilitychange", back); el.removeEventListener("webglcontextlost", lost); wake.current = () => {}; s.free(); el.remove(); };
  }, []);
  useEffect(() => { wake.current(); });

  // ── Turning it, and pulling at the handles ──
  const grab = useRef<{ x: number; y: number } | null>(null), pull = useRef<{ k: Knob; x: number; y: number; from: number } | null>(null), { circuit, sizes, picked } = props, mine = circuit.knobs.filter((k) => holds(k, picked) || k.what === "i"), keep = (id: string) => (e: HTMLElement | null) => { if (e) tags.current.set(id, e); else tags.current.delete(id); };
  const { spots, ends } = siliconOf(circuit.id, sizes);
  const handle = (k: Knob) => {
    const name = k.what === "i" ? "Bias current" : `${k.what === "w" ? "Width" : "Length"} of ${k.of.map((o) => (o === "N" ? "the lower transistors" : o === "P" ? "the upper transistors" : o)).join(" and ")}`, unit = k.what === "i" ? "µA" : "µm", set = (v: number) => props.onSize(k.key, clean(k, v));
    return <div key={k.key} ref={keep(k.key)} role="slider" tabIndex={0} aria-label={name} aria-valuemin={k.lo} aria-valuemax={k.hi} aria-valuenow={sizes[k.key]} aria-valuetext={`${sizes[k.key]} ${unit}`} style={{ opacity: 0, touchAction: "none", cursor: k.what === "i" ? "ns-resize" : "move" }}
      onPointerDown={(e) => { if (e.button) return; e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); pull.current = { k, x: e.clientX, y: e.clientY, from: sizes[k.key] }; }} onPointerUp={() => { pull.current = null; }} onPointerCancel={() => { pull.current = null; }}
      onPointerMove={(e) => { const p = pull.current, a = axes.current.get(k.key); if (!p || p.k.key !== k.key || !a) return; const d = (e.clientX - p.x) * a[0] + (e.clientY - p.y) * a[1]; set(p.from * 2 ** ((e.shiftKey ? 0.2 : 1) * d / 95)); }}
      onKeyDown={(e) => { const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 }[e.key], v = sizes[k.key]; if (e.key === "Home") set(k.lo); else if (e.key === "End") set(k.hi); else if (by) { const w = v * 1.03 ** (by * (e.shiftKey ? 5 : 1)); set(Math.abs(w - v) < 0.01 ? v + 0.01 * Math.sign(by) : w); } else return; e.preventDefault(); }}
      className={`pointer-events-auto absolute left-0 top-0 z-20 flex select-none items-center gap-2 whitespace-nowrap rounded-full bg-[#0b1319] py-1.5 pl-3 pr-3.5 text-small text-[#f2f4fb] shadow-[0_6px_18px_rgba(0,0,0,.55)] ring-1 ring-white/25 transition-shadow hover:ring-[#00e87a] active:ring-2 active:ring-[#00e87a] ${FOCUS}`}>
      <span aria-hidden className="text-[#8fa0b0]">{k.what === "w" ? "W" : k.what === "l" ? "L" : "I"}</span><span className="font-semibold tabular-nums">{sizes[k.key].toFixed(2)}</span><span className="text-[#8fa0b0]">{unit}</span></div>;
  };
  return (
    <div ref={box} className={props.className} style={{ touchAction: "pan-y", cursor: "grab" }} onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); grab.current = { x: e.clientX, y: e.clientY }; }} onPointerMove={(e) => { if (!grab.current) return; turned.current = { az: clamp(turned.current.az - (e.clientX - grab.current.x) * 0.28, -60, 110), el: clamp(turned.current.el + (e.clientY - grab.current.y) * 0.2, -36, 40) }; grab.current = { x: e.clientX, y: e.clientY }; wake.current(); }} onPointerUp={() => { grab.current = null; }} onPointerCancel={() => { grab.current = null; }} onDoubleClick={() => { turned.current = { az: 0, el: 0 }; wake.current(); }}>
      <canvas ref={over} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />
      {ends.map((e) => <span key={e.name} ref={keep(`end ${e.name}`)} className="pointer-events-none absolute left-0 top-0 z-10 whitespace-nowrap text-small text-[#aeb8ca] [text-shadow:0_1px_6px_#04080b,0_0_2px_#04080b]">{e.name}</span>)}
      {spots.map((x: Spot) => <button key={x.id} ref={keep(x.id)} type="button" aria-pressed={x.id === picked} aria-label={`Transistor ${x.id}`} onPointerDown={(e) => e.stopPropagation()} onClick={() => props.onPick(x.id)} className={`absolute left-0 top-0 z-10 grid h-7 min-w-7 place-items-center rounded-md px-1.5 text-[12px] font-semibold tabular-nums shadow-[0_2px_8px_rgba(0,0,0,.5)] transition-colors ${x.id === picked ? "bg-[#00e87a] text-[#04110a]" : "bg-[#0b1319] text-[#dfe5f0] ring-1 ring-white/10 hover:bg-[#1b2a33]"} ${FOCUS}`}>{x.id}</button>)}
      {mine.map(handle)}
    </div>
  );
}
