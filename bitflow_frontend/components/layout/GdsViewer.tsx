"use client";
/**
 * components/layout/GdsViewer.tsx — the routed chip itself, drawn from its GDS: zoom, pan, switch layers on and off,
 * see which standard cell is under the pointer, and cut a line across it to see the layers from the side.
 *
 * The file is fetched and parsed in a worker (lib/gds/load.ts). Drawing is canvas 2D: each cell's shapes on one layer
 * are one cached Path2D, drawn once per placed copy with that copy's transform; copies off screen are skipped, and
 * copies smaller than LOD_PX are drawn as plain boxes, which is what keeps a whole chip quick to draw.
 * Controls match components/ChipViewer.tsx: drag to pan, Ctrl+scroll (or pinch) to zoom, double-click, + − 0 and arrows.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadGds } from "@/lib/gds/load";
import { boxThrough, isEmpty, mul, type Box, type Cell, type Gds, type Mat } from "@/lib/gds/parse";
import { GROUP_NAMES, layerInfo, type LayerGroup } from "@/lib/gds/sky130";
import { crossSection, type Cut } from "@/lib/gds/cut";
import { PixelSpinner } from "@/components/pixel/PixelLoader";

const LOD_PX = 6;
const NICE = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500];
const ALPHA: Record<LayerGroup, number> = { well: 0.35, device: 0.6, local: 0.55, metal: 0.5, via: 0.85, outline: 1, other: 0.5 };
const GROUP_ORDER: LayerGroup[] = ["metal", "via", "local", "device", "well", "outline", "other"];

type View = { s: number; ox: number; oy: number };   // px per µm, and where the world origin lands (y up)

export default function GdsViewer({ url, name }: { url: string; name: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [file, setFile] = useState<{ gds?: Gds; ms?: number; error?: string }>({});
  const [on, setOn] = useState<Record<string, boolean>>({});
  const [size, setSize] = useState({ w: 0, h: 0 });
  const view = useRef<View>({ s: 1, ox: 0, oy: 0 });
  const fitS = useRef(1);
  const [, setTick] = useState(0);                 // re-render the scale bar and zoom readout
  const paths = useRef(new Map<string, Path2D>());
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const [hover, setHover] = useState<{ name: string; box: Box } | null>(null);
  const [pointer, setPointer] = useState<[number, number] | null>(null);
  const [cutting, setCutting] = useState(false);
  const [cutFrom, setCutFrom] = useState<[number, number] | null>(null);
  const [cut, setCut] = useState<Cut | null>(null);
  const [drawMs, setDrawMs] = useState<number | null>(null);
  const cutEnd = cutting && cutFrom ? pointer : null;   // the pointer only redraws the chip while a cut is being placed

  // ---- load ----
  useEffect(() => {
    const ac = new AbortController();
    setFile({}); paths.current.clear(); setCut(null);
    loadGds(url, ac.signal).then(({ gds, ms }) => {
      const keys = new Set<string>();
      for (const c of Object.values(gds.cells)) for (const k of Object.keys(c.layers)) keys.add(k);
      setOn(Object.fromEntries([...keys].map((k) => [k, layerInfo(k).on])));
      setFile({ gds, ms });
    }).catch((e) => { if (e?.name !== "AbortError") setFile({ error: e instanceof Error ? e.message : String(e) }); });
    return () => ac.abort();
  }, [url]);
  const gds = file.gds;

  const layers = useMemo(() => Object.keys(on).map(layerInfo).sort((a, b) => a.order - b.order), [on]);

  // world boxes of the top cell's placed copies, for the pointer read-out
  const refBoxes = useMemo(() => gds ? gds.cells[gds.top].refs.map((r) => ({ name: r.cell, box: boxThrough(r.m, gds.cells[r.cell]?.box ?? [0, 0, 0, 0]) })) : [], [gds]);

  // ---- size and fit ----
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => { const w = el.clientWidth; setSize({ w, h: Math.round(Math.max(280, Math.min(600, w * 0.8))) }); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const fit = useCallback(() => {
    if (!gds || !size.w) return;
    const [x0, y0, x1, y1] = gds.cells[gds.top].box;
    const s = Math.min(size.w / (x1 - x0), size.h / (y1 - y0)) * 0.94;
    fitS.current = s;
    view.current = { s, ox: (size.w - (x1 - x0) * s) / 2 - x0 * s, oy: (size.h + (y1 - y0) * s) / 2 + y0 * s };
  }, [gds, size]);
  useEffect(() => { fit(); setTick((t) => t + 1); }, [fit]);

  // ---- drawing ----
  const pathFor = (cell: Cell, key: string) => {
    const id = `${cell.name}\n${key}`;
    let p = paths.current.get(id);
    if (!p) {
      p = new Path2D();
      const { xy, start } = cell.layers[key];
      for (let i = 0; i < start.length; i++) {
        const a = start[i], b = i + 1 < start.length ? start[i + 1] : xy.length;
        p.moveTo(xy[a], xy[a + 1]);
        for (let j = a + 2; j < b; j += 2) p.lineTo(xy[j], xy[j + 1]);
        p.closePath();
      }
      paths.current.set(id, p);
    }
    return p;
  };

  const draw = useCallback(() => {
    const c = canvas.current;
    if (!c || !gds || !size.w) return;
    const t0 = performance.now();
    const dpr = window.devicePixelRatio || 1;
    const W = Math.round(size.w * dpr), H = Math.round(size.h * dpr);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const ctx = c.getContext("2d")!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#05080b";
    ctx.fillRect(0, 0, W, H);
    const { s, ox, oy } = view.current;
    const V: Mat = [s * dpr, 0, 0, -s * dpr, ox * dpr, oy * dpr];

    // which copies are on screen: open ones are drawn in full, tiny ones as boxes
    const open: { cell: Cell; m: Mat }[] = [];
    const tiny = new Path2D();
    let tinyCount = 0;
    const walk = (name: string, m: Mat, depth: number) => {
      const cell = gds.cells[name];
      if (!cell) return;
      const b = boxThrough(m, cell.box);
      if (isEmpty(b) || b[2] < 0 || b[0] > W || b[3] < 0 || b[1] > H) return;
      if (depth > 0 && Math.max(b[2] - b[0], b[3] - b[1]) < LOD_PX * dpr) { tiny.rect(b[0], b[1], b[2] - b[0], b[3] - b[1]); tinyCount++; return; }
      open.push({ cell, m });
      for (const r of cell.refs) walk(r.cell, mul(m, r.m), depth + 1);
    };
    walk(gds.top, V, 0);
    if (tinyCount) {
      ctx.fillStyle = "#1c2833"; ctx.fill(tiny);
      ctx.strokeStyle = "#2b3a48"; ctx.lineWidth = 1; ctx.stroke(tiny);
    }
    for (const l of layers) {
      if (!on[l.key]) continue;
      ctx.globalAlpha = ALPHA[l.group];
      ctx.fillStyle = l.colour; ctx.strokeStyle = l.colour;
      for (const { cell, m } of open) {
        if (!cell.layers[l.key]) continue;
        ctx.setTransform(...m);
        if (l.group === "outline") { ctx.lineWidth = 1 / Math.hypot(m[0], m[1]); ctx.stroke(pathFor(cell, l.key)); }
        else ctx.fill(pathFor(cell, l.key));
      }
    }
    // overlays in screen pixels
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    const sx = (x: number) => ox + x * s, sy = (y: number) => oy - y * s;
    const line = cut ? (cut.axis === "h" ? [cut.from, cut.at, cut.to, cut.at] : [cut.at, cut.from, cut.at, cut.to])
      : cutFrom && cutEnd ? snapCut(cutFrom, cutEnd) : null;
    if (line) {
      ctx.strokeStyle = "#00e87a"; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(sx(line[0]), sy(line[1])); ctx.lineTo(sx(line[2]), sy(line[3])); ctx.stroke();
      ctx.setLineDash([]);
    }
    setDrawMs(Math.round(performance.now() - t0));
  }, [gds, size, layers, on, cut, cutFrom, cutEnd]);

  const frame = useRef(0);
  const redraw = useCallback(() => { cancelAnimationFrame(frame.current); frame.current = requestAnimationFrame(() => { draw(); setTick((t) => t + 1); }); }, [draw]);
  useEffect(() => { redraw(); }, [redraw]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  // ---- navigation ----
  const zoomAt = useCallback((f: number, px = size.w / 2, py = size.h / 2) => {
    const v = view.current;
    const s = Math.min(fitS.current * 2000, Math.max(fitS.current * 0.5, v.s * f));
    const k = s / v.s;
    view.current = { s, ox: px - (px - v.ox) * k, oy: py - (py - v.oy) * k };
    redraw();
  }, [size, redraw]);
  const panBy = (dx: number, dy: number) => { view.current = { ...view.current, ox: view.current.ox + dx, oy: view.current.oy + dy }; redraw(); };

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;   // plain scroll still scrolls the page
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(e.deltaY < 0 ? 1.25 : 0.8, e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt, gds]);

  const world = (e: React.PointerEvent | React.MouseEvent): [number, number] => {
    const r = canvas.current!.getBoundingClientRect(), v = view.current;
    return [(e.clientX - r.left - v.ox) / v.s, (v.oy - (e.clientY - r.top)) / v.s];
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (d) {
      // while dragging, slide the last frame; the full redraw waits for the release
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      view.current = { ...view.current, ox: d.ox + dx, oy: d.oy + dy };
      if (canvas.current) canvas.current.style.transform = `translate(${dx}px, ${dy}px)`;
      return;
    }
    const p = world(e);
    setPointer(p);
    let hit: { name: string; box: Box } | null = null;
    for (const r of refBoxes) if (p[0] >= r.box[0] && p[0] <= r.box[2] && p[1] >= r.box[1] && p[1] <= r.box[3]) { hit = r; break; }
    setHover((h) => (h?.box === hit?.box ? h : hit));
  };
  const onDown = (e: React.PointerEvent) => {
    if (cutting) {
      const p = world(e);
      if (!cutFrom) { setCutFrom(p); return; }
      const [x0, y0, x1, y1] = snapCut(cutFrom, p);
      setCut(y0 === y1 ? { axis: "h", at: y0, from: Math.min(x0, x1), to: Math.max(x0, x1) } : { axis: "v", at: x0, from: Math.min(y0, y1), to: Math.max(y0, y1) });
      setCutFrom(null); setCutting(false);
      return;
    }
    (e.target as Element).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, ox: view.current.ox, oy: view.current.oy };
    setHover(null);
  };
  const startCut = () => { setCutting((c) => !c); setCutFrom(null); };

  const section = useMemo(() => (gds && cut ? crossSection(gds, cut) : null), [gds, cut]);
  const zoomed = view.current.s > fitS.current * 1.01;
  const bar = NICE.find((n) => n * view.current.s >= 60) ?? NICE[NICE.length - 1];
  const groups = GROUP_ORDER.map((g) => ({ g, items: layers.filter((l) => l.group === g) })).filter((x) => x.items.length);
  const setGroup = (g: LayerGroup, v: boolean) => setOn((o) => ({ ...o, ...Object.fromEntries(layers.filter((l) => l.group === g).map((l) => [l.key, v])) }));

  if (file.error) return <p role="alert" className="rounded border border-rim px-3 py-2 font-mono text-[12px] text-warn">{file.error}</p>;

  return (
    <div className="space-y-2">
      <div ref={wrap} className="relative w-full overflow-hidden rounded">
        {!gds && <div className="flex items-center justify-center gap-2 rounded border border-rim bg-black font-mono text-[12px] text-ghost" style={{ height: size.h || 320 }}><PixelSpinner /> Reading the GDS…</div>}
        {gds && (
          <canvas ref={canvas} tabIndex={0} role="img"
                  aria-label={`${name}: the routed layout, ${gds.instances} placed cells. Plus and minus zoom, arrows pan, 0 fits, C cuts a cross-section.`}
                  style={{ width: size.w, height: size.h, touchAction: zoomed ? "none" : "pan-y" }}
                  className={`block select-none rounded border border-rim outline-none focus-visible:ring-1 focus-visible:ring-info ${cutting ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"}`}
                  onPointerDown={onDown} onPointerMove={onMove}
                  onPointerUp={() => { if (!drag.current) return; drag.current = null; if (canvas.current) canvas.current.style.transform = ""; redraw(); }}
                  onPointerLeave={() => { setHover(null); setPointer(null); }}
                  onDoubleClick={(e) => { if (cutting) return; const r = e.currentTarget.getBoundingClientRect(); zoomAt(2, e.clientX - r.left, e.clientY - r.top); }}
                  onKeyDown={(e) => {
                    const st = size.w / 8, keys: Record<string, () => void> = {
                      "+": () => zoomAt(1.5), "=": () => zoomAt(1.5), "-": () => zoomAt(1 / 1.5), "0": () => { fit(); redraw(); },
                      ArrowLeft: () => panBy(st, 0), ArrowRight: () => panBy(-st, 0), ArrowUp: () => panBy(0, st), ArrowDown: () => panBy(0, -st),
                      c: startCut, C: startCut, Escape: () => { setCutting(false); setCutFrom(null); },
                    };
                    if (keys[e.key]) { e.preventDefault(); keys[e.key](); }
                  }} />
        )}
        {gds && (
          <>
            {hover && !cutting && (
              <div className="pointer-events-none absolute border-[1.5px] border-bright" aria-hidden
                   style={{ left: view.current.ox + hover.box[0] * view.current.s, top: view.current.oy - hover.box[3] * view.current.s,
                            width: (hover.box[2] - hover.box[0]) * view.current.s, height: (hover.box[3] - hover.box[1]) * view.current.s }} />
            )}
            <div className="pointer-events-none absolute bottom-2 left-2 rounded bg-black/70 px-1.5 py-0.5 font-mono text-[10px] text-bright">
              <div className="h-1 border-x border-b border-bright" style={{ width: bar * view.current.s }} />{bar} µm
            </div>
            <div className="pointer-events-none absolute right-2 top-2 max-w-[70%] truncate rounded bg-black/70 px-1.5 py-0.5 font-mono text-[10px] text-bright" aria-live="polite">
              {cutting ? (cutFrom ? "click where the cut ends" : "click where the cut starts") : hover ? hover.name : pointer ? `${pointer[0].toFixed(2)}, ${pointer[1].toFixed(2)} µm` : null}
            </div>
          </>
        )}
      </div>

      {gds && (
        <div className="flex flex-wrap items-center gap-1 font-mono text-[11px]">
          <button onClick={() => zoomAt(1 / 1.5)} aria-label="Zoom out" className="w-7 rounded border border-rim text-ghost hover:text-bright">−</button>
          <span className="w-14 text-center text-dim">{(view.current.s / fitS.current).toFixed(1)}×</span>
          <button onClick={() => zoomAt(1.5)} aria-label="Zoom in" className="w-7 rounded border border-rim text-ghost hover:text-bright">+</button>
          <button onClick={() => { fit(); redraw(); }} className="rounded border border-rim px-2 text-ghost hover:text-bright">Fit</button>
          <button onClick={startCut} aria-pressed={cutting}
                  className={`rounded border px-2 ${cutting ? "border-phosphor/60 bg-phosphor/10 text-phosphor" : "border-rim text-ghost hover:text-bright"}`}>
            {cutting ? "Cancel cut" : "Cut a cross-section"}
          </button>
          <span className="ml-auto text-dim">{gds.instances.toLocaleString()} cells · {gds.polygons.toLocaleString()} shapes · read in {file.ms} ms{drawMs !== null ? ` · drawn in ${drawMs} ms` : ""}</span>
        </div>
      )}

      {section && cut && <CutView section={section} cut={cut} onClose={() => setCut(null)} />}

      {gds && (
        <fieldset className="grid gap-x-4 gap-y-2 rounded border border-rim p-2 font-mono text-[11px] sm:grid-cols-2 lg:grid-cols-3">
          <legend className="px-1 text-dim">Layers</legend>
          {groups.map(({ g, items }) => (
            <div key={g}>
              <div className="mb-0.5 flex items-center gap-2 text-dim">
                <span>{GROUP_NAMES[g]}</span>
                <button onClick={() => setGroup(g, true)} className="hover:text-bright">all</button>
                <button onClick={() => setGroup(g, false)} className="hover:text-bright">none</button>
              </div>
              {items.map((l) => (
                <label key={l.key} title={l.about} className="flex cursor-pointer items-center gap-1.5 py-px text-pale hover:text-bright">
                  <input type="checkbox" checked={!!on[l.key]} onChange={(e) => setOn((o) => ({ ...o, [l.key]: e.target.checked }))} className="accent-phosphor" />
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ background: l.colour, opacity: on[l.key] ? 1 : 0.35 }} aria-hidden />
                  {l.name}
                </label>
              ))}
            </div>
          ))}
        </fieldset>
      )}
    </div>
  );
}

/** A cut's two ends, snapped to whichever of horizontal or vertical is closer. */
function snapCut(a: [number, number], b: [number, number]): [number, number, number, number] {
  return Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) ? [a[0], a[1], b[0], a[1]] : [a[0], a[1], a[0], b[1]];
}

/** Side-view labels from the bottom up, skipping any that would overlap the one below (the thin layers near the silicon). */
function labelRows<T extends { y: number }>(rows: T[]): T[] {
  const kept: T[] = [];
  for (const r of [...rows].sort((a, b) => b.y - a.y)) if (!kept.length || kept[kept.length - 1].y - r.y >= 11) kept.push(r);
  return kept;
}

/** The side view of a cut: each layer at its height in the sky130 stack, where the cut crosses it. */
function CutView({ section, cut, onClose }: { section: ReturnType<typeof crossSection>; cut: Cut; onClose: () => void }) {
  const W = 640, H = 200, left = 52, pad = 10;
  const zMin = Math.min(-1, ...section.map((l) => l.z)), zMax = Math.max(6.7, ...section.map((l) => l.z + l.t));
  const X = (u: number) => left + ((u - cut.from) / (cut.to - cut.from || 1)) * (W - left - pad);
  const Y = (z: number) => H - 22 - ((z - zMin) / (zMax - zMin)) * (H - 22 - pad);
  return (
    <figure className="rounded border border-rim bg-black p-2">
      <figcaption className="mb-1 flex flex-wrap items-center gap-x-2 font-mono text-[11px] text-ghost">
        <span>Cross-section along {cut.axis === "h" ? `y = ${cut.at.toFixed(2)}` : `x = ${cut.at.toFixed(2)}`} µm, {(cut.to - cut.from).toFixed(2)} µm long</span>
        <span className="text-dim">· heights to scale with each other, not with the length</span>
        <button onClick={onClose} className="ml-auto text-dim hover:text-bright">close</button>
      </figcaption>
      {section.length === 0 ? <p className="font-mono text-[11px] text-dim">The cut crosses no layers with a height.</p> : (
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Layers the cut crosses: ${section.map((l) => l.name).join(", ")}`}>
          <line x1={left} x2={W - pad} y1={Y(0)} y2={Y(0)} stroke="#334155" strokeDasharray="3 3" />
          <text x={W - pad} y={Y(0) - 3} fontSize={9} fill="#64748b" fontFamily="monospace" textAnchor="end">silicon surface</text>
          {section.map((l) => (
            <g key={l.key}>
              {l.spans.map(([a, b], i) => (
                <rect key={i} x={X(a)} width={Math.max(0.6, X(b) - X(a))} y={Y(l.z + l.t)} height={Math.max(1, Y(l.z) - Y(l.z + l.t))} fill={l.colour} opacity={0.85}>
                  <title>{`${l.name}: ${(b - a).toFixed(3)} µm`}</title>
                </rect>
              ))}
            </g>
          ))}
          {labelRows(section.map((l) => ({ key: l.key, name: l.name, colour: l.colour, y: (Y(l.z) + Y(l.z + l.t)) / 2 + 3 }))).map((l) => (
            <text key={l.key} x={4} y={l.y} fontSize={9} fill={l.colour} fontFamily="monospace">{l.name}</text>
          ))}
          <text x={left} y={H - 6} fontSize={9} fill="#94a3b8" fontFamily="monospace">{cut.from.toFixed(1)} µm</text>
          <text x={W - pad} y={H - 6} fontSize={9} fill="#94a3b8" fontFamily="monospace" textAnchor="end">{cut.to.toFixed(1)} µm</text>
        </svg>
      )}
    </figure>
  );
}
