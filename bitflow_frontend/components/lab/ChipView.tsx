"use client";
/**
 * components/lab/ChipView.tsx — inside the chip: the learner's own design, placed and wired by nextpnr, with every cell and wire
 * lit by the value it has now (lib/lab/chip.ts, drawn by chip-paint.ts). Click a cell for what it is, what it works out and the
 * line of code it comes from; "Slowest path" shows what sets the fastest clock. Drag to move, scroll or pinch to zoom, + - 0
 * and the arrow keys do the same; every signal is also in a list, for the keyboard and screen readers.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { reducedMotion } from "@/lib/3d/stage";
import { CELL, TILE, isFixed, tableText, type ChipDesign } from "@/lib/lab/chip";
import { cellBox, chipBox, fitCamera, paintChip, usedBox, type Box, type Camera, type Look } from "./chip-paint";

export interface ChipValues { level: Uint8Array; moved: Uint8Array }
export interface ChipHandle { update(v: ChipValues): void }
type Picked = { kind: "cell"; i: number } | { kind: "net"; n: number };

const btn = "px-2.5 py-1 rounded border font-mono text-[11px] bg-void/80 backdrop-blur-sm", soft = `${btn} border-rim text-ghost hover:text-pale`;
const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en")} ${n === 1 ? one : many}`;

export default function ChipView({ handle, design, clockHz, other, onLine, onClose, inset }: {
  handle: MutableRefObject<ChipHandle | null>; design: ChipDesign; clockHz: number;
  onLine: (line: number) => void; onClose: () => void;
  /** The board on show, when its real chip is another one. */
  other?: string;
  /** Room kept free at the bottom left, for the small picture of the bench. */
  inset?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), now = useRef<HTMLSpanElement>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [path, setPath] = useState(false), [wires, setWires] = useState(true), [whole, setWhole] = useState(false);
  const s = useRef({ cam: { k: 0, x: 0, y: 0 } as Camera, goal: null as Camera | null, level: new Float32Array(design.nets.length), heat: new Float32Array(design.nets.length), last: null as ChipValues | null, hover: -1, frame: 0, t: 0, phase: 0, w: 0, h: 0, moved: false });

  /** What a selection lights: the cell, the wires on its pins and the cells at their other ends. */
  const only = useMemo(() => {
    if (!picked) return null;
    const nets = new Set<number>(), cells = new Set<number>();
    const add = (n: number) => { if (n < 0) return; nets.add(n); design.cells.forEach((c, i) => { if (c.net === n || c.inputs.includes(n)) cells.add(i); }); };
    if (picked.kind === "net") add(picked.n);
    else { const c = design.cells[picked.i]; cells.add(picked.i); add(c.net); for (const n of c.inputs) if (n >= 0) { nets.add(n); design.cells.forEach((d, i) => { if (d.net === n) cells.add(i); }); } }
    return { nets, cells };
  }, [picked, design]);
  const view = useRef({ only, path, wires, picked }); view.current = { only, path, wires, picked };

  const draw = useCallback((time: number) => {
    const c = canvas.current, g = c?.getContext("2d"), st = s.current; st.frame = 0;
    if (!c || !g || !st.w) return;
    const dt = Math.min(0.05, st.t ? (time - st.t) / 1000 : 0.016), still = reducedMotion(); let more = false; st.t = time;
    if (st.goal) {
      const a = st.goal, f = still ? 1 : 1 - Math.exp(-dt * 5), k = st.cam.k * (a.k / st.cam.k) ** f, mid = (cam: Camera) => ({ x: cam.x + st.w / cam.k / 2, y: cam.y + st.h / cam.k / 2 }), p = mid(st.cam), q = mid(a), x = p.x + (q.x - p.x) * f, y = p.y + (q.y - p.y) * f;
      st.cam = { k, x: x - st.w / k / 2, y: y - st.h / k / 2 };
      if (Math.abs(k / a.k - 1) < 0.002 && Math.abs(x - q.x) * k < 0.5 && Math.abs(y - q.y) * k < 0.5) { st.cam = a; st.goal = null; } else more = true;
    }
    const cool = Math.exp(-dt * 7);
    for (let i = 0; i < st.heat.length; i++) if (st.heat[i] > 0.02) { st.heat[i] *= cool; more = true; } else st.heat[i] = 0;
    const v = view.current;
    if (v.path) { st.phase = still ? 1 : (st.phase + dt / 2.6) % 1; more ||= !still; }
    const dpr = c.width / st.w, look: Look = { level: st.level, heat: st.heat, only: v.only, wires: v.wires, hover: v.picked?.kind === "cell" ? v.picked.i : st.hover, path: v.path && design.path ? { lines: design.path.lines, cells: design.path.cells, phase: st.phase } : null };
    g.setTransform(dpr, 0, 0, dpr, 0, 0); paintChip(g, st.w, st.h, design, st.cam, look);
    if (now.current && v.picked) { const n = v.picked.kind === "cell" ? design.cells[v.picked.i].net : v.picked.n, l = n === -2 ? 255 : n < 0 ? 0 : st.last?.level[n] ?? 0, m = n >= 0 ? st.last?.moved[n] ?? 0 : 0; now.current.textContent = m > 1 ? `switching, 1 for ${Math.round((l / 255) * 100)}% of the time` : l > 127 ? "1" : "0"; }
    if (more) st.frame = requestAnimationFrame(draw); else st.t = 0;
  }, [design]);
  const redraw = useCallback(() => { if (!s.current.frame) s.current.frame = requestAnimationFrame(draw); }, [draw]);
  useEffect(redraw, [redraw, only, path, wires]);
  useEffect(() => { const st = s.current; canvas.current?.focus({ preventScroll: true }); return () => { cancelAnimationFrame(st.frame); st.frame = 0; }; }, []);

  useEffect(() => {
    handle.current = { update(v) { const st = s.current; st.last = v; for (let i = 0; i < st.level.length; i++) { st.level[i] = v.level[i] / 255; if (v.moved[i]) st.heat[i] = 1; } redraw(); } };
    return () => { handle.current = null; };
  }, [handle, redraw]);

  /** What lies over the canvas: the buttons, the card about a selection (on the right, or below on a phone) and the small bench. */
  const margin = useCallback((card: boolean): [number, number, number, number] => { const { w } = s.current; return w < 640 ? [92, 40, card ? 190 : 118, 10] : [52, card ? 316 : 78, card ? 24 : 78, 14]; }, []);
  const go = useCallback((b: Box, instant = false, card = !!view.current.picked) => { const st = s.current; if (!st.w) return; const all = chipBox(design), name = st.w < 640 ? 0 : 50, [t, r, u, l] = margin(card);   // `name`: room for the names of the pins along an edge
    const cam = fitCamera(b, st.w, st.h, [t + (b.y0 <= 0 ? name : 0), r + (b.x1 >= all.x1 ? name : 0), u + (b.y1 >= all.y1 ? name : 0), l + (b.x0 <= 0 ? name : 0)]); if (instant) { st.cam = cam; st.goal = null; } else st.goal = cam; redraw(); }, [redraw, margin, design]);
  const zoom = useCallback((f: number, x = s.current.w / 2, y = s.current.h / 2) => {
    const st = s.current, k = Math.max(0.12, Math.min(14, st.cam.k * f)); st.goal = null; st.moved = true;
    st.cam = { k, x: st.cam.x + x / st.cam.k - x / k, y: st.cam.y + y / st.cam.k - y / k }; redraw();
  }, [redraw]);

  // Size, and the way in: the whole chip first, then down to the part in use.
  useEffect(() => {
    const el = box.current, c = canvas.current; if (!el || !c) return;
    let first = true;
    const size = () => {
      const st = s.current, w = el.clientWidth, h = el.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1); if (!w || !h) return;
      const mid = st.w ? { x: st.cam.x + st.w / st.cam.k / 2, y: st.cam.y + st.h / st.cam.k / 2 } : null;
      st.w = w; st.h = h; c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      if (first) { first = false; go(chipBox(design), true); go(usedBox(design)); } else if (!st.moved) go(usedBox(design), true); else if (mid) st.cam = { k: st.cam.k, x: mid.x - w / st.cam.k / 2, y: mid.y - h / st.cam.k / 2 };
      redraw();
    };
    const o = new ResizeObserver(size); o.observe(el); size();
    return () => o.disconnect();
  }, [design, go, redraw]);

  const at = useMemo(() => new Map(design.cells.map((c, i) => [`${c.x},${c.y},${c.z}`, i])), [design]);
  /** What's under a point of the canvas: a cell, a pad, or the nearest wire. */
  const under = useCallback((px: number, py: number): Picked | null => {
    const { cam } = s.current, x = cam.x + px / cam.k, y = cam.y + py / cam.k, tx = Math.floor(x / TILE), ty = Math.floor(y / TILE), row = Math.floor((y - ty * TILE - CELL.y) / CELL.pitch), inX = x - tx * TILE - CELL.x;
    if (row >= 0 && row < 8 && inX >= -1 && inX <= CELL.w + 1) { const i = at.get(`${tx},${design.chip.height - 1 - ty},${7 - row}`); if (i !== undefined) return { kind: "cell", i }; }
    const pad = design.pads.find((p) => Math.abs(p.x - x) < 11 && Math.abs(p.y - y) < 11); if (pad && pad.net >= 0) return { kind: "net", n: pad.net };
    if (!view.current.wires) return null;
    let best = 5 / cam.k, n = -1;
    design.nets.forEach((net, k) => { const l = net.lines; for (let i = 0; i < l.length; i += 4) { const dx = Math.max(Math.min(l[i], l[i + 2]) - x, 0, x - Math.max(l[i], l[i + 2])), dy = Math.max(Math.min(l[i + 1], l[i + 3]) - y, 0, y - Math.max(l[i + 1], l[i + 3])), d = Math.hypot(dx, dy); if (d < best) { best = d; n = k; } } });
    return n >= 0 ? { kind: "net", n } : null;
  }, [at, design]);

  // Pointer: drag moves, two fingers zoom, a click selects. The wheel listener can't be passive, so it's added by hand.
  const fingers = useRef(new Map<number, { x: number; y: number }>()), travelled = useRef(0);
  useEffect(() => {
    const c = canvas.current; if (!c) return;
    const wheel = (e: WheelEvent) => { e.preventDefault(); const r = c.getBoundingClientRect(); zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX - r.left, e.clientY - r.top); };
    c.addEventListener("wheel", wheel, { passive: false }); return () => c.removeEventListener("wheel", wheel);
  }, [zoom]);
  const spot = (e: React.PointerEvent) => { const r = canvas.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const down = (e: React.PointerEvent) => { fingers.current.set(e.pointerId, spot(e)); travelled.current = fingers.current.size > 1 ? 99 : 0; canvas.current?.setPointerCapture(e.pointerId); };
  const move = (e: React.PointerEvent) => {
    const p = spot(e), st = s.current, f = fingers.current, was = f.get(e.pointerId);
    if (!was) { const u = under(p.x, p.y), h = u?.kind === "cell" ? u.i : -1; canvas.current!.style.cursor = u ? "pointer" : "grab"; if (h !== st.hover) { st.hover = h; redraw(); } return; }
    const other = [...f].find(([id]) => id !== e.pointerId)?.[1];
    if (other) { const a = Math.hypot(was.x - other.x, was.y - other.y), b = Math.hypot(p.x - other.x, p.y - other.y); if (a > 8 && b > 8) zoom(b / a, (p.x + other.x) / 2, (p.y + other.y) / 2); }
    travelled.current += Math.hypot(p.x - was.x, p.y - was.y);
    if (travelled.current > 4) { const part = other ? 0.5 : 1; st.goal = null; st.moved = true; st.cam = { ...st.cam, x: st.cam.x - ((p.x - was.x) / st.cam.k) * part, y: st.cam.y - ((p.y - was.y) / st.cam.k) * part }; canvas.current!.style.cursor = "grabbing"; redraw(); }
    f.set(e.pointerId, p);
  };
  const up = (e: React.PointerEvent) => { const had = fingers.current.delete(e.pointerId); if (had && e.type === "pointerup" && travelled.current <= 4) { const p = spot(e); setPicked(under(p.x, p.y)); } };
  const keys = (e: React.KeyboardEvent) => {
    const step = 60 / s.current.cam.k, pan: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (e.key === "+" || e.key === "=") zoom(1.3); else if (e.key === "-") zoom(1 / 1.3); else if (e.key === "0") { s.current.moved = false; go(usedBox(design)); }
    else if (pan[e.key]) { const st = s.current; st.goal = null; st.moved = true; st.cam = { ...st.cam, x: st.cam.x + pan[e.key][0], y: st.cam.y + pan[e.key][1] }; redraw(); }
    else if (e.key === "Escape" && (picked || path || whole)) { if (picked) setPicked(null); else if (path) setPath(false); else setWhole(false); } else return;
    e.preventDefault(); e.stopPropagation();
  };

  /** Go to a net: the cell that makes it, or the net itself when it comes from a pin. */
  const visit = (n: number) => { const i = design.nets[n]?.from ?? -1; if (i < 0) { setPicked({ kind: "net", n }); return; } setPicked({ kind: "cell", i }); const b = cellBox(design, i), r = TILE * 1.3; go({ x0: b.x0 - r, x1: b.x1 + r, y0: b.y0 - r * 0.8, y1: b.y1 + r * 0.8 }, false, true); s.current.moved = true; };
  const signals = useMemo(() => { const m = new Map<string, number>(); design.nets.forEach((n, i) => { if (n.signal && !/^(part of|made by)/.test(n.signal) && !m.has(n.signal)) m.set(n.signal, i); }); return [...m].sort((a, b) => a[0].localeCompare(b[0], "en", { numeric: true })); }, [design]);

  const cell = picked?.kind === "cell" ? design.cells[picked.i] : null, net = picked ? design.nets[cell ? cell.net : (picked as { n: number }).n] : null, line = cell?.line ?? net?.line ?? null;
  const table = cell && cell.by === "table" ? tableText(cell.table, cell.inputs) : null;
  const inputName = (n: number) => { const x = design.nets[n]; return x?.signal || design.pads.find((p) => p.net === n)?.name || (x && x.from < 0 ? "the carry from the cell below" : "a wire"); };
  const fixed = useMemo(() => isFixed(design), [design]);
  const headroom = design.mhz ? design.mhz * 1e6 / clockHz : null;

  return (
    <div ref={box} className={whole ? "fixed inset-0 z-[70] bg-void" : "absolute inset-0 bg-void"} data-testid="chip-view">
      <canvas ref={canvas} tabIndex={0} role="img" onKeyDown={keys} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
              aria-label={`Inside the chip: ${count(design.cells.length, "logic cell")} of your design, lit by their values. Plus and minus zoom, arrows move, 0 fits. Signals are in the list next to it.`}
              className="block w-full h-full touch-none cursor-grab focus-visible:outline focus-visible:outline-1 focus-visible:outline-phosphor" />

      <div className="absolute inset-x-2 top-2 flex flex-wrap items-start gap-1.5 pointer-events-none [&>*]:pointer-events-auto">
        <button className={`${btn} border-phosphor/50 text-phosphor hover:bg-phosphor/10`} onClick={onClose}>Close the chip</button>
        {signals.length > 0 && <select value="" onChange={(e) => e.target.value && visit(+e.target.value)} aria-label="Find a signal" className={`${soft} max-w-[11rem] sm:max-w-[9.5rem]`}><option value="">Find a signal…</option>{signals.map(([name, n]) => <option key={name} value={n}>{name}</option>)}</select>}
        {design.path && <button className={`${btn} ${path ? "border-warn/60 text-warn" : "border-rim text-ghost hover:text-pale"}`} aria-pressed={path} onClick={() => { setPath(!path); if (!path) { setPicked(null); s.current.moved = false; go(usedBox(design), false, true); } }}>Slowest path</button>}
        <button className={`${soft} ml-auto`} aria-pressed={whole} onClick={() => setWhole(!whole)}>{whole ? "Smaller" : "Full screen"}</button>
      </div>
      <div className="absolute right-2 top-[5.25rem] sm:top-11 flex flex-col items-stretch gap-1.5">
        <button className={soft} onClick={() => zoom(1.4)} aria-label="Zoom in">+</button><button className={soft} onClick={() => zoom(1 / 1.4)} aria-label="Zoom out">−</button>
        <button className={soft} onClick={() => { s.current.moved = false; go(usedBox(design)); }} title="Show the part in use">Fit</button><button className={soft} onClick={() => { s.current.moved = true; go(chipBox(design)); }} title="Show the whole chip">All</button>
        <button className={`${btn} ${wires ? "border-phosphor/40 text-phosphor" : "border-rim text-ghost"}`} aria-pressed={wires} onClick={() => setWires(!wires)} title="Show the wires">Wires</button>
      </div>

      {!picked && !path && (
        <p className={`absolute bottom-2 right-2 ${inset ? "left-[8.75rem] sm:left-[12.75rem]" : "left-2"} rounded border border-rim bg-void/85 backdrop-blur-sm px-2.5 py-1.5 text-[11px] text-ghost leading-snug`}>
          <b className="font-mono font-normal text-bright">{count(design.cells.length, "logic cell")}</b> of {design.chip.cells.toLocaleString("en")}, {count(design.ffs, "flip-flop")}: your design, where it was really placed on an {design.chip.name}, and running. {fixed ? "Every output is a fixed 0 or 1, so the chip has nothing to work out yet. Use an input or a register and its cells show up here." : "Bright is 1. Pick a cell or a wire."}{other && <> The {other} has a different chip, so on it your design would be laid out differently.</>}
          {design.mhz && <span className="text-dim"> It could run at {design.mhz} MHz{headroom && headroom > 2 ? `, ${headroom >= 1e4 ? `${Math.round(headroom / 1000).toLocaleString("en")},000` : Math.round(headroom).toLocaleString("en")} times the clock here` : ""}.</span>}
        </p>
      )}
      {(picked || path) && <div className={`absolute bottom-2 right-2 ${inset ? "left-[8.5rem] sm:left-auto" : "left-2 sm:left-auto"} sm:w-72 max-h-[62%] overflow-auto rounded-lg border border-rim bg-void/90 backdrop-blur-sm p-3 text-[11.5px] text-ghost space-y-1.5`} aria-live="polite">
        {path && design.path && !picked ? <>
          <p className="font-mono text-[12px] text-warn">{design.path.ns} ns</p>
          <p>The longest way from one flip-flop to the next: from <b className="text-pale">{design.path.from}</b> to <b className="text-pale">{design.path.to}</b>, through {count(design.path.cells.length, "cell")}. The clock can&apos;t tick faster than this.</p>
          <p className="font-mono text-[10.5px] text-dim">{design.path.steps.filter((x) => x.kind === "routing").reduce((a, x) => a + x.ns, 0).toFixed(1)} ns in wires, {design.path.steps.filter((x) => x.kind === "logic").reduce((a, x) => a + x.ns, 0).toFixed(1)} ns in cells</p>
        </> : <>
          <div className="flex items-start justify-between gap-2"><p className="font-mono text-[12.5px] text-bright break-all">{cell ? cell.signal : inputName((picked as { n: number }).n)}</p><button onClick={() => setPicked(null)} aria-label="Close" className="text-dim hover:text-pale min-w-6 min-h-6 -mt-1 -mr-1">×</button></div>
          <p aria-live="off">Now: <span ref={now} className="font-mono text-phosphor">0</span></p>
          {cell ? <>
            {table && <p>{cell.ff ? "A flip-flop. At each clock edge it takes" : "Works out"} <code className="font-mono text-pale">{table.text}</code></p>}
            {!table && <p>The carry of an adder or comparison, on its way up the column.</p>}
            {table && table.used.length > 0 && <ul className="font-mono text-[11px]">{table.used.map((i, k) => <li key={i} className="flex items-center gap-1.5"><span className="text-dim">{"abcd"[k]}</span><button className="text-info hover:underline text-left break-all min-h-6 min-w-6" onClick={() => visit(cell.inputs[i])}>{inputName(cell.inputs[i])}</button></li>)}</ul>}
            <p className="text-dim">Column {cell.x}, row {cell.y}, cell {cell.z}{cell.carry && table ? ", with a carry" : ""}. {net ? `Feeds ${count(net.to.length, "cell")}.` : ""}</p>
          </> : <p className="text-dim">A wire{net && net.from < 0 ? " from a pin of the chip" : ""}, feeding {count(net?.to.length ?? 0, "cell")}.</p>}
          {line !== null && <button className={`${btn} border-info/40 text-info hover:bg-info/10`} onClick={() => { setWhole(false); onLine(line); }}>Go to line {line}</button>}
        </>}
      </div>}
    </div>
  );
}
