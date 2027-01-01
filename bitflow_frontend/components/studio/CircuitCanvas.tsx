"use client";
/**
 * components/studio/CircuitCanvas.tsx — the drawing area of the circuit editor (components/studio/CircuitTool.tsx):
 * parts, wires and notes, and what the mouse does to them.
 */
import { useEffect, useRef, useState } from "react";
import { compile, type PinRef, type Circuit, type Wire, width, pinWidth, pins, type Note } from "@/lib/studio/circuit";
import { GateSim, toNumber } from "@/lib/gate-sim";
import { pinPos, pathOf, NONE, move, merge, junctions, inRect, forward, SNAP, type Point, wireRoute, type Selection, noteSize, noteLines } from "@/lib/studio/circuit-edit";
import PartView, { hex } from "@/components/studio/CircuitParts";

export const VIEW = { w: 860, h: 520 };
export const ZOOM = { min: 0.25, max: 3 };
export const uid = (p: string) => `${p}${Math.random().toString(36).slice(2, 8)}`;
export const snap = (v: number) => Math.round(v / SNAP) * SNAP;
// ── Tool ──────────────────────────────────────────────────────────────────────
export type Live = { sim: GateSim; bitsOf: ReturnType<typeof compile>["bitsOf"]; } | null;
export type View = { x: number; y: number; z: number; };
// ── Canvas ─────────────────────────────────────────────────────────────────────
export type Drag = { kind: "move"; group: string; x: number; y: number; base: Circuit; sel: Selection; dx: number; dy: number; } |
{ kind: "wire"; from: PinRef; isOutput: boolean; x: number; y: number; } |
{ kind: "bend"; group: string; id: string; base: Circuit; } |
{ kind: "box"; x1: number; y1: number; x2: number; y2: number; add: boolean; base: Selection; } |
{ kind: "pan"; cx: number; cy: number; view: View; } |
  null;
export function Canvas({ c, edit, sel, setSel, live, inputs, drive, pulse, view, setView, onKey, hot, onOpen, iec }: {
  c: Circuit; edit: (c: Circuit, group?: string) => void; sel: Selection; setSel: (s: Selection) => void; live: Live;
  inputs: Record<string, number>; drive: (label: string, v: number) => void; pulse: (labels: string[]) => void;
  view: View; setView: (v: View | ((v: View) => View)) => void; onKey: (e: React.KeyboardEvent) => void;
  /** The longest path, highlighted. */
  hot: { parts: Set<string>; wires: Set<string>; } | null;
  /** Open a block instance's definition. */
  onOpen: (block: string) => void;
  /** IEC rectangular gate symbols. */
  iec: boolean;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag>(null);
  const space = useRef(false);
  const gesture = useRef(0);
  const vb = { x: view.x, y: view.y, w: VIEW.w / view.z, h: VIEW.h / view.z };

  const toSvg = (e: { clientX: number; clientY: number; }) => {
    const ctm = svg.current?.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  };
  const capture = (e: React.PointerEvent) => { try { svg.current?.setPointerCapture(e.pointerId); } catch { /* not an active pointer */ } };
  const focus = () => box.current?.focus({ preventScroll: true });
  const byId = new Map(c.parts.map((p) => [p.id, p]));
  /** An output pin's current value (a bus as a number). */
  const valueOf = (r: PinRef) => { const bits = live?.bitsOf(r); return live && bits ? toNumber(bits.map((b) => live.sim.net(b))) : 0; };
  const has = (list: string[], id: string) => list.includes(id);

  // Ctrl/Cmd+wheel zooms around the pointer (a native listener: React's wheel handlers can't preventDefault)
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
      setView((v) => {
        const z = Math.max(ZOOM.min, Math.min(ZOOM.max, v.z * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
        const px = v.x + fx * (VIEW.w / v.z), py = v.y + fy * (VIEW.h / v.z); // the point under the cursor stays put
        return { x: px - fx * (VIEW.w / z), y: py - fy * (VIEW.h / z), z };
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [setView]);

  /** The nearest pin within `r` px of (x, y), optionally only those `ok` accepts. */
  const pinAt = (x: number, y: number, r = 9, ok?: (ref: PinRef, isOutput: boolean) => boolean): { ref: PinRef; isOutput: boolean; } | null => {
    let best: { ref: PinRef; isOutput: boolean; } | null = null, bestD = r;
    for (const p of c.parts) {
      const { inputs: ins, outputs: outs } = pins(p);
      for (const pin of [...ins, ...outs]) {
        const q = pinPos(p, pin), d = Math.hypot(q.x - x, q.y - y), isOutput = outs.includes(pin);
        if (d <= bestD && (!ok || ok({ part: p.id, pin }, isOutput))) { best = { ref: { part: p.id, pin }, isOutput }; bestD = d; }
      }
    }
    return best;
  };
  /** While wiring: the pins the wire can end on (other direction, another part), and the one it snaps to. */
  const wiring = drag?.kind === "wire" ? { part: drag.from.part, isOutput: drag.isOutput, width: pinWidth(byId.get(drag.from.part)!, drag.from.pin) } : null;
  const canEnd = (ref: PinRef, isOutput: boolean) => !!wiring && isOutput !== wiring.isOutput && ref.part !== wiring.part;
  const snapTo = drag?.kind === "wire" ? pinAt(drag.x, drag.y, 16, canEnd) : null;
  /** What drives each input pin, for tooltips. */
  const driverOf = new Map(c.wires.map((w) => [`${w.to.part}.${w.to.pin}`, w.from]));

  /** Pointer down on a part or note: select it (shift toggles) and start moving the selection. */
  const startMove = (e: React.PointerEvent, kind: "parts" | "notes", id: string) => {
    e.stopPropagation(); capture(e); focus();
    const one: Selection = { ...NONE, [kind]: [id] };
    if (e.shiftKey) { setSel(merge(sel, one, true)); return; }
    const next = has(sel[kind], id) ? sel : one;
    setSel(next);
    const q = toSvg(e);
    setDrag({ kind: "move", group: `move${++gesture.current}`, x: q.x, y: q.y, base: c, sel: next, dx: 0, dy: 0 });
  };

  const onDown = (e: React.PointerEvent) => {
    focus(); capture(e);
    if (e.button === 1 || space.current) {
      e.preventDefault();
      setDrag({ kind: "pan", cx: e.clientX, cy: e.clientY, view });
      return;
    }
    const q = toSvg(e);
    setDrag({ kind: "box", x1: q.x, y1: q.y, x2: q.x, y2: q.y, add: e.shiftKey, base: sel });
    if (!e.shiftKey) setSel(NONE);
  };

  const onMove = (e: React.PointerEvent) => {
    if (!drag) return;
    if (drag.kind === "pan") {
      const r = svg.current!.getBoundingClientRect();
      const k = VIEW.w / drag.view.z / r.width;
      setView({ ...drag.view, x: drag.view.x - (e.clientX - drag.cx) * k, y: drag.view.y - (e.clientY - drag.cy) * k });
      return;
    }
    const p = toSvg(e);
    if (drag.kind === "move") {
      const dx = snap(p.x - drag.x), dy = snap(p.y - drag.y);
      if (dx === drag.dx && dy === drag.dy) return;
      edit(move(drag.base, drag.sel, dx, dy), drag.group);
      setDrag({ ...drag, dx, dy });
    } else if (drag.kind === "bend") {
      const w = drag.base.wires.find((x) => x.id === drag.id);
      const a = w && drag.base.parts.find((q) => q.id === w.from.part), b = w && drag.base.parts.find((q) => q.id === w.to.part);
      if (!w || !a || !b) return;
      const bend = forward(pinPos(a, w.from.pin), pinPos(b, w.to.pin)) ? snap(p.x) : snap(p.y);
      if (bend !== c.wires.find((x) => x.id === drag.id)?.bend) {
        edit({ ...drag.base, wires: drag.base.wires.map((x) => (x.id === drag.id ? { ...x, bend, route: undefined } : x)) }, drag.group);
      }
    } else if (drag.kind === "box") {
      const next = { ...drag, x2: p.x, y2: p.y };
      setDrag(next);
      const hit = inRect(c, next);
      setSel(drag.add ? merge(drag.base, hit) : hit);
    } else setDrag({ ...drag, x: p.x, y: p.y });
  };

  const onUp = (e: React.PointerEvent) => {
    if (drag?.kind === "wire") {
      const p = toSvg(e);
      const hit = pinAt(p.x, p.y, 16, canEnd);
      if (hit) {
        const from = drag.isOutput ? drag.from : hit.ref, to = drag.isOutput ? hit.ref : drag.from;
        const w: Wire = { id: uid("w"), from, to };
        const wd = pinWidth(byId.get(from.part)!, from.pin);
        edit({
          ...c, parts: c.parts.map((x) => (x.id === to.part && x.kind === "probe" ? { ...x, w: wd } : x)), // a probe takes the width of what it watches
          wires: [...c.wires.filter((x) => !(x.to.part === to.part && x.to.pin === to.pin)), w]
        }); // one driver per input
        setSel({ ...NONE, wires: [w.id] });
      }
    }
    setDrag(null);
  };

  const pendingFrom = drag?.kind === "wire" ? byId.get(drag.from.part) : undefined;
  const pending = drag?.kind === "wire" && pendingFrom ? pinPos(pendingFrom, drag.from.pin) : null;
  const pendingEnd = snapTo ? pinPos(byId.get(snapTo.ref.part)!, snapTo.ref.pin) : drag?.kind === "wire" ? { x: drag.x, y: drag.y } : null;
  const fmt = (v: number, w: number) => (w > 1 ? `${w}'h${hex(v, w)} (${v})` : `${v}`);

  // Each wire's path, and junction dots where wires from one output part ways
  const routes = new Map<string, Point[]>();
  const fan = new Map<string, { ref: PinRef; paths: Point[][]; }>();
  c.wires.forEach((w, i) => {
    const a = byId.get(w.from.part), b = byId.get(w.to.part);
    if (!a || !b) return;
    const pts = wireRoute(w, a, b, ((i % 5) - 2) * 7), k = `${w.from.part}.${w.from.pin}`;
    routes.set(w.id, pts);
    if (!fan.has(k)) fan.set(k, { ref: w.from, paths: [] });
    fan.get(k)!.paths.push(pts);
  });
  const dots: { x: number; y: number; on: boolean; bus: boolean; }[] = [];
  for (const { ref, paths } of fan.values()) {
    const bw = pinWidth(byId.get(ref.part)!, ref.pin);
    for (const [x, y] of junctions(paths)) dots.push({ x, y, on: bw === 1 && valueOf(ref) === 1, bus: bw > 1 });
  }

  return (
    <div ref={box} tabIndex={0} onKeyDown={onKey}
      onKeyDownCapture={(e) => { if (e.key === " ") { space.current = true; e.preventDefault(); } } }
      onKeyUp={(e) => { if (e.key === " ") space.current = false; } }
      onBlur={() => { space.current = false; } }
      className="border border-rim/60 rounded-xl bg-pit overflow-hidden outline-none focus:border-info/50">
      <svg ref={svg} viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} className="w-full min-w-[640px] h-auto block select-none touch-none" role="application"
        aria-label="Circuit editor" onPointerMove={onMove} onPointerUp={onUp} onPointerDown={onDown}
        onAuxClick={(e) => e.preventDefault()} style={{ cursor: drag?.kind === "pan" ? "grabbing" : undefined }}>
        <defs>
          <pattern id="cgrid" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="0.8" fill="#1d1f29" /></pattern>
        </defs>
        <rect x={vb.x} y={vb.y} width={vb.w} height={vb.h} fill="url(#cgrid)" />

        {(c.notes ?? []).map((n) => (
          <NoteView key={n.id} n={n} selected={has(sel.notes, n.id)} onDown={(e) => startMove(e, "notes", n.id)} />
        ))}

        {c.wires.map((w) => {
          const a = byId.get(w.from.part), b = byId.get(w.to.part);
          if (!a || !b) return null;
          const pa = pinPos(a, w.from.pin);
          const d = pathOf(routes.get(w.id) ?? []);
          const bw = pinWidth(a, w.from.pin), bad = bw !== pinWidth(b, w.to.pin);
          const v = valueOf(w.from), on = bw === 1 && v === 1, selected = has(sel.wires, w.id);
          const colour = selected ? "#4db8ff" : bad ? "#ff5a5a" : hot?.wires.has(w.id) ? "#ffb547" : bw > 1 ? "#5aa9e6" : on ? "#00e87a" : "#4a4d60";
          return (
            <g key={w.id} data-wire={w.id} style={{ cursor: "move" }}
              onPointerDown={(e) => {
                e.stopPropagation(); capture(e); focus();
                const one = { ...NONE, wires: [w.id] };
                if (e.shiftKey) { setSel(merge(sel, one, true)); return; }
                setSel(one);
                setDrag({ kind: "bend", group: `bend${++gesture.current}`, id: w.id, base: c });
              } }>
              <title>{`${a.label}.${w.from.pin} → ${b.label}.${w.to.pin}${live ? ` = ${fmt(v, bw)}` : ""}${bad ? " (width mismatch)" : ""}`}</title>
              <path d={d} stroke="transparent" strokeWidth={10} fill="none" />
              <path d={d} stroke={colour} strokeWidth={(bw > 1 ? 3.5 : 2) + (selected ? 0.5 : 0)} fill="none" strokeLinejoin="round"
                strokeDasharray={bad ? "6 4" : undefined} />
              {bw > 1 && live && (
                <text x={pa.x + 6} y={pa.y - 5} fontSize={9} fill="#9fd0ff" fontFamily="monospace" style={{ pointerEvents: "none" }}>
                  {`${bw}'h${hex(v, bw)}`}
                </text>
              )}
            </g>
          );
        })}

        {dots.map((j, i) => <circle key={i} cx={j.x} cy={j.y} r={j.bus ? 3.6 : 3} fill={j.bus ? "#5aa9e6" : j.on ? "#00e87a" : "#6b6f85"} style={{ pointerEvents: "none" }} />)}

        {c.parts.map((p) => (
          <PartView key={p.id} p={p} selected={has(sel.parts, p.id)} hot={!!hot?.parts.has(p.id)} valueOf={valueOf} iec={iec}
            wiring={wiring && wiring.part !== p.id ? { isOutput: wiring.isOutput, width: wiring.width } : null}
            snapPin={snapTo?.ref.part === p.id ? snapTo.ref.pin : null}
            pinTitle={(pin, isOutput) => {
              const w = pinWidth(p, pin), src = isOutput ? { part: p.id, pin } : driverOf.get(`${p.id}.${pin}`);
              return `${p.label}.${pin} · ${w} bit${w === 1 ? "" : "s"}${!live ? "" : src ? ` = ${fmt(valueOf(src), w)}` : " · not connected"}`;
            } }
            onOpen={p.kind === "block" && p.block ? () => onOpen(p.block!) : undefined}
            inputValue={inputs[p.label] ?? 0} outputBits={live && (p.kind === "led" || p.kind === "seg7" || p.kind === "hexout") ? live.sim.get(p.label) : null}
            source={driverOf.get(`${p.id}.${p.kind === "alu" ? "op" : "in"}`)} live={!!live}
            onKeypad={(code) => { if (live) drive(p.label, code === null ? 0 : 16 + code); } }
            onBodyDown={(e) => startMove(e, "parts", p.id)}
            onPinDown={(e, pin, isOutput) => {
              e.stopPropagation(); capture(e); focus();
              const q = toSvg(e);
              setDrag({ kind: "wire", from: { part: p.id, pin }, isOutput, x: q.x, y: q.y });
            } }
            onKnob={(down, back) => {
              if (!live) return;
              if (p.kind === "hexin" && down) {
                const m = 2 ** width(p); // click counts up, shift-click down
                drive(p.label, ((inputs[p.label] ?? 0) + (back ? m - 1 : 1)) % m);
              }
              if (p.kind === "switch" && down) drive(p.label, (inputs[p.label] ?? 0) ^ 1);
              if (p.kind === "button") drive(p.label, down ? 1 : 0);
              if (p.kind === "clock" && down) pulse([p.label]);
            } } />
        ))}

        {pending && pendingEnd && (
          <line x1={pending.x} y1={pending.y} x2={pendingEnd.x} y2={pendingEnd.y} stroke={snapTo ? "#00e87a" : "#5aa9e6"} strokeDasharray={snapTo ? undefined : "5 4"} strokeWidth={snapTo ? 2 : 1.5} />
        )}
        {drag?.kind === "box" && (
          <rect x={Math.min(drag.x1, drag.x2)} y={Math.min(drag.y1, drag.y2)} width={Math.abs(drag.x2 - drag.x1)} height={Math.abs(drag.y2 - drag.y1)}
            fill="rgba(77,184,255,0.08)" stroke="#4db8ff" strokeDasharray="4 3" strokeWidth={1 / view.z} />
        )}
        {!c.parts.length && !(c.notes ?? []).length && (
          <text x={vb.x + vb.w / 2} y={vb.y + vb.h / 2} textAnchor="middle" fontSize={14} fill="#4a4d60" fontFamily="monospace">Add parts from the palette</text>
        )}
      </svg>
    </div>
  );
}
export function NoteView({ n, selected, onDown }: { n: Note; selected: boolean; onDown: (e: React.PointerEvent) => void; }) {
  const { w, h } = noteSize(n);
  return (
    <g data-note={n.id} onPointerDown={onDown} style={{ cursor: "grab" }}>
      <rect x={n.x} y={n.y} width={w} height={h} rx={4} fill="rgba(255,184,77,0.08)" stroke={selected ? "#4db8ff" : "rgba(255,184,77,0.45)"} strokeDasharray={selected ? undefined : "4 3"} />
      {noteLines(n).map((line, i) => (
        <text key={i} x={n.x + 8} y={n.y + 18 + i * 14} fontSize={11} fill="#e8c48a" fontFamily="monospace">{line}</text>
      ))}
    </g>
  );
}
