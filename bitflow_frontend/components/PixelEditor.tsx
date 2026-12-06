"use client";
/**
 * components/PixelEditor.tsx — the pieces both pixel editors share (AvatarEditor 12×12, the banner in LookEditor 48×12):
 * a paintable grid, pen and fill tools with left-right mirroring, undo/redo (Ctrl+Z, Ctrl+Shift+Z or Ctrl+Y), and the
 * ink and palette picker. Cells are 0–3, indices into a 4-colour palette (0 = background).
 */
import { useCallback, useState } from "react";
import { PRESETS } from "@/lib/avatar";

export type Tool = "pen" | "fill";

/** `cells` after using `tool` with `ink` on cell `i` of a w×h grid (mirrored across the vertical middle if asked). */
export function applyTool(cells: number[], w: number, h: number, i: number, ink: number, tool: Tool, mirror: boolean): number[] {
  const out = cells.slice();
  const starts = mirror ? [i, Math.floor(i / w) * w + (w - 1 - (i % w))] : [i];
  for (const s of starts) {
    if (tool === "pen") { out[s] = ink; continue; }
    const target = out[s];
    if (target === ink) continue;
    const stack = [s];
    while (stack.length) {
      const k = stack.pop()!;
      if (out[k] !== target) continue;
      out[k] = ink;
      const x = k % w, y = Math.floor(k / w);
      if (x > 0) stack.push(k - 1);
      if (x < w - 1) stack.push(k + 1);
      if (y > 0) stack.push(k - w);
      if (y < h - 1) stack.push(k + w);
    }
  }
  return out;
}

/** A value with undo and redo. `begin()` before a stroke records one step however many cells the stroke paints. */
export function useUndo<T>(initial: () => T) {
  const [s, setS] = useState(() => ({ past: [] as T[], now: initial(), future: [] as T[] }));
  const begin = useCallback(() => setS((x) => ({ past: [...x.past.slice(-49), x.now], now: x.now, future: [] })), []);
  const set = useCallback((f: (t: T) => T) => setS((x) => ({ ...x, now: f(x.now) })), []);
  const replace = useCallback((t: T) => setS((x) => ({ past: [...x.past.slice(-49), x.now], now: t, future: [] })), []);
  const undo = useCallback(() => setS((x) => x.past.length ? { past: x.past.slice(0, -1), now: x.past[x.past.length - 1], future: [x.now, ...x.future] } : x), []);
  const redo = useCallback(() => setS((x) => x.future.length ? { past: [...x.past, x.now], now: x.future[0], future: x.future.slice(1) } : x), []);
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const k = e.key.toLowerCase();
    if (k === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
    else if ((k === "z" && e.shiftKey) || k === "y") { e.preventDefault(); redo(); }
  };
  return { value: s.now, begin, set, replace, undo, redo, canUndo: s.past.length > 0, canRedo: s.future.length > 0, onKeyDown };
}

/** The paintable grid. `cell` fixes the cell size in px; without it the grid fills its box's width. */
export function PixelGrid({ w, h, cells, palette, cell, label, cellName = "Pixel", onStroke, onPaint }: {
  w: number; h: number; cells: number[]; palette: readonly string[]; cell?: number; label: string; cellName?: string;
  onStroke: () => void; onPaint: (i: number) => void;
}) {
  const [painting, setPainting] = useState(false);
  return (
    <div role="grid" aria-label={label} onPointerUp={() => setPainting(false)} onPointerLeave={() => setPainting(false)}
         className={`grid select-none touch-none border border-rim rounded ${cell ? "shrink-0" : "w-full"}`}
         style={{ gridTemplateColumns: cell ? `repeat(${w}, ${cell}px)` : `repeat(${w}, minmax(0, 1fr))`, background: palette[0] }}>
      {Array.from({ length: w * h }, (_, i) => (
        <button key={i} type="button" aria-label={`${cellName} ${Math.floor(i / w) + 1},${(i % w) + 1}`}
                onPointerDown={(e) => { e.preventDefault(); e.currentTarget.releasePointerCapture(e.pointerId); onStroke(); setPainting(true); onPaint(i); }}
                onPointerEnter={() => painting && onPaint(i)}
                className="aspect-square outline outline-1 outline-white/5"
                style={{ width: cell, height: cell, background: cells[i] ? palette[cells[i]] : "transparent" }} />
      ))}
    </div>
  );
}

/** Ink swatches (each with a colour picker), palette presets, pen/fill, mirror, undo and redo. */
export function PixelTools({ palette, ink, setInk, setColour, setPalette, tool, setTool, mirror, setMirror, undo, redo, canUndo, canRedo, name }: {
  palette: readonly string[]; ink: number; setInk: (k: number) => void; setColour: (k: number, c: string) => void; setPalette: (p: [string, string, string, string]) => void;
  tool: Tool; setTool: (t: Tool) => void; mirror: boolean; setMirror: (m: boolean) => void;
  undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean; name: string;
}) {
  const btn = "px-2.5 py-1 rounded border border-rim text-ghost hover:text-bright disabled:opacity-40";
  return (
    <div className="space-y-3 text-[11px]">
      <div>
        <div className="text-ghost uppercase tracking-wider text-[10px] mb-1">Ink (click a swatch, then paint)</div>
        <div className="flex gap-2">
          {[0, 1, 2, 3].map((k) => (
            <label key={k} className={`flex flex-col items-center gap-1 p-1 rounded border cursor-pointer ${ink === k ? "border-phosphor" : "border-rim"}`}>
              <input type="radio" name={`${name}-ink`} className="sr-only" checked={ink === k} onChange={() => setInk(k)} />
              <input type="color" value={palette[k]} onClick={() => setInk(k)} onChange={(e) => setColour(k, e.target.value)} aria-label={k ? `Colour ${k}` : "Background"}
                     className="w-8 h-6 bg-transparent border-0 p-0 cursor-pointer" />
              <span className="text-dim text-[9px]">{k ? `ink ${k}` : "erase"}</span>
            </label>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((p, i) => (
          <button key={i} type="button" onClick={() => setPalette([...p] as [string, string, string, string])} aria-label={`Palette ${i + 1}`}
                  className="flex rounded overflow-hidden border border-rim hover:border-phosphor">
            {p.map((c) => <span key={c} className="w-3 h-5" style={{ background: c }} />)}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div role="radiogroup" aria-label="Tool" className="flex rounded border border-rim overflow-hidden">
          {(["pen", "fill"] as const).map((t) => (
            <button key={t} type="button" role="radio" aria-checked={tool === t} onClick={() => setTool(t)}
                    className={`px-2.5 py-1 capitalize ${tool === t ? "bg-phosphor/15 text-phosphor" : "text-ghost hover:text-bright"}`}>{t}</button>
          ))}
        </div>
        <button type="button" onClick={undo} disabled={!canUndo} className={btn} title="Ctrl+Z">Undo</button>
        <button type="button" onClick={redo} disabled={!canRedo} className={btn} title="Ctrl+Shift+Z">Redo</button>
      </div>
      <label className="flex items-center gap-2 text-ghost"><input type="checkbox" checked={mirror} onChange={(e) => setMirror(e.target.checked)} /> Mirror left and right</label>
    </div>
  );
}
